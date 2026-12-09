/* =========================================================
   store.js — 저장소 하나로 통일
   · firebase-config.js 에 설정이 있으면 Firebase 실시간 DB (반 전체가 함께 씀)
   · 없으면 "체험 모드": 이 기기 브라우저에만 저장 (같은 기기의 여러 창끼리는 실시간 연결)
   경로 예: roster/6-8/07, runs/6-8/07/<id>, rooms/1234/players/<pid>
   ========================================================= */
"use strict";
const Store = (() => {
  const SDK = "10.12.2";
  const PREFIX = "ascent:";
  const S = { online: false, mode: "local", db: null, offset: 0, error: "" };
  const listeners = [];
  let bc = null;
  try { bc = new BroadcastChannel("ascent-store"); bc.onmessage = (e) => fire(e.data, true); } catch (e) {}
  window.addEventListener("storage", (e) => { if (e.key && e.key.startsWith(PREFIX)) fire(e.key.slice(PREFIX.length), true); });

  const clean = (p) => String(p).replace(/^\/+|\/+$/g, "");
  const root = () => clean(window.FIREBASE_ROOT || "ascent");

  function configured() {
    const c = window.FIREBASE_CONFIG;
    return !!(c && c.databaseURL && !/x{4}|여기/.test((c.apiKey || "") + c.databaseURL));   // 실시간 DB만 쓰니 주소만 있으면 돼요
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script"); const t = setTimeout(() => rej(new Error("시간 초과")), 12000);
      s.src = src; s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); rej(new Error("불러오기 실패")); };
      document.head.appendChild(s);
    });
  }
  async function init() {
    if (S.online || !configured()) return S.online;
    try {
      if (!window.firebase) await loadScript(`https://www.gstatic.com/firebasejs/${SDK}/firebase-app-compat.js`);
      if (!firebase.database) await loadScript(`https://www.gstatic.com/firebasejs/${SDK}/firebase-database-compat.js`);
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      S.db = firebase.database();
      S.db.ref(".info/serverTimeOffset").on("value", (s) => { S.offset = s.val() || 0; });
      S.online = true; S.mode = "firebase";
    } catch (e) { S.error = String(e.message || e); console.warn("Firebase 연결 실패 → 체험 모드", e); }
    return S.online;
  }
  const ref = (p) => S.db.ref(root() + "/" + clean(p));

  // ---------- 체험 모드(이 기기) : 경로마다 따로 저장해서 여러 창이 동시에 써도 덜 꼬임 ----------
  function lkeys() { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PREFIX)) out.push(k.slice(PREFIX.length)); } return out; }
  function lget(path) {
    path = clean(path);
    let result, found = false;
    for (const k of lkeys()) {
      if (k === path) { result = merge(result, JSON.parse(localStorage.getItem(PREFIX + k))); found = true; }
      else if (k.startsWith(path + "/") || path === "") {
        const rel = path === "" ? k.split("/") : k.slice(path.length + 1).split("/");
        result = result && typeof result === "object" ? result : {};
        let o = result;
        for (let i = 0; i < rel.length - 1; i++) { if (!o[rel[i]] || typeof o[rel[i]] !== "object") o[rel[i]] = {}; o = o[rel[i]]; }
        o[rel[rel.length - 1]] = merge(o[rel[rel.length - 1]], JSON.parse(localStorage.getItem(PREFIX + k)));
        found = true;
      } else if (path.startsWith(k + "/")) {
        let v = JSON.parse(localStorage.getItem(PREFIX + k));
        for (const seg of path.slice(k.length + 1).split("/")) v = v && typeof v === "object" ? v[seg] : undefined;
        if (v !== undefined) { result = merge(result, v); found = true; }
      }
    }
    return found ? result : null;
  }
  function merge(a, b) {
    if (a && typeof a === "object" && b && typeof b === "object" && !Array.isArray(b)) { for (const k in b) a[k] = merge(a[k], b[k]); return a; }
    return b;
  }
  function lremove(path) {
    path = clean(path);
    for (const k of lkeys()) if (k === path || k.startsWith(path + "/")) localStorage.removeItem(PREFIX + k);
    // 부모 경로에 통째로 저장된 값 안쪽을 지우는 경우
    for (const k of lkeys()) if (path.startsWith(k + "/")) {
      const v = JSON.parse(localStorage.getItem(PREFIX + k)); const segs = path.slice(k.length + 1).split("/");
      let o = v; for (let i = 0; i < segs.length - 1 && o; i++) o = o[segs[i]];
      if (o && typeof o === "object") { delete o[segs[segs.length - 1]]; localStorage.setItem(PREFIX + k, JSON.stringify(v)); }
    }
  }
  function lset(path, val) {
    path = clean(path);
    lremove(path);
    if (val === null || val === undefined) return;
    try { localStorage.setItem(PREFIX + path, JSON.stringify(val)); } catch (e) { console.warn("저장 공간 부족", e); }
  }
  function fire(path, remote) {
    for (const l of listeners) {
      if (path === l.path || path.startsWith(l.path + "/") || l.path.startsWith(path + "/") || l.path === "") {
        clearTimeout(l.tm); l.tm = setTimeout(() => l.cb(lget(l.path)), remote ? 0 : 0);
      }
    }
    if (!remote && bc) bc.postMessage(path);
  }

  // ---------- 공통 API ----------
  const api = {
    S, init, configured,
    get mode() { return S.mode; },
    now: () => Date.now() + S.offset,
    TS: () => (S.online ? firebase.database.ServerValue.TIMESTAMP : Date.now()),
    async get(path) {
      if (S.online) return (await ref(path).once("value")).val();
      return lget(path);
    },
    async set(path, val) {
      if (S.online) return ref(path).set(val);
      lset(path, val); fire(clean(path));
    },
    async update(path, obj) {
      if (S.online) return ref(path).update(obj);
      for (const k in obj) lset(clean(path) + "/" + k, obj[k]);
      fire(clean(path));
    },
    async push(path, val) {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (S.online) { const r = ref(path).push(); await r.set(val); return r.key; }
      lset(clean(path) + "/" + id, val); fire(clean(path)); return id;
    },
    async remove(path) {
      if (S.online) return ref(path).remove();
      lremove(path); fire(clean(path));
    },
    // 먼저 쓴 사람만 성공 (정상 선착순 판정용)
    async claim(path, val) {
      if (S.online) { const r = await ref(path).transaction((cur) => (cur === null ? val : undefined)); return r.committed; }
      if (lget(path) !== null) return false;
      lset(path, val); fire(clean(path)); return true;
    },
    on(path, cb) {
      if (S.online) {
        const r = ref(path); const h = (s) => cb(s.val()); r.on("value", h);
        return () => r.off("value", h);
      }
      const l = { path: clean(path), cb }; listeners.push(l);
      setTimeout(() => cb(lget(l.path)), 0);
      return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
    },
    onDisconnectRemove(path) { if (S.online) ref(path).onDisconnect().remove(); },
  };
  return api;
})();

/* 비밀번호는 소금을 넣은 SHA-256 해시로만 저장 (평문 저장 안 함) */
async function sha256(text) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) { // http(보안 아님)에서는 crypto.subtle이 없어서 간단 해시로 대신
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    return "x" + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
}
