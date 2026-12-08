/* sound.js — 간단한 효과음 (WebAudio로 즉석 생성). assets/sound/<이름>.mp3 를 넣고 config.js 의 SOUND_FILES 에 이름을 적으면 그 소리를 써요. */
"use strict";
const Sound = (() => {
  let ac = null, on = true;
  const files = {};
  const NAMES = ["jump", "land", "fall", "bonk", "coin", "right", "wrong", "tick", "attack", "shield", "win"];
  (CFG.SOUND_FILES || []).filter((n) => NAMES.includes(n)).forEach((n) => { const a = new Audio(); a.src = "assets/sound/" + n + ".mp3"; a.preload = "auto"; a.oncanplaythrough = () => (files[n] = a); });
  const TONES = {
    jump: [[420, 0.06, "square"], [620, 0.05, "square"]], land: [[160, 0.05, "triangle"]], fall: [[300, 0.12, "sawtooth"], [150, 0.2, "sawtooth"]],
    bonk: [[110, 0.06, "square"]], coin: [[880, 0.05, "square"], [1320, 0.08, "square"]], right: [[660, 0.08, "triangle"], [880, 0.12, "triangle"]],
    wrong: [[220, 0.12, "sawtooth"], [180, 0.15, "sawtooth"]], tick: [[1000, 0.02, "square"]], attack: [[500, 0.05, "sawtooth"], [300, 0.1, "sawtooth"]],
    shield: [[700, 0.06, "triangle"], [1050, 0.1, "triangle"]], win: [[523, 0.12, "triangle"], [659, 0.12, "triangle"], [784, 0.2, "triangle"], [1046, 0.3, "triangle"]],
  };
  function play(n) {
    if (!on) return;
    if (files[n]) { try { const a = files[n].cloneNode(); a.volume = 0.6; a.play(); } catch (e) {} return; }
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      let t = ac.currentTime;
      for (const [f, d, type] of TONES[n] || []) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d); t += d * 0.9;
      }
    } catch (e) {}
  }
  return { play, set on(v) { on = v; }, get on() { return on; } };
})();
