/* =========================================================
   공통 영어 문제 은행 (QBank) — 모든 게임이 함께 쓰는 문제 불러오기 코드
   사용법:
     const data = await QBank.load(12);                 // 6학년 12단원 불러오기
     const qs   = QBank.make(data, {types:['ko2en','talk'], n:10});
     QBank.check(qs[0], '학생 답') → true/false
     QBank.speak('Hello');                              // 원어민 음성(TTS)
   문제 유형: ko2en(뜻→단어) en2ko(단어→뜻) pic2en(그림→단어) spell(철자 쓰기)
             blank(빈칸) order(문장 배열) talk(대화 짝)
   ========================================================= */
(function (g) {
  const DB = 'https://english-qbank-default-rtdb.asia-southeast1.firebasedatabase.app';
  const ROOT = 'qbank';
  const TYPES = { ko2en: '뜻 → 단어', en2ko: '단어 → 뜻', pic2en: '그림 → 단어', spell: '철자 쓰기', blank: '빈칸 채우기', order: '문장 배열', talk: '대화 짝' };
  const GENERIC = ['okay', 'sure', 'sounds good', 'sounds great', 'i know', 'yes please', 'thank you'];

  const norm = s => String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9가-힣' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const isGeneric = s => GENERIC.includes(norm(s));
  const path = (grade, unit) => `${ROOT}/g${grade}/u${unit}`;
  const cacheKey = (grade, unit) => `qbank_g${grade}_u${unit}`;
  const empty = unit => ({ title: '', words: [], talks: [], sents: [], unit });

  function clean(d, unit) {
    d = d || {};
    const arr = x => Array.isArray(x) ? x.filter(Boolean) : (x && typeof x === 'object' ? Object.values(x).filter(Boolean) : []);
    return { title: d.title || '', updated: d.updated || 0, unit, words: arr(d.words), talks: arr(d.talks), sents: arr(d.sents) };
  }

  /* ---------- 불러오기: Firebase → 실패하면 기기에 저장된 마지막 문제 ---------- */
  async function load(unit, opt = {}) {
    const grade = opt.grade || 6;
    const units = Array.isArray(unit) ? unit : [unit];
    const parts = await Promise.all(units.map(u => loadOne(grade, u, opt)));
    if (parts.length === 1) return parts[0];
    return { title: units.map(u => u + '단원').join('·'), unit: units, source: parts.map(p => p.source).join(','),
      words: parts.flatMap(p => p.words.map(w => ({ ...w, unit: p.unit }))),
      talks: parts.flatMap(p => p.talks.map(w => ({ ...w, unit: p.unit }))),
      sents: parts.flatMap(p => p.sents.map(w => ({ ...w, unit: p.unit }))) };
  }
  async function loadOne(grade, unit, opt) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), opt.timeout || 6000);
      const r = await fetch(`${DB}/${path(grade, unit)}.json`, { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = clean(await r.json(), unit);
      try { localStorage.setItem(cacheKey(grade, unit), JSON.stringify(d)); } catch (e) {}
      d.source = 'online'; return d;
    } catch (e) {
      try { const c = JSON.parse(localStorage.getItem(cacheKey(grade, unit)) || 'null'); if (c) return Object.assign(clean(c, unit), { source: 'cache' }); } catch (e2) {}
      if (opt.fallback) { const d = clean(opt.fallback, unit); d.source = 'fallback'; return d; }
      const d = empty(unit); d.source = 'none'; return d;
    }
  }

  /* ---------- 저장하기 (교사 관리 화면용) ---------- */
  async function save(unit, data, opt = {}) {
    const grade = opt.grade || 6;
    const body = { title: data.title || '', updated: Date.now(), words: data.words || [], talks: data.talks || [], sents: data.sents || [] };
    const r = await fetch(`${DB}/${path(grade, unit)}.json`, { method: 'PUT', body: JSON.stringify(body) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    try { localStorage.setItem(cacheKey(grade, unit), JSON.stringify(body)); } catch (e) {}
    return body;
  }
  async function summary(opt = {}) {           // 단원별 개수 (관리 화면 단원 칩용)
    const grade = opt.grade || 6;
    const r = await fetch(`${DB}/${ROOT}/g${grade}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const all = await r.json() || {};
    const out = {};
    Object.keys(all).forEach(k => { const d = clean(all[k], +k.slice(1)); out[k.slice(1)] = { title: d.title, words: d.words.length, talks: d.talks.length, sents: d.sents.length, updated: d.updated }; });
    return out;
  }

  /* ---------- 문제 만들기 ---------- */
  function pickDistractors(correct, pool, k) {
    const c = norm(correct);
    const seen = new Set([c]);
    const out = [];
    for (const p of shuffle(pool)) { const n = norm(p); if (!n || seen.has(n)) continue; seen.add(n); out.push(p); if (out.length >= k) break; }
    return out;
  }
  function choiceQ(base, correct, pool, k) {
    const d = pickDistractors(correct, pool, (k || 4) - 1);
    return Object.assign(base, { answer: correct, choices: shuffle([correct, ...d]) });
  }
  const singleWords = ws => ws.filter(w => w.tag !== 'phrase');

  const MAKERS = {
    ko2en(d, k) { const ws = d.words; return ws.map(w => choiceQ({ type: 'ko2en', prompt: w.ko, sub: '뜻에 알맞은 영어를 고르세요.', emoji: w.emoji || '', speak: w.en, ko: w.ko }, w.en, ws.filter(x => (x.tag === 'phrase') === (w.tag === 'phrase')).map(x => x.en), k)); },
    en2ko(d, k) { const ws = d.words; return ws.map(w => choiceQ({ type: 'en2ko', prompt: w.en, sub: '알맞은 뜻을 고르세요.', emoji: '', speak: w.en, ko: w.ko }, w.ko, ws.filter(x => (x.tag === 'phrase') === (w.tag === 'phrase')).map(x => x.ko), k)); },
    pic2en(d, k) { const ws = d.words.filter(w => w.emoji); return ws.map(w => choiceQ({ type: 'pic2en', prompt: w.emoji, sub: '그림에 알맞은 영어를 고르세요.', emoji: w.emoji, speak: w.en, ko: w.ko, big: true }, w.en, ws.filter(x => x.emoji !== w.emoji).map(x => x.en), k)); },
    spell(d) { return singleWords(d.words).map(w => ({ type: 'spell', prompt: w.ko, sub: '뜻에 알맞은 영어 단어를 쓰세요.', emoji: w.emoji || '', speak: w.en, ko: w.ko, answer: w.en, input: true, hint: w.en[0] + '_'.repeat(Math.max(0, w.en.length - 1)) })); },
    blank(d, k) {
      const pool = singleWords(d.words).map(w => w.en).concat(d.sents.map(s => s.blank));
      const fromSents = d.sents.filter(s => s.blank && s.en.includes(s.blank)).map(s => ({ en: s.en, blank: s.blank, ko: s.ko }));
      const fromEx = singleWords(d.words).filter(w => w.ex && new RegExp('\\b' + w.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(w.ex)).map(w => ({ en: w.ex, blank: w.en, ko: w.ko }));
      const seen = new Set();
      return fromSents.concat(fromEx).filter(x => { const n = norm(x.en); if (seen.has(n)) return false; seen.add(n); return true; })
        .map(x => choiceQ({ type: 'blank', prompt: x.en.replace(new RegExp('\\b' + x.blank.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'), '_____'), sub: '빈칸에 알맞은 말을 고르세요.', speak: x.en, ko: x.ko, full: x.en }, x.blank, pool, k));
    },
    order(d) {
      const src = d.sents.map(s => ({ en: s.en, ko: s.ko })).concat(d.talks.map(t => ({ en: t.a, ko: '' })));
      const seen = new Set();
      return src.filter(s => { const n = norm(s.en); const w = s.en.split(/\s+/).length; if (seen.has(n) || w < 3 || w > 9) return false; seen.add(n); return true; })
        .map(s => { const pieces = s.en.split(/\s+/); let sh = shuffle(pieces); for (let i = 0; i < 5 && sh.join(' ') === s.en; i++) sh = shuffle(pieces);
          return { type: 'order', prompt: s.ko || '단어를 순서대로 놓아 문장을 만드세요.', sub: '단어를 순서대로 눌러 문장을 완성하세요.', pieces: sh, answer: s.en, speak: s.en, ko: s.ko, input: true }; });
    },
    talk(d, k) {
      const ts = d.talks.filter(t => t.q && t.a);
      return ts.map(t => {
        const sameQ = ts.filter(x => norm(x.q) === norm(t.q)).map(x => norm(x.a));
        const pool = ts.filter(x => !sameQ.includes(norm(x.a)) && !isGeneric(x.a)).map(x => x.a);
        return choiceQ({ type: 'talk', prompt: t.q, note: t.note || '', sub: '알맞은 대답을 고르세요.' + (t.note ? ' ' + t.note : ''), speak: t.q, ko: t.ko || '' }, t.a, pool, k);
      });
    }
  };

  function make(data, opt = {}) {
    const types = opt.types && opt.types.length ? opt.types : Object.keys(MAKERS);
    let all = [];
    types.forEach(t => { if (MAKERS[t]) all = all.concat(MAKERS[t](data, opt.choices || 4)); });
    all = all.filter(q => q.input || (q.choices && q.choices.length >= Math.min(opt.minChoices || 3, opt.choices || 4)));
    all = opt.shuffle === false ? all : shuffle(all);
    if (opt.n) { while (all.length && all.length < opt.n && opt.repeat) all = all.concat(shuffle(all)); all = all.slice(0, opt.n); }
    return all.map((q, i) => Object.assign({ id: i + 1, label: TYPES[q.type] }, q));
  }

  function check(q, ans) {
    const a = norm(ans), c = norm(q.answer);
    if (a === c) return true;
    const ex = s => s.replace(/\bi'm\b/g, 'i am').replace(/\bit's\b/g, 'it is').replace(/\bdon't\b/g, 'do not').replace(/\bi'd\b/g, 'i would').replace(/\bhow's\b/g, 'how is').replace(/\bwhat's\b/g, 'what is').replace(/\blet's\b/g, 'let us');
    return ex(a) === ex(c);
  }

  function speak(text, opt = {}) {
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = opt.rate || 0.9;
      const v = speechSynthesis.getVoices().find(v => /en-US/i.test(v.lang) && /female|samantha|google/i.test(v.name)) || speechSynthesis.getVoices().find(v => /^en/i.test(v.lang));
      if (v) u.voice = v; speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  g.QBank = { load, save, summary, make, check, speak, norm, shuffle, TYPES, DB, ROOT, version: '1.0' };
})(typeof window !== 'undefined' ? window : globalThis);