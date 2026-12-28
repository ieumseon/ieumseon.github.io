/* 이음선 (ieumseon) — v2 체험: 거위 본인 확인 · 내 동물 우리 · 이달의 인기 거위 랭킹 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function num(v, fallback) { var n = Number(v); return isFinite(n) ? n : fallback; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(ms) { var s = Math.floor(Math.max(0, ms) / 1000); return '00:' + pad2(Math.min(15, s)); }

  /* ---------------------------------------------------------------
     1. 설정: 동물 종 · 소리 구역 · 랭킹 예시
     --------------------------------------------------------------- */
  var MAX_REC_MS = 15000;
  var AUTO_SEC = 6;
  var DRAG_THRESHOLD = 6;
  var STORE_KEY = 'ieumseon.zoo.v2';

  var SPECIES = {
    goose: {
      ko: '거위', defaultName: '내 거위', bubbles: ['꽥!', '꽥꽥!'],
      call: { wave: 'sawtooth', f0: 620, f1: 430, dur: 0.30, gap: 0.16, count: 2, vol: 0.20, lp: 1500, vibrato: 26, vibDepth: 18 }
    },
    duck: {
      ko: '오리', defaultName: '내 오리', bubbles: ['꽥꽥!', '꽥!'],
      call: { wave: 'triangle', f0: 760, f1: 620, dur: 0.16, gap: 0.10, count: 2, vol: 0.28, lp: 2200, vibrato: 0, vibDepth: 0 }
    },
    sheep: {
      ko: '양', defaultName: '내 양', bubbles: ['메에~', '메에에'],
      call: { wave: 'sawtooth', f0: 330, f1: 298, dur: 0.62, gap: 0, count: 1, vol: 0.18, lp: 1100, vibrato: 7.5, vibDepth: 26 }
    },
    penguin: {
      ko: '펭귄', defaultName: '내 펭귄', bubbles: ['삑삑!', '뾰로롱!'],
      call: { wave: 'sine', f0: 980, f1: 1320, dur: 0.11, gap: 0.08, count: 3, vol: 0.24, lp: 4000, vibrato: 0, vibDepth: 0 }
    },
    dog: {
      ko: '강아지', defaultName: '내 강아지', bubbles: ['멍멍!', '왈왈!'],
      call: { wave: 'square', f0: 240, f1: 170, dur: 0.13, gap: 0.10, count: 2, vol: 0.14, lp: 900, vibrato: 0, vibDepth: 0 }
    },
    cat: {
      ko: '고양이', defaultName: '내 고양이', bubbles: ['야옹~', '냐아~'],
      call: { wave: 'sine', f0: 640, f1: 880, dur: 0.50, gap: 0, count: 1, vol: 0.26, lp: 2500, vibrato: 5, vibDepth: 12 }
    }
  };
  var ADD_SPECIES = ['duck', 'sheep', 'penguin', 'dog', 'cat'];

  var ZONES = {
    meadow: { name: '맑은 마당', hint: '원본 소리' },
    hill: { name: '바람 언덕', hint: '1.2배속 경쾌' },
    echo: { name: '메아리 방', hint: '잔향 메아리' }
  };
  function zoneOf(x) { return x < 1 / 3 ? 'meadow' : x < 2 / 3 ? 'hill' : 'echo'; }

  var RANKS = [
    { name: '아침 꽥', concept: '맑고 또렷한 첫인사 톤', zone: 'meadow', tone: { wave: 'sawtooth', f0: 720, f1: 520, dur: 0.26, gap: 0.14, count: 2, vol: 0.16, lp: 1800, vibrato: 28, vibDepth: 16 } },
    { name: '든든 꽥', concept: '낮고 믿음 가는 통화 목소리', zone: 'meadow', tone: { wave: 'sawtooth', f0: 420, f1: 320, dur: 0.36, gap: 0.18, count: 2, vol: 0.20, lp: 1100, vibrato: 20, vibDepth: 12 } },
    { name: '재빠른 꽥', concept: '1.2배속 경쾌한 전달 톤', zone: 'hill', tone: { wave: 'sawtooth', f0: 640, f1: 460, dur: 0.24, gap: 0.12, count: 2, vol: 0.16, lp: 1900, vibrato: 26, vibDepth: 16 } },
    { name: '다정 꽥', concept: '부드러운 메아리 안내 톤', zone: 'echo', tone: { wave: 'triangle', f0: 560, f1: 470, dur: 0.34, gap: 0.20, count: 2, vol: 0.22, lp: 1600, vibrato: 0, vibDepth: 0 } },
    { name: '새벽 꽥', concept: '24시간 긴급 출동 안내 톤', zone: 'meadow', tone: { wave: 'sawtooth', f0: 380, f1: 260, dur: 0.46, gap: 0.22, count: 2, vol: 0.18, lp: 900, vibrato: 18, vibDepth: 14 } }
  ];

  /* ---------------------------------------------------------------
     2. 동물 2D SVG
     --------------------------------------------------------------- */
  function svgWrap(inner) {
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }

  var ANIMAL_SVG = {
    goose: svgWrap(
      '<rect x="44" y="94" width="7" height="13" rx="3.5" fill="#F2A24B"/>' +
      '<rect x="69" y="94" width="7" height="13" rx="3.5" fill="#F2A24B"/>' +
      '<ellipse cx="45" cy="108" rx="11" ry="4.6" fill="#F2A24B"/>' +
      '<ellipse cx="75" cy="108" rx="11" ry="4.6" fill="#F2A24B"/>' +
      '<path d="M32 78 Q15 72 21 87 Q26 95 39 91 Z" fill="#FFFFFF" stroke="#C4D6D3" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<ellipse cx="60" cy="74" rx="34" ry="30" fill="#FFFFFF" stroke="#C4D6D3" stroke-width="2.5"/>' +
      '<circle cx="60" cy="38" r="22" fill="#FFFFFF" stroke="#C4D6D3" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="56" rx="15" ry="15" fill="#FFFFFF"/>' +
      '<ellipse cx="32" cy="78" rx="9" ry="15" fill="#EDF4F2" stroke="#C4D6D3" stroke-width="2" transform="rotate(14 32 78)"/>' +
      '<ellipse cx="88" cy="78" rx="9" ry="15" fill="#EDF4F2" stroke="#C4D6D3" stroke-width="2" transform="rotate(-14 88 78)"/>' +
      '<path d="M54 17 Q56 9 60.5 15 Q63 9 66 17" fill="none" stroke="#C4D6D3" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M51 43 Q60 37 69 43 Q68 54 60 56 Q52 54 51 43 Z" fill="#F2A24B" stroke="#D9822B" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="57.5" cy="44.6" r="1.1" fill="#C56F1F"/>' +
      '<circle cx="62.5" cy="44.6" r="1.1" fill="#C56F1F"/>' +
      '<g class="zoo-eye"><circle cx="50" cy="35" r="3.3" fill="#17252B"/><circle cx="51" cy="33.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<g class="zoo-eye"><circle cx="70" cy="35" r="3.3" fill="#17252B"/><circle cx="71" cy="33.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="46" rx="5" ry="3" fill="#F7B6A0" opacity="0.75"/>' +
      '<ellipse cx="78" cy="46" rx="5" ry="3" fill="#F7B6A0" opacity="0.75"/>'
    ),
    duck: svgWrap(
      '<rect x="44" y="96" width="7" height="11" rx="3.5" fill="#F28C38"/>' +
      '<rect x="69" y="96" width="7" height="11" rx="3.5" fill="#F28C38"/>' +
      '<ellipse cx="45" cy="108" rx="11" ry="4.6" fill="#F28C38"/>' +
      '<ellipse cx="75" cy="108" rx="11" ry="4.6" fill="#F28C38"/>' +
      '<path d="M34 80 Q18 76 24 89 Q29 96 40 92 Z" fill="#FFE08A" stroke="#E3B74A" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<ellipse cx="60" cy="78" rx="34" ry="27" fill="#FFE08A" stroke="#E3B74A" stroke-width="2.5"/>' +
      '<circle cx="60" cy="44" r="21" fill="#FFE08A" stroke="#E3B74A" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="60" rx="14" ry="14" fill="#FFE08A"/>' +
      '<ellipse cx="32" cy="81" rx="9" ry="14" fill="#FFD160" stroke="#E3B74A" stroke-width="2" transform="rotate(14 32 81)"/>' +
      '<ellipse cx="88" cy="81" rx="9" ry="14" fill="#FFD160" stroke="#E3B74A" stroke-width="2" transform="rotate(-14 88 81)"/>' +
      '<path d="M55 24 Q59 17 63 24" fill="none" stroke="#E3B74A" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M47 46 Q60 40 73 46 Q73 53 60 54 Q47 53 47 46 Z" fill="#F28C38" stroke="#D9731F" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<circle cx="57.5" cy="46.4" r="1" fill="#C4611A"/>' +
      '<circle cx="62.5" cy="46.4" r="1" fill="#C4611A"/>' +
      '<g class="zoo-eye"><circle cx="50.5" cy="40" r="3.3" fill="#17252B"/><circle cx="51.5" cy="38.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<g class="zoo-eye"><circle cx="69.5" cy="40" r="3.3" fill="#17252B"/><circle cx="70.5" cy="38.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="50" rx="5" ry="3" fill="#F7B6A0" opacity="0.7"/>' +
      '<ellipse cx="78" cy="50" rx="5" ry="3" fill="#F7B6A0" opacity="0.7"/>'
    ),
    sheep: svgWrap(
      '<rect x="42" y="90" width="9" height="18" rx="4.5" fill="#4C5B63"/>' +
      '<rect x="69" y="90" width="9" height="18" rx="4.5" fill="#4C5B63"/>' +
      '<ellipse cx="45" cy="108" rx="8" ry="4" fill="#3E4C54"/>' +
      '<ellipse cx="75" cy="108" rx="8" ry="4" fill="#3E4C54"/>' +
      '<circle cx="34" cy="68" r="14" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.5"/>' +
      '<circle cx="86" cy="68" r="14" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.5"/>' +
      '<circle cx="42" cy="90" r="13" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.5"/>' +
      '<circle cx="78" cy="90" r="13" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.5"/>' +
      '<circle cx="60" cy="58" r="22" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.5"/>' +
      '<circle cx="60" cy="86" r="23" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="76" rx="27" ry="25" fill="#FFFFFF"/>' +
      '<ellipse cx="40" cy="44" rx="8" ry="4.5" fill="#4C5B63" transform="rotate(-22 40 44)"/>' +
      '<ellipse cx="80" cy="44" rx="8" ry="4.5" fill="#4C5B63" transform="rotate(22 80 44)"/>' +
      '<ellipse cx="60" cy="47" rx="16" ry="15" fill="#4C5B63"/>' +
      '<circle cx="60" cy="30" r="10" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.2"/>' +
      '<circle cx="47" cy="34" r="6.5" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.2"/>' +
      '<circle cx="73" cy="34" r="6.5" fill="#FFFFFF" stroke="#CBDAD6" stroke-width="2.2"/>' +
      '<ellipse cx="59" cy="33.5" rx="9" ry="6.5" fill="#FFFFFF"/>' +
      '<g class="zoo-eye"><circle cx="54" cy="46" r="3.6" fill="#FFFFFF"/><circle cx="54" cy="46.6" r="1.9" fill="#17252B"/></g>' +
      '<g class="zoo-eye"><circle cx="66" cy="46" r="3.6" fill="#FFFFFF"/><circle cx="66" cy="46.6" r="1.9" fill="#17252B"/></g>' +
      '<path d="M57 53 Q60 56 63 53" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>'
    ),
    penguin: svgWrap(
      '<ellipse cx="47" cy="107" rx="10" ry="4.5" fill="#F2A24B"/>' +
      '<ellipse cx="73" cy="107" rx="10" ry="4.5" fill="#F2A24B"/>' +
      '<ellipse cx="26" cy="72" rx="8" ry="19" fill="#2E4857" transform="rotate(16 26 72)"/>' +
      '<ellipse cx="94" cy="72" rx="8" ry="19" fill="#2E4857" transform="rotate(-16 94 72)"/>' +
      '<path d="M60 16 C84 16 92 44 90 70 C88 96 78 106 60 106 C42 106 32 96 30 70 C28 44 36 16 60 16 Z" fill="#2E4857" stroke="#1F3440" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="81" rx="22" ry="24" fill="#FFFFFF"/>' +
      '<ellipse cx="52" cy="50" rx="8.5" ry="9.5" fill="#FFFFFF"/>' +
      '<ellipse cx="68" cy="50" rx="8.5" ry="9.5" fill="#FFFFFF"/>' +
      '<g class="zoo-eye"><circle cx="53.5" cy="49" r="3" fill="#17252B"/><circle cx="54.3" cy="48" r="1" fill="#FFFFFF"/></g>' +
      '<g class="zoo-eye"><circle cx="66.5" cy="49" r="3" fill="#17252B"/><circle cx="67.3" cy="48" r="1" fill="#FFFFFF"/></g>' +
      '<path d="M60 53 L68 58 L60 63 L52 58 Z" fill="#F2A24B" stroke="#D9822B" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<ellipse cx="42" cy="56" rx="4.5" ry="3" fill="#F7B6A0" opacity="0.7"/>' +
      '<ellipse cx="78" cy="56" rx="4.5" ry="3" fill="#F7B6A0" opacity="0.7"/>'
    ),
    dog: svgWrap(
      '<path d="M84 88 Q102 82 98 64" fill="none" stroke="#C89460" stroke-width="9" stroke-linecap="round"/>' +
      '<ellipse cx="45" cy="102" rx="11" ry="6" fill="#E3B37E" stroke="#C89460" stroke-width="2"/>' +
      '<ellipse cx="75" cy="102" rx="11" ry="6" fill="#E3B37E" stroke="#C89460" stroke-width="2"/>' +
      '<ellipse cx="60" cy="86" rx="27" ry="19" fill="#E3B37E" stroke="#C89460" stroke-width="2.5"/>' +
      '<ellipse cx="32" cy="44" rx="11" ry="20" fill="#B88252" transform="rotate(16 32 44)"/>' +
      '<ellipse cx="88" cy="44" rx="11" ry="20" fill="#B88252" transform="rotate(-16 88 44)"/>' +
      '<circle cx="60" cy="50" r="28" fill="#E3B37E" stroke="#C89460" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="61" rx="15" ry="11" fill="#F8E7CF"/>' +
      '<ellipse cx="60" cy="55" rx="5.2" ry="3.8" fill="#3A2A20"/>' +
      '<path d="M56 66 Q60 74 64 66 Z" fill="#F08B8B"/>' +
      '<path d="M60 59 Q56 66 51 63 M60 59 Q64 66 69 63" fill="none" stroke="#7A5535" stroke-width="2" stroke-linecap="round"/>' +
      '<g class="zoo-eye"><circle cx="49" cy="46" r="3.5" fill="#17252B"/><circle cx="50" cy="44.8" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="zoo-eye"><circle cx="71" cy="46" r="3.5" fill="#17252B"/><circle cx="72" cy="44.8" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="56" rx="5" ry="3" fill="#F7B0A0" opacity="0.65"/>' +
      '<ellipse cx="78" cy="56" rx="5" ry="3" fill="#F7B0A0" opacity="0.65"/>'
    ),
    cat: svgWrap(
      '<path d="M88 92 Q106 88 100 68" fill="none" stroke="#E0A15E" stroke-width="9" stroke-linecap="round"/>' +
      '<ellipse cx="46" cy="102" rx="10.5" ry="5.5" fill="#F4CE9C" stroke="#D9A566" stroke-width="2"/>' +
      '<ellipse cx="74" cy="102" rx="10.5" ry="5.5" fill="#F4CE9C" stroke="#D9A566" stroke-width="2"/>' +
      '<ellipse cx="60" cy="86" rx="26" ry="20" fill="#F4CE9C" stroke="#D9A566" stroke-width="2.5"/>' +
      '<path d="M36 36 L40 11 L59 26 Z" fill="#F4CE9C" stroke="#D9A566" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M41 30 L43 18 L53 26 Z" fill="#F6B4A6"/>' +
      '<path d="M84 36 L80 11 L61 26 Z" fill="#F4CE9C" stroke="#D9A566" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M79 30 L77 18 L67 26 Z" fill="#F6B4A6"/>' +
      '<circle cx="60" cy="50" r="27" fill="#F4CE9C" stroke="#D9A566" stroke-width="2.5"/>' +
      '<path d="M55 27 L55 35 M60 25 L60 34 M65 27 L65 35" fill="none" stroke="#D9A566" stroke-width="3" stroke-linecap="round"/>' +
      '<g class="zoo-eye"><circle cx="50" cy="51" r="3.6" fill="#17252B"/><circle cx="51" cy="49.8" r="1.2" fill="#FFFFFF"/></g>' +
      '<g class="zoo-eye"><circle cx="70" cy="51" r="3.6" fill="#17252B"/><circle cx="71" cy="49.8" r="1.2" fill="#FFFFFF"/></g>' +
      '<path d="M56 58 L64 58 L60 63 Z" fill="#E58C8C"/>' +
      '<path d="M60 63 Q56 68 51 65 M60 63 Q64 68 69 65" fill="none" stroke="#8A5E3A" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M38 56 L24 53 M38 62 L25 63 M82 56 L96 53 M82 62 L95 63" fill="none" stroke="#C99B65" stroke-width="1.6" stroke-linecap="round"/>' +
      '<ellipse cx="42" cy="60" rx="5" ry="3" fill="#F7A796" opacity="0.65"/>' +
      '<ellipse cx="78" cy="60" rx="5" ry="3" fill="#F7A796" opacity="0.65"/>'
    )
  };

  function animalSvg(species) { return ANIMAL_SVG[species] || ANIMAL_SVG.goose; }

  /* ---------------------------------------------------------------
     3. 상태 저장 (localStorage) · 녹음 저장 (IndexedDB)
     --------------------------------------------------------------- */
  var state = { animals: [], muted: false };
  var selectedId = null;
  var voiceBlobs = {};
  var buffers = {};
  var animalVoice = {};
  var playTokens = {};
  var lastPlay = null;

  function loadState() {
    var parsed = null;
    try { parsed = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') return;
    state.muted = !!parsed.muted;
    if (Array.isArray(parsed.animals)) {
      state.animals = parsed.animals.filter(function (a) {
        return a && typeof a.id === 'string' && SPECIES[a.species];
      }).map(function (a) {
        return {
          id: a.id,
          species: a.species,
          name: String(a.name || SPECIES[a.species].defaultName).slice(0, 16),
          x: clamp(num(a.x, 0.17), 0.07, 0.93),
          y: clamp(num(a.y, 0.56), 0.14, 0.84),
          hasVoice: !!a.hasVoice,
          createdAt: num(a.createdAt, Date.now())
        };
      });
    }
  }
  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, muted: state.muted, animals: state.animals }));
    } catch (e) {}
  }

  var idb = (function () {
    var dbPromise = null;
    function open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
        var req;
        try { req = indexedDB.open('ieumseon-zoo', 1); } catch (e) { reject(e); return; }
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains('voices')) db.createObjectStore('voices');
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error('idb open')); };
      });
      dbPromise.catch(function () { dbPromise = null; });
      return dbPromise;
    }
    function run(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var t = db.transaction('voices', mode);
          var req = fn(t.objectStore('voices'));
          t.oncomplete = function () { resolve(req ? req.result : undefined); };
          t.onerror = function () { reject(t.error); };
          t.onabort = function () { reject(t.error); };
        });
      });
    }
    return {
      get: function (k) { return run('readonly', function (s) { return s.get(k); }); },
      put: function (k, v) { return run('readwrite', function (s) { return s.put(v, k); }); },
      del: function (k) { return run('readwrite', function (s) { return s.delete(k); }); },
      clear: function () { return run('readwrite', function (s) { return s.clear(); }); }
    };
  })();

  /* ---------------------------------------------------------------
     4. Web Audio 엔진 (녹음 재생 · 합성 울음 · 구역 효과 · 랭킹 톤)
     --------------------------------------------------------------- */
  var audio = { ctx: null, master: null, rankGain: null };
  var activeVoices = [];

  function ensureAudio() {
    if (audio.ctx) { resumeAudio(); return audio.ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = state.muted ? 0 : 0.9;
      audio.master.connect(audio.ctx.destination);
      audio.rankGain = audio.ctx.createGain();
      audio.rankGain.gain.value = 0.9;
      audio.rankGain.connect(audio.ctx.destination);
    } catch (e) {
      audio.ctx = null; audio.master = null; audio.rankGain = null;
    }
    if (audio.ctx) resumeAudio();
    return audio.ctx;
  }
  function resumeAudio() {
    if (audio.ctx && audio.ctx.state === 'suspended') {
      try { audio.ctx.resume(); } catch (e) {}
    }
  }

  function makeOutput(zone, destination) {
    var ctx = audio.ctx;
    var dest = destination || audio.master;
    if (zone === 'echo' && ctx) {
      var input = ctx.createGain();
      var dry = ctx.createGain(); dry.gain.value = 0.85;
      var wet = ctx.createGain(); wet.gain.value = 0.5;
      var delay = ctx.createDelay(1.0); delay.delayTime.value = 0.26;
      var fb = ctx.createGain(); fb.gain.value = 0.4;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100;
      input.connect(dry); dry.connect(dest);
      input.connect(delay); delay.connect(lp); lp.connect(wet); wet.connect(dest);
      lp.connect(fb); fb.connect(delay);
      return {
        input: input,
        disconnect: function () {
          try { input.disconnect(); dry.disconnect(); wet.disconnect(); } catch (e) {}
        }
      };
    }
    return { input: dest, disconnect: function () {} };
  }

  function stopVoice(v) {
    if (!v) return;
    try { v.stop(); } catch (e) {}
    var i = activeVoices.indexOf(v);
    if (i >= 0) activeVoices.splice(i, 1);
  }
  function stopAllVoices() {
    activeVoices.slice().forEach(stopVoice);
    activeVoices.length = 0;
    animalVoice = {};
  }

  function readBlobArrayBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsArrayBuffer(blob);
    });
  }

  function decodeBlob(id) {
    var blob = voiceBlobs[id];
    if (!blob) return Promise.resolve(null);
    if (buffers[id]) return Promise.resolve(buffers[id]);
    return readBlobArrayBuffer(blob).then(function (ab) {
      return new Promise(function (resolve) {
        var dctx = null;
        try {
          var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
          dctx = OAC ? new OAC(1, 1, 44100) : ensureAudio();
        } catch (e) { dctx = null; }
        if (!dctx) { resolve(null); return; }
        var done = false;
        function finish(buf) { if (done) return; done = true; resolve(buf || null); }
        try {
          var p = dctx.decodeAudioData(ab, finish, function () { finish(null); });
          if (p && typeof p.then === 'function') p.then(finish, function () { finish(null); });
        } catch (e) { finish(null); }
      });
    }).then(function (buf) {
      if (buf) buffers[id] = buf;
      return buf;
    }).catch(function () { return null; });
  }

  function playBuffer(buf, zone, animalId) {
    var ctx = audio.ctx;
    if (!ctx || !buf) return null;
    var rate = zone === 'hill' ? 1.2 : 1.0;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    var out = makeOutput(zone, audio.master);
    src.connect(out.input);
    var voice = {
      animalId: animalId || null,
      stop: function () {
        try { src.onended = null; src.stop(); } catch (e) {}
        try { src.disconnect(); } catch (e) {}
        out.disconnect();
      }
    };
    activeVoices.push(voice);
    src.onended = function () {
      var i = activeVoices.indexOf(voice);
      if (i >= 0) activeVoices.splice(i, 1);
      if (voice.animalId && animalVoice[voice.animalId] === voice) animalVoice[voice.animalId] = null;
      out.disconnect();
    };
    try { src.start(); } catch (e) { stopVoice(voice); return null; }
    return voice;
  }

  function synthCall(speciesKey, zone, destination, toneOverride) {
    var ctx = audio.ctx;
    if (!ctx) return null;
    var spec = toneOverride || (SPECIES[speciesKey] || SPECIES.goose).call;
    var rate = zone === 'hill' ? 1.2 : 1.0;
    var out = makeOutput(zone, destination || audio.master);
    var nodes = [];
    var t = ctx.currentTime + 0.03;
    for (var i = 0; i < spec.count; i++) {
      var dur = spec.dur / rate;
      var f0 = Math.max(40, spec.f0 * rate);
      var f1 = Math.max(40, spec.f1 * rate);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var filter = ctx.createBiquadFilter();
      osc.type = spec.wave;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.92);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.lp || 1800, t);
      filter.Q.value = 0.7;
      var amp = Math.max(0.02, spec.vol || 0.2);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(amp, t + Math.min(0.035, dur * 0.3));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.98);
      osc.connect(filter); filter.connect(gain); gain.connect(out.input);
      osc.start(t); osc.stop(t + dur + 0.03);
      nodes.push(osc, gain, filter);
      if (spec.vibrato) {
        var lfo = ctx.createOscillator();
        var lg = ctx.createGain();
        lfo.frequency.value = spec.vibrato;
        lg.gain.value = spec.vibDepth || 12;
        lfo.connect(lg); lg.connect(osc.frequency);
        lfo.start(t); lfo.stop(t + dur + 0.03);
        nodes.push(lfo, lg);
      }
      t += (spec.dur + spec.gap) / rate;
    }
    var voice = {
      animalId: null,
      stop: function () {
        nodes.forEach(function (n) {
          try { if (n.stop) n.stop(); } catch (e) {}
          try { n.disconnect(); } catch (e) {}
        });
        out.disconnect();
      }
    };
    activeVoices.push(voice);
    var tail = (t - ctx.currentTime) * 1000 + (zone === 'echo' ? 1800 : 500);
    setTimeout(function () {
      var idx = activeVoices.indexOf(voice);
      if (idx >= 0) activeVoices.splice(idx, 1);
      if (voice.animalId && animalVoice[voice.animalId] === voice) animalVoice[voice.animalId] = null;
      out.disconnect();
    }, Math.max(80, tail));
    return voice;
  }

  /* ---------------------------------------------------------------
     5. 우리 렌더링 · 드래그 · 클릭 재생
     --------------------------------------------------------------- */
  function findAnimal(id) {
    if (!id) return null;
    for (var i = 0; i < state.animals.length; i++) {
      if (state.animals[i].id === id) return state.animals[i];
    }
    return null;
  }
  function findAnimalEl(id) {
    var box = $('#zoo-animals');
    if (!box || !id) return null;
    return box.querySelector('.zoo-animal[data-id="' + id + '"]');
  }

  function emitPlay(a, source, zone) {
    lastPlay = { id: a.id, name: a.name, species: a.species, zone: zone, source: source, at: Date.now() };
    var stage = $('#zoo-stage');
    if (stage) stage.dataset.lastPlay = a.id + ':' + source;
    try {
      document.dispatchEvent(new CustomEvent('zoo:play', { detail: lastPlay }));
    } catch (e) {}
  }

  function bubbleFor(a) {
    var list = (SPECIES[a.species] || SPECIES.goose).bubbles;
    return list[Math.floor(Math.random() * list.length)];
  }

  function sparkAnimal(el, a) {
    el.classList.remove('is-playing', 'is-hop');
    void el.offsetWidth;
    el.classList.add('is-playing');
    var b = el.querySelector('.zoo-bubble');
    if (b) b.textContent = bubbleFor(a);
    if (el._playTimer) clearTimeout(el._playTimer);
    el._playTimer = setTimeout(function () { el.classList.remove('is-playing'); }, 1350);
    el.classList.add('is-hop');
    if (el._hopTimer) clearTimeout(el._hopTimer);
    el._hopTimer = setTimeout(function () { el.classList.remove('is-hop'); }, 620);
  }

  function playAnimal(a, source) {
    if (!a) return;
    if (state.muted) {
      if (source === 'manual') showToast('소리를 꺼 두었어요. 우리 오른쪽 위의 소리 켜기를 눌러 주세요.');
      return;
    }
    ensureAudio();
    armAuto();
    var el = findAnimalEl(a.id);
    if (el) sparkAnimal(el, a);
    var zone = zoneOf(a.x);
    emitPlay(a, source, zone);
    if (animalVoice[a.id]) {
      stopVoice(animalVoice[a.id]);
      animalVoice[a.id] = null;
    }
    var token = (playTokens[a.id] || 0) + 1;
    playTokens[a.id] = token;
    if (voiceBlobs[a.id]) {
      decodeBlob(a.id).then(function (buf) {
        if (playTokens[a.id] !== token || state.muted) return;
        var v = null;
        if (buf) {
          v = playBuffer(buf, zone, a.id);
        }
        if (!v) {
          v = synthCall(a.species, zone);
          if (v) v.animalId = a.id;
        }
        if (v) animalVoice[a.id] = v;
      });
    } else {
      var sv = synthCall(a.species, zone);
      if (sv) {
        sv.animalId = a.id;
        animalVoice[a.id] = sv;
      }
    }
  }

  function selectAnimal(id) {
    selectedId = id;
    updateChrome();
  }

  function spawnFoot(x, y) {
    var box = $('#zoo-animals');
    if (!box) return;
    var f = document.createElement('span');
    f.className = 'zoo-foot';
    f.setAttribute('aria-hidden', 'true');
    f.style.left = (x * 100).toFixed(2) + '%';
    f.style.top = (y * 100).toFixed(2) + '%';
    f.style.setProperty('--rot', (Math.random() * 36 - 18).toFixed(0) + 'deg');
    box.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1700);
  }

  function bindAnimal(el, a) {
    var drag = null;

    el.addEventListener('dragstart', function (ev) { ev.preventDefault(); });

    el.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if (drag) return;
      ensureAudio();
      var box = $('#zoo-animals');
      var rect = box.getBoundingClientRect();
      var cx = rect.left + a.x * rect.width;
      var cy = rect.top + a.y * rect.height;
      drag = {
        id: ev.pointerId,
        startX: ev.clientX, startY: ev.clientY,
        offX: ev.clientX - cx, offY: ev.clientY - cy,
        rect: rect, moved: false,
        footX: cx, footY: cy
      };
      try { el.setPointerCapture(ev.pointerId); } catch (e) {}
      el.classList.add('is-grabbing');
    });

    el.addEventListener('pointermove', function (ev) {
      if (!drag || drag.id !== ev.pointerId) return;
      var dx = ev.clientX - drag.startX;
      var dy = ev.clientY - drag.startY;
      if (!drag.moved && Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      var rect = drag.rect;
      var nx = clamp((ev.clientX - drag.offX - rect.left) / rect.width, 0.07, 0.93);
      var ny = clamp((ev.clientY - drag.offY - rect.top) / rect.height, 0.14, 0.84);
      a.x = nx; a.y = ny;
      el.style.left = (nx * 100).toFixed(2) + '%';
      el.style.top = (ny * 100).toFixed(2) + '%';
      var z = zoneOf(nx);
      if (el.dataset.zone !== z) el.dataset.zone = z;
      var px = rect.left + nx * rect.width;
      var py = rect.top + ny * rect.height;
      if (Math.sqrt((px - drag.footX) * (px - drag.footX) + (py - drag.footY) * (py - drag.footY)) > 42) {
        drag.footX = px; drag.footY = py;
        spawnFoot(nx + (Math.random() - 0.5) * 0.05, ny + 0.045);
      }
    });

    function finishDrag(ev, cancelled) {
      if (!drag || drag.id !== ev.pointerId) return;
      var moved = drag.moved;
      drag = null;
      el.classList.remove('is-grabbing');
      try { el.releasePointerCapture(ev.pointerId); } catch (e) {}
      if (!moved) return;
      el._dragged = true;
      if (cancelled) return;
      var z = zoneOf(a.x);
      el.dataset.zone = z;
      el.setAttribute('aria-label', a.name + ' · ' + ZONES[z].name + ' · 목소리 듣기');
      saveState();
      updateChrome();
      showToast(a.name + ' · ' + ZONES[z].name + ' (' + ZONES[z].hint + ')');
      if (!state.muted) playAnimal(a, 'drop');
    }
    el.addEventListener('pointerup', function (ev) { finishDrag(ev, false); });
    el.addEventListener('pointercancel', function (ev) { finishDrag(ev, true); });

    el.addEventListener('click', function () {
      if (el._dragged) { el._dragged = false; return; }
      selectAnimal(a.id);
      playAnimal(a, 'manual');
    });
  }

  function renderAnimals() {
    var box = $('#zoo-animals');
    if (!box) return;
    box.innerHTML = '';
    state.animals.forEach(function (a) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'zoo-animal';
      el.dataset.id = a.id;
      el.dataset.species = a.species;
      el.dataset.zone = zoneOf(a.x);
      el.style.left = (a.x * 100).toFixed(2) + '%';
      el.style.top = (a.y * 100).toFixed(2) + '%';
      el.setAttribute('aria-label', a.name + ' · ' + ZONES[zoneOf(a.x)].name + ' · 목소리 듣기');
      el.innerHTML =
        '<span class="zoo-ripple" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="zoo-bubble" aria-hidden="true"></span>' +
        '<span class="zoo-figure" aria-hidden="true">' + animalSvg(a.species) + '</span>' +
        '<span class="zoo-name"></span>';
      el.querySelector('.zoo-name').textContent = a.name;
      bindAnimal(el, a);
      box.appendChild(el);
    });
    if (selectedId && !findAnimal(selectedId)) selectedId = null;
    updateChrome();
  }

  /* ---------------------------------------------------------------
     6. 6초 자동 울음 · 음소거 · 상태 표시
     --------------------------------------------------------------- */
  var auto = { timer: null, remaining: AUTO_SEC, index: -1, armed: false };

  function armAuto() {
    if (auto.armed) return;
    auto.armed = true;
    auto.remaining = AUTO_SEC;
    if (!auto.timer) auto.timer = setInterval(autoTick, 1000);
    updateChrome();
  }

  function autoTick() {
    if (!state.animals.length || state.muted || document.hidden) {
      updateAutoStatus();
      return;
    }
    auto.remaining -= 1;
    if (auto.remaining <= 0) {
      auto.remaining = AUTO_SEC;
      var list = state.animals;
      auto.index = (auto.index + 1) % list.length;
      playAnimal(list[auto.index], 'auto');
    }
    updateAutoStatus();
  }

  function updateAutoStatus() {
    var el = $('#zoo-auto-status');
    if (!el) return;
    el.classList.remove('is-on', 'is-off');
    if (!state.animals.length) {
      el.textContent = '거위 본인 확인을 마치면 우리가 열려요.';
    } else if (state.muted) {
      el.classList.add('is-off');
      el.textContent = '소리를 꺼 두었어요. 오른쪽 위 소리 켜기를 누르면 다시 울어요.';
    } else if (!auto.armed) {
      el.textContent = '동물을 한 번 누르면 6초마다 자동으로 울기 시작해요.';
    } else {
      el.classList.add('is-on');
      el.textContent = '6초마다 자동으로 울고 있어요 · 다음 울음 ' + auto.remaining + '초 뒤';
    }
  }

  function setMuted(m, silent) {
    state.muted = !!m;
    if (audio.master) audio.master.gain.value = state.muted ? 0 : 0.9;
    if (state.muted) {
      stopAllVoices();
    } else {
      auto.remaining = AUTO_SEC;
      ensureAudio();
      armAuto();
      if (!silent) showToast('소리를 켰어요. 6초마다 다시 울어요.');
    }
    if (state.muted && !silent) showToast('우리 소리를 꺼 두었어요. 소리와 6초 자동 울음을 멈췄어요.');
    saveState();
    updateChrome();
  }

  function updateChrome() {
    var section = $('#zoo');
    if (!section) return;
    var n = state.animals.length;
    section.classList.toggle('has-animals', n > 0);
    section.dataset.muted = state.muted ? 'true' : 'false';
    section.dataset.armed = auto.armed ? 'true' : 'false';

    var stage = $('#zoo-stage');
    if (stage) {
      stage.dataset.muted = state.muted ? 'true' : 'false';
      stage.dataset.animals = String(n);
      stage.dataset.auto = auto.armed && !state.muted ? 'on' : 'off';
    }
    var empty = $('#zoo-empty');
    if (empty) empty.hidden = n > 0;

    var mute = $('#zoo-mute');
    if (mute) {
      mute.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      mute.setAttribute('aria-label', state.muted ? '우리 소리 켜기' : '우리 소리 음소거');
      var label = $('#zoo-mute-label');
      if (label) label.textContent = state.muted ? '소리 켜기' : '음소거';
    }

    $$('.zoo-animal').forEach(function (el) {
      el.classList.toggle('is-selected', el.dataset.id === selectedId);
    });

    var sel = findAnimal(selectedId);
    var selLabel = $('#zoo-selected-label');
    if (selLabel) {
      if (sel) {
        var z = ZONES[zoneOf(sel.x)];
        selLabel.textContent = sel.name + ' · ' + SPECIES[sel.species].ko + ' · ' + z.name + ' (' + z.hint + ') · ' + (sel.hasVoice ? '내 녹음 목소리' : '기본 합성 소리');
      } else if (n) {
        selLabel.textContent = '동물을 누르면 이름과 소리 구역이 여기에 보여요. 잡아서 다른 구역으로 옮길 수도 있어요.';
      } else {
        selLabel.textContent = '거위 본인 확인을 마치면 우리가 열려요.';
      }
    }

    var rere = $('#zoo-rerecord-btn');
    var del = $('#zoo-delete-btn');
    var reset = $('#zoo-reset-btn');
    if (rere) rere.disabled = !sel;
    if (del) del.disabled = !sel;
    if (reset) reset.disabled = n === 0;

    updateAutoStatus();
  }

  var toastTimer = null;
  function showToast(msg) {
    var t = $('#zoo-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2800);
  }

  /* ---------------------------------------------------------------
     7. 동물 추가 · 삭제 · 초기화
     --------------------------------------------------------------- */
  var SLOTS = [[0.17, 0.56], [0.27, 0.40], [0.08, 0.42], [0.24, 0.72], [0.09, 0.70], [0.30, 0.55]];
  function pickSlot() {
    var best = SLOTS[0], bestScore = -1;
    SLOTS.forEach(function (s) {
      var minD = 1e9;
      state.animals.forEach(function (a) {
        var d = Math.sqrt((a.x - s[0]) * (a.x - s[0]) + (a.y - s[1]) * (a.y - s[1]));
        if (d < minD) minD = d;
      });
      if (minD > bestScore) { bestScore = minD; best = s; }
    });
    return {
      x: clamp(best[0] + (Math.random() - 0.5) * 0.03, 0.07, 0.31),
      y: clamp(best[1] + (Math.random() - 0.5) * 0.06, 0.2, 0.8)
    };
  }
  function newId() {
    return 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function deleteSelected() {
    var a = findAnimal(selectedId);
    if (!a) return;
    if (animalVoice[a.id]) stopVoice(animalVoice[a.id]);
    delete animalVoice[a.id];
    delete voiceBlobs[a.id];
    delete buffers[a.id];
    playTokens[a.id] = 0;
    idb.del(a.id).catch(function () {});
    state.animals = state.animals.filter(function (x) { return x.id !== a.id; });
    selectedId = null;
    saveState();
    renderAnimals();
    showToast(a.name + '를 우리에서 보내 줬어요.');
  }

  function resetZoo() {
    stopAllVoices();
    state.animals = [];
    selectedId = null;
    auto.index = -1;
    auto.remaining = AUTO_SEC;
    voiceBlobs = {};
    buffers = {};
    idb.clear().catch(function () {});
    saveState();
    renderAnimals();
    showToast('우리를 새로 비웠어요. 거위 본인 확인부터 다시 시작해요.');
  }

  function armConfirm(btn, confirmText, action) {
    if (!btn) return;
    var armed = false;
    var timer = null;
    var orig = btn.textContent;
    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      if (!armed) {
        armed = true;
        btn.classList.add('is-confirming');
        btn.textContent = confirmText;
        timer = setTimeout(function () {
          armed = false;
          btn.classList.remove('is-confirming');
          btn.textContent = orig;
        }, 3200);
        return;
      }
      if (timer) clearTimeout(timer);
      armed = false;
      btn.classList.remove('is-confirming');
      btn.textContent = orig;
      action();
    });
  }

  /* ---------------------------------------------------------------
     8. 거위 본인 확인 모달 · 녹음
     --------------------------------------------------------------- */
  var verify = { open: false, mode: 'new', species: 'goose', animalId: null, opener: null };
  var speciesOpener = null;

  var rec = {
    state: 'idle',
    stream: null,
    recorder: null,
    chunks: [],
    abort: false,
    startedAt: 0,
    tickTimer: null,
    rafId: 0,
    analyser: null,
    meterSource: null,
    data: null,
    url: null,
    preview: null
  };

  function showError(msg) {
    var el = $('#verify-error');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }
  function hideError() {
    var el = $('#verify-error');
    if (!el) return;
    el.hidden = true;
    el.textContent = '';
  }

  function setMeter(level) {
    var fill = $('#verify-meter-fill');
    var meter = $('#verify-meter');
    var v = clamp(Math.round(level), 0, 100);
    if (fill) fill.style.width = v + '%';
    if (meter) meter.setAttribute('aria-valuenow', String(v));
  }

  function stopTracks() {
    if (rec.meterSource) { try { rec.meterSource.disconnect(); } catch (e) {} rec.meterSource = null; }
    rec.analyser = null;
    if (rec.stream) {
      try { rec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      rec.stream = null;
    }
  }

  function clearReady() {
    if (rec.preview) { try { rec.preview.pause(); } catch (e) {} rec.preview = null; }
    if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) {} rec.url = null; }
    rec.data = null;
    rec.state = 'idle';
    var pb = $('#verify-playback'); if (pb) pb.hidden = true;
    var enter = $('#verify-enter-btn'); if (enter) enter.disabled = true;
    var prev = $('#verify-preview-btn'); if (prev) prev.textContent = '미리듣기';
    var timer = $('#verify-timer'); if (timer) timer.textContent = '00:00 / 00:15';
    var rb = $('#verify-record');
    if (rb) { rb.dataset.recording = 'false'; rb.setAttribute('aria-label', '녹음 시작'); }
    setMeter(0);
  }

  function resetRecorder() {
    if (rec.tickTimer) { clearInterval(rec.tickTimer); rec.tickTimer = null; }
    cancelAnimationFrame(rec.rafId);
    stopTracks();
    clearReady();
    rec.chunks = [];
    var st = $('#verify-rec-state');
    if (st) st.textContent = '빨간 버튼을 누르면 최대 15초 동안 녹음해요.';
    hideError();
  }

  function stopRecorderAbort() {
    if (rec.tickTimer) { clearInterval(rec.tickTimer); rec.tickTimer = null; }
    cancelAnimationFrame(rec.rafId);
    if (rec.recorder && rec.recorder.state !== 'inactive') {
      rec.abort = true;
      try { rec.recorder.stop(); } catch (e) {}
    }
    rec.recorder = null;
    stopTracks();
    setMeter(0);
  }

  function failMic(msg) {
    rec.state = 'idle';
    stopTracks();
    var rb = $('#verify-record');
    if (rb) { rb.dataset.recording = 'false'; rb.setAttribute('aria-label', '녹음 시작'); }
    var st = $('#verify-rec-state');
    if (st) st.textContent = '녹음을 쓸 수 없어요. 아래 기본 소리로 입장하면 돼요.';
    showError(msg);
  }

  function startRecording() {
    hideError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      failMic('이 브라우저에서는 녹음을 쓸 수 없어요. 아래 기본 소리 버튼으로 입장해 주세요.');
      return;
    }
    rec.state = 'requesting';
    var stEl = $('#verify-rec-state');
    if (stEl) stEl.textContent = '마이크를 준비하고 있어요...';
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
      if (!verify.open) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        rec.state = 'idle';
        return;
      }
      rec.stream = stream;
      rec.chunks = [];
      rec.abort = false;
      var mime = '';
      var candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
        for (var i = 0; i < candidates.length; i++) {
          if (MediaRecorder.isTypeSupported(candidates[i])) { mime = candidates[i]; break; }
        }
      }
      var recorder;
      try { recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
      catch (e) {
        try { recorder = new MediaRecorder(stream); mime = ''; }
        catch (e2) { failMic('녹음을 시작하지 못했어요. 아래 기본 소리 버튼으로 입장해 주세요.'); return; }
      }
      rec.recorder = recorder;
      recorder.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) rec.chunks.push(ev.data);
      };
      recorder.onstop = function () {
        var aborted = rec.abort;
        rec.abort = false;
        rec.recorder = null;
        if (aborted || !verify.open) { rec.state = 'idle'; return; }
        var type = recorder.mimeType || mime || 'audio/webm';
        var blob = new Blob(rec.chunks, { type: type });
        rec.chunks = [];
        var st = $('#verify-rec-state');
        var rb = $('#verify-record');
        if (!blob.size) {
          rec.state = 'idle';
          if (rb) { rb.dataset.recording = 'false'; rb.setAttribute('aria-label', '녹음 시작'); }
          if (st) st.textContent = '녹음이 비어 있어요. 빨간 버튼을 다시 눌러 주세요.';
          return;
        }
        if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) {} }
        rec.data = blob;
        rec.url = URL.createObjectURL(blob);
        rec.state = 'ready';
        var pb = $('#verify-playback'); if (pb) pb.hidden = false;
        var enter = $('#verify-enter-btn'); if (enter) enter.disabled = false;
        var tt = $('#verify-timer');
        if (tt) tt.textContent = fmtTime(Date.now() - rec.startedAt) + ' / 00:15';
        if (st) st.textContent = '녹음 완료! 미리듣기로 들어 보고, 괜찮으면 입장하기를 눌러 주세요.';
        if (rb) { rb.dataset.recording = 'false'; rb.setAttribute('aria-label', '다시 녹음'); }
        setMeter(0);
      };

      rec.startedAt = Date.now();
      rec.state = 'recording';
      var rb = $('#verify-record');
      if (rb) { rb.dataset.recording = 'true'; rb.setAttribute('aria-label', '녹음 멈추기'); }
      if (stEl) stEl.textContent = '듣고 있어요... 아무 소리나 내 주세요!';

      try {
        var mctx = ensureAudio();
        if (mctx) {
          rec.meterSource = mctx.createMediaStreamSource(stream);
          rec.analyser = mctx.createAnalyser();
          rec.analyser.fftSize = 512;
          rec.analyser.smoothingTimeConstant = 0.6;
          rec.meterSource.connect(rec.analyser);
        }
      } catch (e) { rec.analyser = null; }

      var buf = rec.analyser ? new Uint8Array(rec.analyser.fftSize) : null;
      function meterLoop() {
        if (rec.state !== 'recording') return;
        if (rec.analyser && buf) {
          rec.analyser.getByteTimeDomainData(buf);
          var sum = 0;
          for (var j = 0; j < buf.length; j++) {
            var v = (buf[j] - 128) / 128;
            sum += v * v;
          }
          var rms = Math.sqrt(sum / buf.length);
          setMeter(Math.min(100, rms * 260));
        }
        rec.rafId = requestAnimationFrame(meterLoop);
      }
      meterLoop();

      rec.tickTimer = setInterval(function () {
        if (rec.state !== 'recording') return;
        var elapsed = Date.now() - rec.startedAt;
        var tt2 = $('#verify-timer');
        if (tt2) tt2.textContent = fmtTime(elapsed) + ' / 00:15';
        if (elapsed >= MAX_REC_MS) stopRecording();
      }, 100);

      try { recorder.start(); }
      catch (e) { failMic('녹음을 시작하지 못했어요. 아래 기본 소리 버튼으로 입장해 주세요.'); }
    }).catch(function (err) {
      var name = err && err.name ? err.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        failMic('마이크 권한을 허락하지 않으셨어요. 주소창의 마이크 아이콘에서 허용으로 바꾸거나, 아래 기본 소리로 바로 입장해 주세요.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
        failMic('마이크를 찾지 못했어요. 아래 기본 소리로 바로 입장해 주세요.');
      } else {
        failMic('마이크를 켜지 못했어요. 아래 기본 소리로 바로 입장해 주세요.');
      }
    });
  }

  function stopRecording() {
    if (rec.state !== 'recording') return;
    rec.state = 'stopping';
    if (rec.tickTimer) { clearInterval(rec.tickTimer); rec.tickTimer = null; }
    cancelAnimationFrame(rec.rafId);
    stopTracks();
    setMeter(0);
    var rb = $('#verify-record');
    if (rb) rb.dataset.recording = 'false';
    var st = $('#verify-rec-state');
    if (st) st.textContent = '녹음을 정리하고 있어요...';
    try { rec.recorder.stop(); } catch (e) {}
  }

  function onRecordClick() {
    if (rec.state === 'recording') { stopRecording(); return; }
    if (rec.state === 'requesting' || rec.state === 'stopping') return;
    if (rec.state === 'ready') clearReady();
    var st = $('#verify-rec-state');
    if (st) st.textContent = '빨간 버튼을 누르면 최대 15초 동안 녹음해요.';
    startRecording();
  }

  function togglePreview() {
    if (!rec.url) return;
    var btn = $('#verify-preview-btn');
    if (rec.preview) {
      try { rec.preview.pause(); } catch (e) {}
      rec.preview = null;
      if (btn) btn.textContent = '미리듣기';
      return;
    }
    var a = new Audio(rec.url);
    rec.preview = a;
    if (btn) btn.textContent = '멈추기';
    a.onended = function () {
      rec.preview = null;
      if (btn) btn.textContent = '미리듣기';
    };
    var p = a.play();
    if (p && p.catch) {
      p.catch(function () {
        rec.preview = null;
        if (btn) btn.textContent = '미리듣기';
        showError('미리듣기가 막혔어요. 아래 입장하기 버튼은 그대로 쓸 수 있어요.');
      });
    }
  }

  function openVerify(opts) {
    var modal = $('#verify-modal');
    if (!modal) return;
    opts = opts || {};
    verify.mode = opts.mode || 'new';
    verify.species = opts.species || 'goose';
    verify.animalId = opts.animalId || null;
    verify.opener = document.activeElement;
    if (!SPECIES[verify.species]) verify.species = 'goose';
    var target = verify.mode === 'rerecord' ? findAnimal(verify.animalId) : null;
    if (verify.mode === 'rerecord' && !target) { verify.mode = 'new'; verify.animalId = null; }
    var sp = SPECIES[verify.species];

    var title = $('#verify-title');
    var sub = $('#verify-sub');
    var nameInput = $('#verify-name');
    var enterBtn = $('#verify-enter-btn');
    var defBtn = $('#verify-default-btn');
    var animalBox = $('#verify-animal');
    if (animalBox) animalBox.innerHTML = animalSvg(verify.species);

    if (verify.mode === 'rerecord') {
      title.textContent = target.name + ' 목소리를 다시 녹음해요!';
      sub.textContent = '새 목소리로 바꾸면 우리에서 바로 새 소리로 울어요.';
      nameInput.value = target.name;
      nameInput.placeholder = '예: ' + sp.defaultName;
      enterBtn.textContent = '새 목소리로 바꾸기';
      defBtn.textContent = '기본 ' + sp.ko + ' 소리로 바꾸기';
    } else if (verify.species === 'goose') {
      title.textContent = '본인 확인이 필요합니다! 아무 소리나 들려주세요.';
      sub.textContent = '거위가 목소리를 기억해 두고, 우리에 들어가 살아요.';
      nameInput.value = sp.defaultName;
      nameInput.placeholder = '예: ' + sp.defaultName;
      enterBtn.textContent = '이 목소리로 우리 입장하기';
      defBtn.textContent = '기본 거위 소리로 바로 입장하기';
    } else {
      title.textContent = sp.ko + '도 본인 확인이 필요해요! 아무 소리나 들려주세요.';
      sub.textContent = sp.ko + '가 목소리를 기억해 두고, 우리에 들어가 살아요.';
      nameInput.value = sp.defaultName;
      nameInput.placeholder = '예: ' + sp.defaultName;
      enterBtn.textContent = '이 목소리로 우리 입장하기';
      defBtn.textContent = '기본 ' + sp.ko + ' 소리로 바로 입장하기';
    }

    resetRecorder();
    modal.hidden = false;
    document.body.classList.add('zoo-locked');
    verify.open = true;
    setTimeout(function () {
      try { nameInput.focus(); nameInput.select(); } catch (e) {}
    }, 40);
  }

  function closeVerify() {
    var modal = $('#verify-modal');
    if (!modal || modal.hidden) return;
    stopRecorderAbort();
    resetRecorder();
    modal.hidden = true;
    verify.open = false;
    var spModal = $('#species-modal');
    if (!spModal || spModal.hidden) document.body.classList.remove('zoo-locked');
    if (verify.opener && verify.opener.focus) {
      try { verify.opener.focus({ preventScroll: true }); } catch (e) {}
    }
    verify.opener = null;
  }

  function completeVerify(useRecording) {
    var sp = SPECIES[verify.species] || SPECIES.goose;
    var nameInput = $('#verify-name');
    var target = verify.mode === 'rerecord' ? findAnimal(verify.animalId) : null;
    var fallbackName = target ? target.name : sp.defaultName;
    var name = ((nameInput && nameInput.value.trim()) || fallbackName).slice(0, 16);
    var blob = useRecording ? rec.data : null;
    if (useRecording && !blob) return;

    var animal;
    var isNew = verify.mode !== 'rerecord';
    if (!isNew) {
      animal = target;
      if (!animal) return;
      animal.name = name;
      if (blob) {
        animal.hasVoice = true;
        voiceBlobs[animal.id] = blob;
        buffers[animal.id] = null;
        idb.put(animal.id, blob).catch(function () {});
      } else {
        animal.hasVoice = false;
        delete voiceBlobs[animal.id];
        delete buffers[animal.id];
        idb.del(animal.id).catch(function () {});
      }
    } else {
      var slot = pickSlot();
      animal = {
        id: newId(),
        species: verify.species,
        name: name,
        x: slot.x,
        y: slot.y,
        hasVoice: !!blob,
        createdAt: Date.now()
      };
      state.animals.push(animal);
      if (blob) {
        voiceBlobs[animal.id] = blob;
        idb.put(animal.id, blob).catch(function () {});
      }
    }

    if (state.muted) setMuted(false, true);
    saveState();
    selectedId = animal.id;
    renderAnimals();
    closeVerify();
    ensureAudio();
    armAuto();
    showToast(isNew
      ? (animal.hasVoice ? '🎙️ ' : '🪿 ') + animal.name + ', 우리에 들어왔어요!'
      : animal.name + ' 목소리를 새로 저장했어요.');

    setTimeout(function () {
      var board = $('#zoo-board');
      if (board && board.scrollIntoView) {
        try { board.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      }
      playAnimal(animal, isNew ? 'welcome' : 'manual');
    }, 80);
  }

  function initVerify() {
    var modal = $('#verify-modal');
    if (!modal) return;
    var closeBtn = $('#verify-close');
    if (closeBtn) closeBtn.addEventListener('click', closeVerify);
    $$('[data-close-verify]', modal).forEach(function (el) {
      el.addEventListener('click', closeVerify);
    });
    var nameInput = $('#verify-name');
    if (nameInput) {
      nameInput.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        var enter = $('#verify-enter-btn');
        if (enter && !enter.disabled) { enter.click(); return; }
        var def = $('#verify-default-btn');
        if (def) def.click();
      });
    }
    var recBtn = $('#verify-record');
    if (recBtn) recBtn.addEventListener('click', onRecordClick);
    var prevBtn = $('#verify-preview-btn');
    if (prevBtn) prevBtn.addEventListener('click', togglePreview);
    var reBtn = $('#verify-rerecord-btn');
    if (reBtn) {
      reBtn.addEventListener('click', function () {
        if (rec.state !== 'ready') return;
        clearReady();
        var st = $('#verify-rec-state');
        if (st) st.textContent = '빨간 버튼을 눌러 다시 녹음해 주세요.';
        hideError();
      });
    }
    var enterBtn = $('#verify-enter-btn');
    if (enterBtn) enterBtn.addEventListener('click', function () { completeVerify(true); });
    var defBtn = $('#verify-default-btn');
    if (defBtn) defBtn.addEventListener('click', function () { completeVerify(false); });
  }

  /* ---------------------------------------------------------------
     9. 동물 더 데려오기 모달
     --------------------------------------------------------------- */
  function initSpecies() {
    var modal = $('#species-modal');
    if (!modal) return;
    var grid = $('#species-grid');
    if (grid) {
      grid.innerHTML = ADD_SPECIES.map(function (key) {
        return '<button type="button" class="species-opt" data-species="' + key + '" aria-label="' + SPECIES[key].ko + ' 더 데려오기">' +
          animalSvg(key) + '<strong>' + SPECIES[key].ko + '</strong></button>';
      }).join('');
      $$('.species-opt', grid).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var key = btn.dataset.species;
          closeSpecies();
          openVerify({ mode: 'new', species: key });
        });
      });
    }
    var closeBtn = $('#species-close');
    if (closeBtn) closeBtn.addEventListener('click', closeSpecies);
    $$('[data-close-species]', modal).forEach(function (el) {
      el.addEventListener('click', closeSpecies);
    });
  }

  function openSpecies() {
    var modal = $('#species-modal');
    if (!modal) return;
    speciesOpener = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('zoo-locked');
    var first = modal.querySelector('.species-opt');
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 40);
  }
  function closeSpecies() {
    var modal = $('#species-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    var vModal = $('#verify-modal');
    if (!vModal || vModal.hidden) document.body.classList.remove('zoo-locked');
    if (speciesOpener && speciesOpener.focus) {
      try { speciesOpener.focus({ preventScroll: true }); } catch (e) {}
    }
    speciesOpener = null;
  }

  /* ---------------------------------------------------------------
     10. 이달의 인기 거위 랭킹 (예시 카드 · 합성 톤 미리듣기)
     --------------------------------------------------------------- */
  var rankVoice = null;
  var rankTimers = {};

  function playRankTone(i) {
    var data = RANKS[i];
    if (!data) return;
    ensureAudio();
    if (!audio.ctx) return;
    resumeAudio();
    if (rankVoice) { stopVoice(rankVoice); rankVoice = null; }
    var zone = data.zone || 'meadow';
    var v = synthCall('goose', zone, audio.rankGain, data.tone);
    if (v) rankVoice = v;
    var cards = $$('.rank-card');
    cards.forEach(function (c, idx) {
      var on = idx === i;
      c.classList.toggle('is-playing', on);
      var b = c.querySelector('.rank-play');
      if (b) b.classList.toggle('is-playing', on);
    });
    try {
      document.dispatchEvent(new CustomEvent('zoo:tone', { detail: { index: i, name: data.name } }));
    } catch (e) {}
    if (rankTimers[i]) clearTimeout(rankTimers[i]);
    var rate = zone === 'hill' ? 1.2 : 1.0;
    var dur = ((data.tone.dur + data.tone.gap) * data.tone.count / rate) * 1000 + (zone === 'echo' ? 1700 : 550);
    rankTimers[i] = setTimeout(function () {
      var c = $$('.rank-card')[i];
      if (c) c.classList.remove('is-playing');
      var b = $$('.rank-play')[i];
      if (b) b.classList.remove('is-playing');
    }, Math.max(700, dur));
  }

  function initRanking() {
    $$('.rank-card').forEach(function (card, i) {
      var avatar = $('.rank-avatar', card);
      if (avatar && !avatar.querySelector('svg')) avatar.innerHTML = animalSvg('goose');
      var btn = $('.rank-play', card);
      if (btn) {
        btn.addEventListener('click', function () { playRankTone(i); });
      }
    });
  }

  /* ---------------------------------------------------------------
     11. 시작
     --------------------------------------------------------------- */
  function bindClick(sel, fn) {
    var el = typeof sel === 'string' ? $(sel) : sel;
    if (el) el.addEventListener('click', fn);
    return el;
  }

  function init() {
    var section = $('#zoo');
    if (!section) return;

    loadState();
    state.animals.forEach(function (a) {
      idb.get(a.id).then(function (blob) {
        if (blob && typeof Blob !== 'undefined' && blob instanceof Blob) {
          voiceBlobs[a.id] = blob;
          delete buffers[a.id];
        } else if (a.hasVoice) {
          a.hasVoice = false;
          saveState();
          updateChrome();
        }
      }).catch(function () {});
    });

    var emptyGoose = $('#zoo-empty-goose');
    if (emptyGoose) emptyGoose.innerHTML = animalSvg('goose');

    initVerify();
    initSpecies();
    initRanking();
    renderAnimals();

    bindClick('#hero-verify-btn', function () { openVerify({ mode: 'new', species: 'goose' }); });
    bindClick('#zoo-start-btn', function () { openVerify({ mode: 'new', species: 'goose' }); });
    bindClick('#zoo-empty-btn', function () { openVerify({ mode: 'new', species: 'goose' }); });
    bindClick('#zoo-add-btn', openSpecies);
    bindClick('#zoo-mute', function () { setMuted(!state.muted); });
    bindClick('#zoo-rerecord-btn', function () {
      var a = findAnimal(selectedId);
      if (a) openVerify({ mode: 'rerecord', species: a.species, animalId: a.id });
    });
    armConfirm($('#zoo-delete-btn'), '정말 지울까요?', deleteSelected);
    armConfirm($('#zoo-reset-btn'), '정말 초기화할까요?', resetZoo);

    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var vModal = $('#verify-modal');
      var sModal = $('#species-modal');
      if (vModal && !vModal.hidden) closeVerify();
      else if (sModal && !sModal.hidden) closeSpecies();
    });

    var stage = $('#zoo-stage');
    if (stage) stage.addEventListener('pointerdown', function () { ensureAudio(); }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
