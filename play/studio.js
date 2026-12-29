/* 이음선 (ieumseon) — v7 체험: 따뜻한 초원 소리 공방 · 첫 친구는 내 거위 고정 · 친구 더 부르기 랜덤 동물 10종 · 전체 자유 횡단·휴식(walk↔rest)·겹침 · 2.5초 녹음 · 실제 음향 분석 리포트 · 이달의 인기 소리 랭킹 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function num(v, fallback) { var n = Number(v); return isFinite(n) ? n : fallback; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtRecSec(ms) { return (Math.min(MAX_REC_MS, Math.max(0, ms)) / 1000).toFixed(1); }
  // 받침 유무에 따라 조사를 골라요 (아기 토끼는 '가', 포근 양은 '이')
  function josa(word, withBatchim, withoutBatchim) {
    var w = String(word || '');
    if (!w) return withoutBatchim;
    var ch = w.charCodeAt(w.length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return withoutBatchim;
    return ((ch - 0xAC00) % 28) ? withBatchim : withoutBatchim;
  }

  /* ---------------------------------------------------------------
     1. 설정: 친구 · 소리 효과 · 랭킹 예시
     --------------------------------------------------------------- */
  var MAX_REC_MS = 2500;
  var AUTO_SEC = 6;
  var DRAG_THRESHOLD = 6;
  var STORE_KEY = 'ieumseon.studio.v3';
  var STATE_VER = 5; // v7: 첫 친구는 거위 고정 · 랜덤 동물 10종 · 직접 만든 친구만 저장·표시해요

  var SPECIES = {
    // 첫 번째 친구 — 거위 고정 (초원에 혼자 있을 때 첫 입장은 언제나 거위예요)
    goose: {
      ko: '거위', defaultName: '내 거위', bubbles: ['꽥!', '꽥꽥!'],
      call: { wave: 'sawtooth', f0: 620, f1: 430, dur: 0.30, gap: 0.16, count: 2, vol: 0.20, lp: 1500, vibrato: 26, vibDepth: 18 }
    },
    // ▼ v7 랜덤 동물 10종 — '친구 더 부르기'를 누를 때마다 이 중 한 종이 랜덤으로 찾아와요
    duck: {
      ko: '아기 오리', defaultName: '아기 오리', bubbles: ['꽥꽥!', '꽉꽉!'],
      call: { wave: 'triangle', f0: 560, f1: 400, dur: 0.18, gap: 0.10, count: 3, vol: 0.20, lp: 2300, vibrato: 30, vibDepth: 18 }
    },
    rabbit: {
      ko: '아기 토끼', defaultName: '아기 토끼', bubbles: ['깡총!', '깡총깡총!'],
      call: { wave: 'sine', f0: 900, f1: 1320, dur: 0.09, gap: 0.075, count: 3, vol: 0.18, lp: 3600, vibrato: 0, vibDepth: 0 }
    },
    sheep: {
      ko: '포근 양', defaultName: '포근 양', bubbles: ['매애~', '매애!'],
      call: { wave: 'sawtooth', f0: 360, f1: 300, dur: 0.56, gap: 0.16, count: 2, vol: 0.17, lp: 1000, vibrato: 8, vibDepth: 30 }
    },
    dog: {
      ko: '강아지', defaultName: '강아지', bubbles: ['멍멍!', '왈왈!'],
      call: { wave: 'square', f0: 250, f1: 150, dur: 0.12, gap: 0.11, count: 2, vol: 0.14, lp: 800, vibrato: 0, vibDepth: 0 }
    },
    cat: {
      ko: '고양이', defaultName: '고양이', bubbles: ['야옹~', '야옹!'],
      call: { wave: 'sine', f0: 520, f1: 820, dur: 0.48, gap: 0.14, count: 1, vol: 0.22, lp: 2400, vibrato: 6, vibDepth: 14 }
    },
    chick: {
      ko: '병아리', defaultName: '병아리', bubbles: ['삐약!', '삐약삐약!'],
      call: { wave: 'triangle', f0: 1250, f1: 1700, dur: 0.07, gap: 0.06, count: 3, vol: 0.16, lp: 4200, vibrato: 0, vibDepth: 0 }
    },
    bear: {
      ko: '아기 곰', defaultName: '아기 곰', bubbles: ['웅~', '웅웅~'],
      call: { wave: 'triangle', f0: 190, f1: 150, dur: 0.46, gap: 0.18, count: 1, vol: 0.22, lp: 700, vibrato: 9, vibDepth: 12 }
    },
    squirrel: {
      ko: '다람쥐', defaultName: '다람쥐', bubbles: ['찍찍!', '찍찍찍!'],
      call: { wave: 'square', f0: 980, f1: 780, dur: 0.06, gap: 0.05, count: 4, vol: 0.13, lp: 3000, vibrato: 0, vibDepth: 0 }
    },
    fox: {
      ko: '여우', defaultName: '여우', bubbles: ['콩콩!', '콩콩콩!'],
      call: { wave: 'triangle', f0: 700, f1: 1050, dur: 0.12, gap: 0.09, count: 2, vol: 0.18, lp: 3000, vibrato: 0, vibDepth: 0 }
    },
    frog: {
      ko: '개구리', defaultName: '개구리', bubbles: ['개굴!', '개굴개굴!'],
      call: { wave: 'sawtooth', f0: 230, f1: 180, dur: 0.14, gap: 0.08, count: 3, vol: 0.16, lp: 900, vibrato: 22, vibDepth: 20 }
    },
    // ▼ v6 이전 사물 친구 5종 — '친구 더 부르기' 기본 풀에서는 숨기되,
    //    예전 localStorage에 저장된 사물 친구가 있으면 깨지지 않고 그대로 그려지도록 호환 유지
    quill: {
      ko: '소리 깃펜', defaultName: '내 깃펜', bubbles: ['사각사각!', '소록소록'],
      call: { wave: 'triangle', f0: 880, f1: 1180, dur: 0.10, gap: 0.06, count: 3, vol: 0.18, lp: 3200, vibrato: 0, vibDepth: 0 }
    },
    lantern: {
      ko: '반딧불 랜턴', defaultName: '내 랜턴', bubbles: ['반짝반짝!', '은은하게~'],
      call: { wave: 'sine', f0: 988, f1: 784, dur: 0.34, gap: 0.14, count: 2, vol: 0.22, lp: 3600, vibrato: 6, vibDepth: 8 }
    },
    teacup: {
      ko: '찻잔 정령', defaultName: '내 찻잔', bubbles: ['짤랑!', '따끈따끈~'],
      call: { wave: 'triangle', f0: 1320, f1: 1175, dur: 0.13, gap: 0.10, count: 2, vol: 0.16, lp: 4200, vibrato: 0, vibDepth: 0 }
    },
    plane: {
      ko: '종이비행기', defaultName: '내 종이비행기', bubbles: ['슈웅~', '휘이익!'],
      call: { wave: 'sine', f0: 520, f1: 1100, dur: 0.42, gap: 0, count: 1, vol: 0.18, lp: 2800, vibrato: 0, vibDepth: 0 }
    },
    hourglass: {
      ko: '달빛 모래시계', defaultName: '내 모래시계', bubbles: ['사르르~', '하룻밤~'],
      call: { wave: 'sine', f0: 659, f1: 494, dur: 0.55, gap: 0.16, count: 2, vol: 0.20, lp: 1900, vibrato: 4, vibDepth: 10 }
    }
  };
  // v7 '친구 더 부르기' 랜덤 풀 — 동물 10종만 나와요 (사물 친구 5종은 풀에서 제외)
  var ANIMAL_SPECIES = ['duck', 'rabbit', 'sheep', 'dog', 'cat', 'chick', 'bear', 'squirrel', 'fox', 'frog'];
  var ADD_SPECIES = ANIMAL_SPECIES; // 호환용 별칭

  // 소리 효과 3종 — 초원 위에는 아이콘·라벨·빛 번짐을 두지 않아요.
  // 친구가 서 있는 자리(왼쪽·가운데·오른쪽)에 따라 소리 효과가 바뀌고,
  // 이름은 초원 밖(하단 컨트롤 바·분석 리포트)에 중립 이름으로만 조용히 보여요.
  var ZONES = {
    plain: { name: '원본 소리', hint: '그대로' },
    brisk: { name: '경쾌하게(1.2배)', hint: '빠르게' },
    echo: { name: '잔향 에코', hint: '잔향' }
  };
  function zoneOf(x) { return x < 1 / 3 ? 'plain' : x < 2 / 3 ? 'brisk' : 'echo'; }

  // 자유 횡단: 친구가 자기 자리 안에 갇히지 않고 초원 전체(좌우 8%~92%, 상하 14%~76%)를 자유롭게 걸어다녀요.
  var ROAM = { x0: 0.08, x1: 0.92, y0: 0.14, y1: 0.76 };
  var WANDER_SPEED_MIN = 22; // px/s — 친구마다 느긋한 아장아장 걸음이 조금씩 달라요(22~36)
  var WANDER_SPEED_MAX = 36;
  var REST_MIN_MS = 2200;    // 도착하면 2.2~5.5초 이 자리에서 쉬었다가 다시 출발
  var REST_MAX_MS = 5500;
  var DROP_REST_MS = 1500;   // 드래그해서 놓은 자리에서 잠깐 쉬는 시간

  var RANKS = [
    { name: '아침 거위', concept: '맑고 또렷한 첫인사 톤', friend: 'goose', zone: 'plain', tone: { wave: 'sawtooth', f0: 720, f1: 520, dur: 0.26, gap: 0.14, count: 2, vol: 0.16, lp: 1800, vibrato: 28, vibDepth: 16 } },
    { name: '반딧불 랜턴', concept: '낮고 믿음 가는 통화 목소리', friend: 'lantern', zone: 'plain', tone: { wave: 'sawtooth', f0: 420, f1: 320, dur: 0.36, gap: 0.18, count: 2, vol: 0.20, lp: 1100, vibrato: 20, vibDepth: 12 } },
    { name: '소리 깃펜', concept: '1.2배속 경쾌한 전달 톤', friend: 'quill', zone: 'brisk', tone: { wave: 'sawtooth', f0: 640, f1: 460, dur: 0.24, gap: 0.12, count: 2, vol: 0.16, lp: 1900, vibrato: 26, vibDepth: 16 } },
    { name: '찻잔 정령', concept: '부드러운 잔향 안내 톤', friend: 'teacup', zone: 'echo', tone: { wave: 'triangle', f0: 560, f1: 470, dur: 0.34, gap: 0.20, count: 2, vol: 0.22, lp: 1600, vibrato: 0, vibDepth: 0 } },
    { name: '종이비행기', concept: '밤낮없이 달려가는 긴급 안내 톤', friend: 'plane', zone: 'plain', tone: { wave: 'sawtooth', f0: 380, f1: 260, dur: 0.46, gap: 0.22, count: 2, vol: 0.18, lp: 900, vibrato: 18, vibDepth: 14 } }
  ];

  /* ---------------------------------------------------------------
     2. 친구 2D SVG — 맑고 귀여운 일반 흰 거위 + 아기 오리 + 소품 정령 5종
     --------------------------------------------------------------- */
  function svgWrap(inner) {
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }

  var FRIEND_SVG = {
    // 맑고 귀여운 일반 흰 거위 — 마녀 모자·리본·편지 가방 없이 둥근 몸과 주황 부리·발, 핑크 볼, 눈 깜박임
    goose: svgWrap(
      // 주황 물갈퀴 발
      '<rect x="44" y="96" width="7" height="12" rx="3.5" fill="#F2A24B"/>' +
      '<rect x="69" y="96" width="7" height="12" rx="3.5" fill="#F2A24B"/>' +
      '<path d="M34 111 Q34 106.5 40 106.5 L52 106.5 Q58 106.5 58 111 Q58 114 54 114 L38 114 Q34 114 34 111 Z" fill="#F2A24B"/>' +
      '<path d="M64 111 Q64 106.5 70 106.5 L82 106.5 Q88 106.5 88 111 Q88 114 84 114 L68 114 Q64 114 64 111 Z" fill="#F2A24B"/>' +
      '<path d="M41 108 V113 M48 108 V113 M71 108 V113 M78 108 V113" stroke="#D9822B" stroke-width="1.2" stroke-linecap="round"/>' +
      // 꼬리 · 둥근 몸통 · 머리 · 목
      '<path d="M33 82 Q15 77 21 90 Q26 97 39 94 Z" fill="#FFFFFF" stroke="#C4D6D3" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<ellipse cx="60" cy="80" rx="33" ry="27" fill="#FFFFFF" stroke="#C4D6D3" stroke-width="2.5"/>' +
      '<circle cx="60" cy="48" r="21" fill="#FFFFFF" stroke="#C4D6D3" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="64" rx="13.5" ry="15" fill="#FFFFFF"/>' +
      // 부드러운 날개 (한쪽 날개만 살짝 접은 모습)
      '<path d="M38 72 Q26 80 34 92 Q42 98 54 90 Q46 86 44 78 Z" fill="#EDF4F2" stroke="#C4D6D3" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M82 74 Q92 82 86 92 Q80 97 70 91 Q78 86 80 79 Z" fill="#EDF4F2" stroke="#C4D6D3" stroke-width="2" stroke-linejoin="round"/>' +
      // 머리 위 작은 깃털 두 가닥
      '<path d="M54 29 Q56 22 60 28 Q63 21 67 28" fill="none" stroke="#C4D6D3" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      // 주황 부리 (위·아래) · 콧구멍 · 살짝 핑크 볼 · 눈 깜박임
      '<path d="M51 53 Q60 47 69 53 Q68 59 60 60.5 Q52 59 51 53 Z" fill="#F2A24B" stroke="#D9822B" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M54 59 Q60 62.5 66 59 Q63.5 65.5 60 65.5 Q56.5 65.5 54 59 Z" fill="#E8903A" stroke="#D9822B" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<circle cx="57.4" cy="53.6" r="1.1" fill="#C56F1F"/>' +
      '<circle cx="62.6" cy="53.6" r="1.1" fill="#C56F1F"/>' +
      '<g class="studio-eye"><circle cx="50" cy="44.5" r="3.4" fill="#17252B"/><circle cx="51" cy="43.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="70" cy="44.5" r="3.4" fill="#17252B"/><circle cx="71" cy="43.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="41" cy="55.5" rx="5.2" ry="3" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="79" cy="55.5" rx="5.2" ry="3" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 몽글몽글 크림 노란 아기 오리 — 넓적한 주황 부리·물갈퀴 발·살짝 핑크 볼·눈 깜박임 (모자·가방 없음)
    duck: svgWrap(
      // 주황 물갈퀴 발
      '<rect x="45" y="96" width="7" height="12" rx="3.5" fill="#F2A24B"/>' +
      '<rect x="68" y="96" width="7" height="12" rx="3.5" fill="#F2A24B"/>' +
      '<path d="M35 112 Q35 107.5 41 107.5 L52 107.5 Q58 107.5 58 112 Q58 115 54 115 L39 115 Q35 115 35 112 Z" fill="#F2A24B"/>' +
      '<path d="M62 112 Q62 107.5 68 107.5 L79 107.5 Q85 107.5 85 112 Q85 115 81 115 L66 115 Q62 115 62 112 Z" fill="#F2A24B"/>' +
      '<path d="M41 109 V114 M48 109 V114 M68 109 V114 M75 109 V114" stroke="#D9822B" stroke-width="1.2" stroke-linecap="round"/>' +
      // 몽글 꼬리 · 둥근 크림 노란 몸통 · 머리
      '<path d="M34 84 Q16 78 22 91 Q27 98 40 95 Z" fill="#FFF3C4" stroke="#E2C36E" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<ellipse cx="60" cy="82" rx="32" ry="26" fill="#FFF3C4" stroke="#E2C36E" stroke-width="2.5"/>' +
      '<circle cx="60" cy="50" r="20" fill="#FFF8DC" stroke="#E2C36E" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="65" rx="13" ry="14" fill="#FFF8DC"/>' +
      // 부드러운 날개 (한쪽 날개만 살짝 접은 모습)
      '<path d="M39 74 Q27 82 35 93 Q43 99 54 91 Q46 87 45 79 Z" fill="#FFE9A6" stroke="#E2C36E" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M81 76 Q91 83 85 93 Q79 98 70 92 Q78 87 79 80 Z" fill="#FFE9A6" stroke="#E2C36E" stroke-width="2" stroke-linejoin="round"/>' +
      // 머리 위 삐죽 깃털 두 가닥
      '<path d="M55 32 Q57 24 61 30 Q64 22 68 30" fill="none" stroke="#E2C36E" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      // 넓적한 주황 부리 · 콧구멍 · 살짝 핑크 볼 · 눈 깜박임
      '<path d="M49 55 Q60 49 71 55 Q70 63 60 65 Q50 63 49 55 Z" fill="#F2A24B" stroke="#D9822B" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M52 62 Q60 66 68 62" fill="none" stroke="#D9822B" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="57" cy="55.5" r="1.1" fill="#C56F1F"/>' +
      '<circle cx="63" cy="55.5" r="1.1" fill="#C56F1F"/>' +
      '<g class="studio-eye"><circle cx="50.5" cy="45.5" r="3.4" fill="#17252B"/><circle cx="51.5" cy="44.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="69.5" cy="45.5" r="3.4" fill="#17252B"/><circle cx="70.5" cy="44.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="41.5" cy="56" rx="5" ry="2.9" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="78.5" cy="56" rx="5" ry="2.9" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 하양·분홍 긴 귀 아기 토끼 — 깡총
    rabbit: svgWrap(
      '<ellipse cx="46" cy="110" rx="12" ry="5.5" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.4"/>' +
      '<ellipse cx="74" cy="110" rx="12" ry="5.5" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.4"/>' +
      '<circle cx="23" cy="86" r="9" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.4"/>' +
      '<ellipse cx="60" cy="84" rx="29" ry="24" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="88" rx="15" ry="14" fill="#FFF4F6"/>' +
      '<ellipse cx="47" cy="25" rx="9" ry="24" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.5" transform="rotate(-8 47 25)"/>' +
      '<ellipse cx="47" cy="26" rx="4.5" ry="15" fill="#F9C6CE" transform="rotate(-8 47 26)"/>' +
      '<ellipse cx="73" cy="25" rx="9" ry="24" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.5" transform="rotate(8 73 25)"/>' +
      '<ellipse cx="73" cy="26" rx="4.5" ry="15" fill="#F9C6CE" transform="rotate(8 73 26)"/>' +
      '<circle cx="60" cy="54" r="21" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="2.5"/>' +
      '<ellipse cx="49" cy="96" rx="6.5" ry="4.2" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="1.8"/>' +
      '<ellipse cx="71" cy="96" rx="6.5" ry="4.2" fill="#FFFFFF" stroke="#D9C7CB" stroke-width="1.8"/>' +
      '<path d="M57.5 57.5 Q60 56 62.5 57.5 Q61.5 60.2 60 60.2 Q58.5 60.2 57.5 57.5 Z" fill="#F08B8B"/>' +
      '<path d="M60 60.2 V62.4 M60 62.4 Q57 64.6 55 62.4 M60 62.4 Q63 64.6 65 62.4" fill="none" stroke="#B58A8E" stroke-width="1.4" stroke-linecap="round"/>' +
      '<g class="studio-eye"><circle cx="50.5" cy="50.5" r="3.4" fill="#17252B"/><circle cx="51.5" cy="49.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="69.5" cy="50.5" r="3.4" fill="#17252B"/><circle cx="70.5" cy="49.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="62" rx="5.2" ry="3" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="78" cy="62" rx="5.2" ry="3" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 몽실 크림 양털 포근 양 — 매애
    sheep: svgWrap(
      '<rect x="46" y="98" width="7" height="13" rx="3.5" fill="#E8D0AE"/>' +
      '<rect x="67" y="98" width="7" height="13" rx="3.5" fill="#E8D0AE"/>' +
      '<ellipse cx="49.5" cy="111" rx="6" ry="3.8" fill="#B99B74"/>' +
      '<ellipse cx="70.5" cy="111" rx="6" ry="3.8" fill="#B99B74"/>' +
      '<circle cx="32" cy="74" r="11" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.5"/>' +
      '<circle cx="88" cy="74" r="11" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.5"/>' +
      '<circle cx="42" cy="62" r="11" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.5"/>' +
      '<circle cx="78" cy="62" r="11" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.5"/>' +
      '<circle cx="60" cy="58" r="12" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="84" rx="29" ry="22" fill="#FFF8E8"/>' +
      '<ellipse cx="60" cy="88" rx="20" ry="15" fill="#FFFDF4"/>' +
      '<path d="M46 86 q4 -5 8 0 M64 88 q4 -5 8 0" fill="none" stroke="#E4D6B8" stroke-width="2" stroke-linecap="round"/>' +
      '<ellipse cx="38" cy="61" rx="8" ry="4.5" fill="#EBD3B2" stroke="#C9AE88" stroke-width="2" transform="rotate(-22 38 61)"/>' +
      '<ellipse cx="82" cy="61" rx="8" ry="4.5" fill="#EBD3B2" stroke="#C9AE88" stroke-width="2" transform="rotate(22 82 61)"/>' +
      '<ellipse cx="60" cy="66" rx="15" ry="16" fill="#F3DFC4" stroke="#C9AE88" stroke-width="2.4"/>' +
      '<circle cx="49" cy="51" r="9" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.4"/>' +
      '<circle cx="60" cy="47" r="10" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.4"/>' +
      '<circle cx="71" cy="51" r="9" fill="#FFF8E8" stroke="#D8C9A8" stroke-width="2.4"/>' +
      '<ellipse cx="60" cy="52" rx="9" ry="5" fill="#FFF8E8"/>' +
      '<ellipse cx="60" cy="73" rx="3.2" ry="2.2" fill="#B58A8E"/>' +
      '<path d="M60 75.2 Q57.5 78 55 76 M60 75.2 Q62.5 78 65 76" fill="none" stroke="#9C7A6A" stroke-width="1.4" stroke-linecap="round"/>' +
      '<g class="studio-eye"><circle cx="52" cy="66" r="3.3" fill="#17252B"/><circle cx="52.9" cy="64.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="68" cy="66" r="3.3" fill="#17252B"/><circle cx="68.9" cy="64.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<ellipse cx="45" cy="74" rx="4.8" ry="2.8" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="75" cy="74" rx="4.8" ry="2.8" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 따뜻한 베이지·접힌 귀 강아지 — 멍멍
    dog: svgWrap(
      '<path d="M86 86 Q102 82 98 64" fill="none" stroke="#D2B48F" stroke-width="10" stroke-linecap="round"/>' +
      '<path d="M86 86 Q102 82 98 64" fill="none" stroke="#F3DCC1" stroke-width="5.5" stroke-linecap="round"/>' +
      '<ellipse cx="45" cy="109" rx="11" ry="5.5" fill="#F3DCC1" stroke="#D2B48F" stroke-width="2.4"/>' +
      '<ellipse cx="75" cy="109" rx="11" ry="5.5" fill="#F3DCC1" stroke="#D2B48F" stroke-width="2.4"/>' +
      '<ellipse cx="60" cy="84" rx="28" ry="22" fill="#F3DCC1" stroke="#D2B48F" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="88" rx="15" ry="13" fill="#FBF0E0"/>' +
      '<ellipse cx="36" cy="50" rx="9" ry="17" fill="#D9AC7C" stroke="#C0905F" stroke-width="2.2" transform="rotate(18 36 50)"/>' +
      '<ellipse cx="84" cy="50" rx="9" ry="17" fill="#D9AC7C" stroke="#C0905F" stroke-width="2.2" transform="rotate(-18 84 50)"/>' +
      '<circle cx="60" cy="52" r="22" fill="#F3DCC1" stroke="#D2B48F" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="61" rx="13" ry="10" fill="#FBF0E0"/>' +
      '<ellipse cx="50" cy="38" rx="3" ry="2.2" fill="#E4C3A0"/>' +
      '<ellipse cx="70" cy="38" rx="3" ry="2.2" fill="#E4C3A0"/>' +
      '<ellipse cx="60" cy="56.5" rx="4.8" ry="3.4" fill="#4A3A30"/>' +
      '<path d="M60 60 Q56 66 51.5 63.5 M60 60 Q64 66 68.5 63.5" fill="none" stroke="#8A6A52" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M58 64.2 Q60 68.5 62 64.2 Z" fill="#F08B8B"/>' +
      '<g class="studio-eye"><circle cx="50" cy="48" r="3.5" fill="#17252B"/><circle cx="51" cy="46.8" r="1.2" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="70" cy="48" r="3.5" fill="#17252B"/><circle cx="71" cy="46.8" r="1.2" fill="#FFFFFF"/></g>' +
      '<ellipse cx="41.5" cy="58" rx="5" ry="2.9" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="78.5" cy="58" rx="5" ry="2.9" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 치즈 연주황·뾰족 귀 고양이 — 야옹
    cat: svgWrap(
      '<path d="M86 88 Q104 84 100 64" fill="none" stroke="#D9A25E" stroke-width="10" stroke-linecap="round"/>' +
      '<path d="M86 88 Q104 84 100 64" fill="none" stroke="#F6C98A" stroke-width="5.5" stroke-linecap="round"/>' +
      '<ellipse cx="46" cy="109" rx="10.5" ry="5.5" fill="#F6C98A" stroke="#D9A25E" stroke-width="2.4"/>' +
      '<ellipse cx="74" cy="109" rx="10.5" ry="5.5" fill="#F6C98A" stroke="#D9A25E" stroke-width="2.4"/>' +
      '<ellipse cx="60" cy="84" rx="27" ry="21" fill="#F6C98A" stroke="#D9A25E" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="88" rx="14" ry="12" fill="#FFF3E0"/>' +
      '<path d="M39 40 L42 14 L60 28 Z" fill="#F6C98A" stroke="#D9A25E" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M43 34 L45 21 L54 28 Z" fill="#F8C1B4"/>' +
      '<path d="M81 40 L78 14 L60 28 Z" fill="#F6C98A" stroke="#D9A25E" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M77 34 L75 21 L66 28 Z" fill="#F8C1B4"/>' +
      '<circle cx="60" cy="51" r="22" fill="#F6C98A" stroke="#D9A25E" stroke-width="2.5"/>' +
      '<path d="M55 32 L55 38 M60 30 L60 37 M65 32 L65 38" fill="none" stroke="#D98F45" stroke-width="2.6" stroke-linecap="round"/>' +
      '<ellipse cx="60" cy="60" rx="11" ry="8" fill="#FFF3E0"/>' +
      '<path d="M57 56 L63 56 L60 60 Z" fill="#E58C8C"/>' +
      '<path d="M60 60 Q56 64.5 52 62.5 M60 60 Q64 64.5 68 62.5" fill="none" stroke="#9C7554" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M40 58 L27 55 M40 63 L28 64 M80 58 L93 55 M80 63 L92 64" fill="none" stroke="#C98D50" stroke-width="1.5" stroke-linecap="round"/>' +
      '<g class="studio-eye"><circle cx="50.5" cy="49" r="3.5" fill="#17252B"/><circle cx="51.5" cy="47.8" r="1.2" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="69.5" cy="49" r="3.5" fill="#17252B"/><circle cx="70.5" cy="47.8" r="1.2" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="60" rx="4.8" ry="2.7" fill="#F7B6A0" opacity="0.7"/>' +
      '<ellipse cx="78" cy="60" rx="4.8" ry="2.7" fill="#F7B6A0" opacity="0.7"/>'
    ),
    // 동글 노랑·작은 부리 병아리 — 삐약
    chick: svgWrap(
      '<rect x="48" y="98" width="5.5" height="11" rx="2.7" fill="#F2A24B"/>' +
      '<rect x="66.5" y="98" width="5.5" height="11" rx="2.7" fill="#F2A24B"/>' +
      '<path d="M44 112 Q44 108.5 48 108.5 L56 108.5 Q60 108.5 60 112 Q60 114.5 56 114.5 L48 114.5 Q44 114.5 44 112 Z" fill="#F2A24B"/>' +
      '<path d="M60 112 Q60 108.5 64 108.5 L72 108.5 Q76 108.5 76 112 Q76 114.5 72 114.5 L64 114.5 Q60 114.5 60 112 Z" fill="#F2A24B"/>' +
      '<path d="M32 82 Q20 78 26 90 Q31 96 40 92 Z" fill="#FFE47E" stroke="#E2BE4E" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<ellipse cx="60" cy="82" rx="29" ry="25" fill="#FFE47E" stroke="#E2BE4E" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="86" rx="16" ry="14" fill="#FFF3BC"/>' +
      '<path d="M35 78 Q25 86 34 95 Q42 100 52 92 Q44 88 43 80 Z" fill="#FFD95C" stroke="#E2BE4E" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M85 78 Q95 86 86 95 Q78 100 68 92 Q76 88 77 80 Z" fill="#FFD95C" stroke="#E2BE4E" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="60" cy="50" r="24" fill="#FFF0A8" stroke="#E2BE4E" stroke-width="2.5"/>' +
      '<path d="M58 27 Q58 19 62 25 Q64 17 67 26" fill="none" stroke="#E2BE4E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M55 53 Q60 50 65 53 Q63 57 60 58 Q57 57 55 53 Z" fill="#F2A24B" stroke="#D9822B" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M57 58 L60 62 L63 58 Z" fill="#E8903A" stroke="#D9822B" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<g class="studio-eye"><circle cx="51" cy="46" r="3.4" fill="#17252B"/><circle cx="52" cy="44.8" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="69" cy="46" r="3.4" fill="#17252B"/><circle cx="70" cy="44.8" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="41" cy="57" rx="5" ry="2.9" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="79" cy="57" rx="5" ry="2.9" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 부드러운 브라운 아기 곰 — 웅~
    bear: svgWrap(
      '<ellipse cx="45" cy="109" rx="11" ry="5.5" fill="#D9B28C" stroke="#B88C62" stroke-width="2.4"/>' +
      '<ellipse cx="75" cy="109" rx="11" ry="5.5" fill="#D9B28C" stroke="#B88C62" stroke-width="2.4"/>' +
      '<ellipse cx="45" cy="109" rx="5" ry="2.6" fill="#F5E3CB"/>' +
      '<ellipse cx="75" cy="109" rx="5" ry="2.6" fill="#F5E3CB"/>' +
      '<ellipse cx="60" cy="84" rx="28" ry="22" fill="#D9B28C" stroke="#B88C62" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="88" rx="15" ry="13" fill="#F0D7BA"/>' +
      '<ellipse cx="34" cy="84" rx="7" ry="10" fill="#D9B28C" stroke="#B88C62" stroke-width="2.2" transform="rotate(18 34 84)"/>' +
      '<ellipse cx="86" cy="84" rx="7" ry="10" fill="#D9B28C" stroke="#B88C62" stroke-width="2.2" transform="rotate(-18 86 84)"/>' +
      '<circle cx="40" cy="30" r="10" fill="#D9B28C" stroke="#B88C62" stroke-width="2.4"/>' +
      '<circle cx="40" cy="30" r="5" fill="#EBC9A8"/>' +
      '<circle cx="80" cy="30" r="10" fill="#D9B28C" stroke="#B88C62" stroke-width="2.4"/>' +
      '<circle cx="80" cy="30" r="5" fill="#EBC9A8"/>' +
      '<circle cx="60" cy="52" r="22" fill="#D9B28C" stroke="#B88C62" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="61" rx="12" ry="9.5" fill="#F5E3CB"/>' +
      '<ellipse cx="60" cy="56.5" rx="4.6" ry="3.2" fill="#3E2C22"/>' +
      '<path d="M60 60 Q56.5 66 52 63.5 M60 60 Q63.5 66 68 63.5" fill="none" stroke="#8A6A52" stroke-width="1.7" stroke-linecap="round"/>' +
      '<g class="studio-eye"><circle cx="50.5" cy="47.5" r="3.4" fill="#17252B"/><circle cx="51.5" cy="46.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="69.5" cy="47.5" r="3.4" fill="#17252B"/><circle cx="70.5" cy="46.3" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="41.5" cy="57" rx="5" ry="2.8" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="78.5" cy="57" rx="5" ry="2.8" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 도토리를 안은 다람쥐 — 찍찍
    squirrel: svgWrap(
      '<path d="M82 92 C112 92 114 48 88 32 C98 50 92 66 76 72 Z" fill="#C9803F" stroke="#A9662F" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M90 82 C102 72 102 54 91 42" fill="none" stroke="#E7A86C" stroke-width="3" stroke-linecap="round" opacity="0.85"/>' +
      '<ellipse cx="47" cy="109" rx="10" ry="5.2" fill="#E0A46C" stroke="#B87A45" stroke-width="2.3"/>' +
      '<ellipse cx="72" cy="109" rx="10" ry="5.2" fill="#E0A46C" stroke="#B87A45" stroke-width="2.3"/>' +
      '<ellipse cx="58" cy="84" rx="25" ry="22" fill="#E0A46C" stroke="#B87A45" stroke-width="2.5"/>' +
      '<ellipse cx="56" cy="88" rx="14" ry="13" fill="#F5D9B8"/>' +
      '<ellipse cx="36" cy="96" rx="7" ry="6" fill="#E0A46C" stroke="#B87A45" stroke-width="2"/>' +
      '<ellipse cx="36" cy="92" rx="6.2" ry="7" fill="#C98A4B" stroke="#9E6A36" stroke-width="1.8"/>' +
      '<path d="M29.8 89 Q36 83.5 42.2 89 Z" fill="#8C5A2E"/>' +
      '<path d="M36 85 l0 -4" fill="none" stroke="#6E4522" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M42 36 Q38 22 50 26 Q52 30 52 34 Z" fill="#E0A46C" stroke="#B87A45" stroke-width="2.3" stroke-linejoin="round"/>' +
      '<path d="M45 33 Q43 27.5 49 29.5 Z" fill="#F3C7A4"/>' +
      '<path d="M74 36 Q78 22 66 26 Q64 30 64 34 Z" fill="#E0A46C" stroke="#B87A45" stroke-width="2.3" stroke-linejoin="round"/>' +
      '<path d="M71 33 Q73 27.5 67 29.5 Z" fill="#F3C7A4"/>' +
      '<circle cx="58" cy="52" r="20" fill="#E0A46C" stroke="#B87A45" stroke-width="2.5"/>' +
      '<ellipse cx="58" cy="60" rx="10" ry="8" fill="#F5D9B8"/>' +
      '<ellipse cx="58" cy="56" rx="3.8" ry="2.8" fill="#4A3324"/>' +
      '<path d="M58 59 Q55 64 51.5 62 M58 59 Q61 64 64.5 62" fill="none" stroke="#8A6A52" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M56.2 61.8 h3.6 v2.8 q-1.8 1.2 -3.6 0 Z" fill="#FFFFFF" stroke="#B88C62" stroke-width="0.9"/>' +
      '<g class="studio-eye"><circle cx="50" cy="49" r="3.3" fill="#17252B"/><circle cx="50.9" cy="47.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="66" cy="49" r="3.3" fill="#17252B"/><circle cx="66.9" cy="47.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="58" rx="4.6" ry="2.7" fill="#F7B6A0" opacity="0.8"/>' +
      '<ellipse cx="74" cy="58" rx="4.6" ry="2.7" fill="#F7B6A0" opacity="0.8"/>'
    ),
    // 연주황·흰 볼 여우 — 콩콩
    fox: svgWrap(
      '<path d="M80 92 C112 92 116 54 96 38 C102 58 92 72 74 74 Z" fill="#F2A65A" stroke="#D4823C" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M96 38 C106 44 110 56 108 68 C102 58 98 50 92 46 Z" fill="#FFF5E8"/>' +
      '<ellipse cx="46" cy="109" rx="10" ry="5.2" fill="#5C4636"/>' +
      '<ellipse cx="74" cy="109" rx="10" ry="5.2" fill="#5C4636"/>' +
      '<ellipse cx="59" cy="84" rx="26" ry="22" fill="#F2A65A" stroke="#D4823C" stroke-width="2.5"/>' +
      '<ellipse cx="58" cy="88" rx="14" ry="13" fill="#FFF5E8"/>' +
      '<path d="M39 42 L39 12 L60 28 Z" fill="#F2A65A" stroke="#D4823C" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M43.5 35 L43.5 20 L54 28 Z" fill="#FBD9B8"/>' +
      '<path d="M81 42 L81 12 L60 28 Z" fill="#F2A65A" stroke="#D4823C" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M76.5 35 L76.5 20 L66 28 Z" fill="#FBD9B8"/>' +
      '<circle cx="60" cy="52" r="21" fill="#F2A65A" stroke="#D4823C" stroke-width="2.5"/>' +
      '<path d="M60 62 Q48 69 41 58 Q49 54 60 60 Z" fill="#FFF5E8"/>' +
      '<path d="M60 62 Q72 69 79 58 Q71 54 60 60 Z" fill="#FFF5E8"/>' +
      '<ellipse cx="60" cy="60" rx="10" ry="8" fill="#FFF5E8"/>' +
      '<ellipse cx="60" cy="57" rx="4" ry="2.9" fill="#3E2C22"/>' +
      '<path d="M60 60 Q56.5 64.5 52.5 62.5 M60 60 Q63.5 64.5 67.5 62.5" fill="none" stroke="#8A6A52" stroke-width="1.6" stroke-linecap="round"/>' +
      '<g class="studio-eye"><circle cx="51" cy="49" r="3.4" fill="#17252B"/><circle cx="52" cy="47.8" r="1.15" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="69" cy="49" r="3.4" fill="#17252B"/><circle cx="70" cy="47.8" r="1.15" fill="#FFFFFF"/></g>' +
      '<ellipse cx="44" cy="60" rx="4.2" ry="2.5" fill="#F7B6A0" opacity="0.6"/>' +
      '<ellipse cx="76" cy="60" rx="4.2" ry="2.5" fill="#F7B6A0" opacity="0.6"/>'
    ),
    // 파스텔 연두 개구리 — 개굴
    frog: svgWrap(
      '<ellipse cx="43" cy="110" rx="11" ry="4.8" fill="#8FC977" stroke="#6FA85C" stroke-width="1.8"/>' +
      '<ellipse cx="77" cy="110" rx="11" ry="4.8" fill="#8FC977" stroke="#6FA85C" stroke-width="1.8"/>' +
      '<path d="M37 110 v3 M43 110 v3 M49 110 v3 M71 110 v3 M77 110 v3 M83 110 v3" stroke="#5E9450" stroke-width="1.3" stroke-linecap="round"/>' +
      '<ellipse cx="60" cy="83" rx="31" ry="26" fill="#A9DB8E" stroke="#7FBA6A" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="90" rx="17" ry="13" fill="#E3F5D3"/>' +
      '<circle cx="46" cy="35" r="12" fill="#A9DB8E" stroke="#7FBA6A" stroke-width="2.5"/>' +
      '<circle cx="74" cy="35" r="12" fill="#A9DB8E" stroke="#7FBA6A" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="59" rx="27" ry="20" fill="#A9DB8E" stroke="#7FBA6A" stroke-width="2.5"/>' +
      '<ellipse cx="60" cy="66" rx="19" ry="13" fill="#A9DB8E"/>' +
      '<circle cx="46" cy="35" r="7.6" fill="#FFFFFF"/>' +
      '<circle cx="74" cy="35" r="7.6" fill="#FFFFFF"/>' +
      '<g class="studio-eye"><circle cx="46" cy="36" r="3.3" fill="#17252B"/><circle cx="47" cy="34.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="74" cy="36" r="3.3" fill="#17252B"/><circle cx="75" cy="34.8" r="1.1" fill="#FFFFFF"/></g>' +
      '<circle cx="56.5" cy="56.5" r="1.2" fill="#5E9450"/>' +
      '<circle cx="63.5" cy="56.5" r="1.2" fill="#5E9450"/>' +
      '<path d="M43 61 Q60 75 77 61" fill="none" stroke="#5E9450" stroke-width="2.6" stroke-linecap="round"/>' +
      '<ellipse cx="39" cy="66" rx="5" ry="3" fill="#F7B6A0" opacity="0.75"/>' +
      '<ellipse cx="81" cy="66" rx="5" ry="3" fill="#F7B6A0" opacity="0.75"/>'
    ),
    quill: svgWrap(
      '<path d="M30 98 C36 66 58 40 94 24 C96 52 84 80 48 100 Z" fill="#F4FAF8" stroke="#1B4D5C" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M30 100 C50 76 72 52 94 26" fill="none" stroke="#1B4D5C" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M58 66 L72 62 M50 78 L40 74 M66 52 L78 50" fill="none" stroke="#9FBFC2" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M30 98 L22 110 L36 102 Z" fill="#D86F45" stroke="#B8552F" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<g class="studio-eye"><circle cx="60" cy="58" r="2.8" fill="#17252B"/><circle cx="60.8" cy="57" r="0.95" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="72" cy="52" r="2.8" fill="#17252B"/><circle cx="72.8" cy="51" r="0.95" fill="#FFFFFF"/></g>' +
      '<ellipse cx="52" cy="62" rx="3.6" ry="2.2" fill="#F7B6A0" opacity="0.7"/>' +
      '<ellipse cx="76" cy="58" rx="3.6" ry="2.2" fill="#F7B6A0" opacity="0.7"/>' +
      '<path d="M18 60 Q12 68 18 76" fill="none" stroke="#467D6C" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M10 55 Q3 68 10 81" fill="none" stroke="#467D6C" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>' +
      '<path d="M84 72 L85.6 76 L89.6 77.6 L85.6 79.2 L84 83.2 L82.4 79.2 L78.4 77.6 L82.4 76 Z" fill="#F2D27A"/>' +
      '<path d="M22 40 L23.2 43 L26.2 44.2 L23.2 45.4 L22 48.4 L20.8 45.4 L17.8 44.2 L20.8 43 Z" fill="#C9BBEA"/>'
    ),
    lantern: svgWrap(
      '<path d="M44 40 Q60 18 76 40" fill="none" stroke="#1B4D5C" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M42 46 L78 46 L72 36 L48 36 Z" fill="#1B4D5C" stroke="#143D4A" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<rect x="40" y="46" width="40" height="38" rx="10" fill="#FBF3D6" stroke="#1B4D5C" stroke-width="2.5"/>' +
      '<circle cx="60" cy="65" r="13" fill="#F8DA8A" opacity="0.85"/>' +
      '<ellipse cx="51" cy="64" rx="4.5" ry="6" fill="#FFFFFF" opacity="0.75" transform="rotate(-24 51 64)"/>' +
      '<ellipse cx="69" cy="64" rx="4.5" ry="6" fill="#FFFFFF" opacity="0.75" transform="rotate(24 69 64)"/>' +
      '<ellipse cx="60" cy="66" rx="6" ry="7" fill="#E8A94C" stroke="#C4872F" stroke-width="1.4"/>' +
      '<g class="studio-eye"><circle cx="57" cy="66" r="1.7" fill="#17252B"/><circle cx="63" cy="66" r="1.7" fill="#17252B"/></g>' +
      '<path d="M56 70.5 Q60 73.5 64 70.5" fill="none" stroke="#8A5A22" stroke-width="1.4" stroke-linecap="round"/>' +
      '<rect x="38" y="83" width="44" height="9" rx="4.5" fill="#1B4D5C"/>' +
      '<path d="M24 52 L25.4 55.4 L28.8 56.8 L25.4 58.2 L24 61.6 L22.6 58.2 L19.2 56.8 L22.6 55.4 Z" fill="#F2D27A"/>' +
      '<path d="M96 66 L97.2 69 L100.2 70.2 L97.2 71.4 L96 74.4 L94.8 71.4 L91.8 70.2 L94.8 69 Z" fill="#F2D27A"/>' +
      '<circle cx="92" cy="36" r="2.4" fill="#C9BBEA"/>' +
      '<circle cx="26" cy="82" r="2" fill="#C9BBEA"/>'
    ),
    teacup: svgWrap(
      '<ellipse cx="60" cy="94" rx="36" ry="9" fill="#E7F0F2" stroke="#C4D6D3" stroke-width="2"/>' +
      '<path d="M30 56 Q30 88 60 90 Q90 88 90 56 Z" fill="#FFFFFF" stroke="#1B4D5C" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M90 62 Q104 64 100 76 Q96 84 87 82" fill="none" stroke="#1B4D5C" stroke-width="4" stroke-linecap="round"/>' +
      '<ellipse cx="60" cy="57" rx="29" ry="5.5" fill="#E8B56A" stroke="#C98F3F" stroke-width="1.6"/>' +
      '<g class="studio-eye"><circle cx="50" cy="70" r="3" fill="#17252B"/><circle cx="51" cy="68.8" r="1" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="70" cy="70" r="3" fill="#17252B"/><circle cx="71" cy="68.8" r="1" fill="#FFFFFF"/></g>' +
      '<path d="M55 77 Q60 81 65 77" fill="none" stroke="#1B4D5C" stroke-width="2" stroke-linecap="round"/>' +
      '<ellipse cx="42" cy="75" rx="4.5" ry="2.6" fill="#F7B6A0" opacity="0.7"/>' +
      '<ellipse cx="78" cy="75" rx="4.5" ry="2.6" fill="#F7B6A0" opacity="0.7"/>' +
      '<path d="M50 46 Q46 38 52 32 Q56 27 52 20" fill="none" stroke="#C4D6D3" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M70 46 Q66 38 72 32 Q76 27 72 20" fill="none" stroke="#C4D6D3" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M86 28 L87.4 31.6 L91 33 L87.4 34.4 L86 38 L84.6 34.4 L81 33 L84.6 31.6 Z" fill="#F2D27A"/>' +
      '<path d="M30 30 L31.2 33 L34.2 34.2 L31.2 35.4 L30 38.4 L28.8 35.4 L25.8 34.2 L28.8 33 Z" fill="#C9BBEA"/>'
    ),
    plane: svgWrap(
      '<path d="M16 62 L104 30 L64 96 L54 70 Z" fill="#FFFFFF" stroke="#1B4D5C" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M54 70 L104 30 L62 78 Z" fill="#E7F0F2" stroke="#1B4D5C" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M62 78 L64 96 L54 70" fill="none" stroke="#1B4D5C" stroke-width="2" stroke-linejoin="round"/>' +
      '<g class="studio-eye"><circle cx="48" cy="58" r="2.8" fill="#17252B"/><circle cx="48.8" cy="57" r="0.95" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="60" cy="54" r="2.8" fill="#17252B"/><circle cx="60.8" cy="53" r="0.95" fill="#FFFFFF"/></g>' +
      '<ellipse cx="42" cy="63" rx="3.4" ry="2" fill="#F7B6A0" opacity="0.7"/>' +
      '<path d="M8 76 Q20 80 26 72" fill="none" stroke="#467D6C" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M6 86 Q18 90 24 82" fill="none" stroke="#467D6C" stroke-width="2.4" stroke-linecap="round" opacity="0.65"/>' +
      '<path d="M88 20 L89.4 23.6 L93 25 L89.4 26.4 L88 30 L86.6 26.4 L83 25 L86.6 23.6 Z" fill="#F2D27A"/>' +
      '<path d="M30 44 L31.2 47 L34.2 48.2 L31.2 49.4 L30 52.4 L28.8 49.4 L25.8 48.2 L28.8 47 Z" fill="#C9BBEA"/>'
    ),
    hourglass: svgWrap(
      '<path d="M60 4 A8.5 8.5 0 1 0 69 18 A6.8 6.8 0 1 1 60 4 Z" fill="#F2D27A"/>' +
      '<rect x="36" y="24" width="48" height="8" rx="4" fill="#1B4D5C"/>' +
      '<rect x="36" y="90" width="48" height="8" rx="4" fill="#1B4D5C"/>' +
      '<path d="M42 32 Q42 54 60 60 Q78 54 78 32 Z" fill="#F3EEFA" stroke="#1B4D5C" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M42 90 Q42 68 60 60 Q78 68 78 90 Z" fill="#F3EEFA" stroke="#1B4D5C" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M48 34 Q52 46 60 52 Q68 46 72 34 Z" fill="#F2D27A" opacity="0.95"/>' +
      '<path d="M60 60 L60 78" stroke="#F2D27A" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M46 90 Q50 76 60 74 Q70 76 74 90 Z" fill="#F2D27A"/>' +
      '<g class="studio-eye"><circle cx="54" cy="82" r="2.2" fill="#17252B"/><circle cx="54.7" cy="81.2" r="0.8" fill="#FFFFFF"/></g>' +
      '<g class="studio-eye"><circle cx="66" cy="82" r="2.2" fill="#17252B"/><circle cx="66.7" cy="81.2" r="0.8" fill="#FFFFFF"/></g>' +
      '<path d="M24 46 L25.4 49.6 L29 51 L25.4 52.4 L24 56 L22.6 52.4 L19 51 L22.6 49.6 Z" fill="#F2D27A"/>' +
      '<path d="M96 60 L97.2 63 L100.2 64.2 L97.2 65.4 L96 68.4 L94.8 65.4 L91.8 64.2 L94.8 63 Z" fill="#C9BBEA"/>' +
      '<path d="M94 34 L95 36.4 L97.4 37.4 L95 38.4 L94 40.8 L93 38.4 L90.6 37.4 L93 36.4 Z" fill="#C9BBEA"/>'
    )
  };

  function friendSvg(species) { return FRIEND_SVG[species] || FRIEND_SVG.goose; }

  /* ---------------------------------------------------------------
     3. 상태 저장 (localStorage) · 녹음 저장 (IndexedDB)
     --------------------------------------------------------------- */
  var state = { friends: [], muted: false, seeded: false };
  var selectedId = null;
  var voiceBlobs = {};
  var buffers = {};
  var friendVoice = {};
  var playTokens = {};
  var lastPlay = null;
  var motion = {}; // 친구별 배회 상태(저장 안 함)
  var wander = { raf: 0, last: 0, reduce: false };

  // v6: 자동으로 깔려 있던 시드(기본) 친구 표시. 예전 저장본에 남아 있으면 거위/직접 부른 친구는 두고 시드만 조용히 치워요.
  function isSeedFriend(a) {
    return !!a && (a.seed === true || a.source === 'seed' || a.auto === true || a.preset === true);
  }

  function loadState() {
    var parsed = null;
    try { parsed = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') return;
    state.muted = !!parsed.muted;
    var needsSave = num(parsed.v, 0) < STATE_VER || parsed.seeded === true;
    if (Array.isArray(parsed.friends)) {
      state.friends = parsed.friends.filter(function (a) {
        if (!a || typeof a.id !== 'string' || !SPECIES[a.species]) return false;
        if (isSeedFriend(a)) { needsSave = true; return false; }
        return true;
      }).map(function (a) {
        return {
          id: a.id,
          species: a.species,
          name: String(a.name || SPECIES[a.species].defaultName).slice(0, 16),
          x: clamp(num(a.x, 0.20), ROAM.x0, ROAM.x1),
          y: clamp(num(a.y, 0.42), ROAM.y0, ROAM.y1),
          hasVoice: !!a.hasVoice,
          analysis: (a.analysis && typeof a.analysis === 'object' && typeof a.analysis.score === 'number') ? a.analysis : null,
          analysisAt: num(a.analysisAt, 0),
          createdAt: num(a.createdAt, Date.now()),
          source: 'user'
        };
      });
    }
    // 완전 초기 상태(저장본 없음)에도 시드 친구는 절대 넣지 않아요 — 친구 0마리!
    state.seeded = false;
    if (needsSave) saveState();
  }
  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: STATE_VER, seeded: false, muted: state.muted, friends: state.friends }));
    } catch (e) {}
  }

  var idb = (function () {
    var dbPromise = null;
    function open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
        var req;
        try { req = indexedDB.open('ieumseon-studio', 1); } catch (e) { reject(e); return; }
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
     4. Web Audio 엔진 (녹음 재생 · 합성 소리 · 구역 효과 · 랭킹 톤)
        · 왼쪽 = 원본 소리 그대로
        · 가운데 = 경쾌하게(1.2배)
        · 오른쪽 = 잔향 에코(딜레이 + 피드백)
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
    friendVoice = {};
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

  function playBuffer(buf, zone, friendId) {
    var ctx = audio.ctx;
    if (!ctx || !buf) return null;
    var rate = zone === 'brisk' ? 1.2 : 1.0;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    var out = makeOutput(zone, audio.master);
    src.connect(out.input);
    var voice = {
      friendId: friendId || null,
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
      if (voice.friendId && friendVoice[voice.friendId] === voice) friendVoice[voice.friendId] = null;
      out.disconnect();
    };
    try { src.start(); } catch (e) { stopVoice(voice); return null; }
    return voice;
  }

  // v7: 동물마다 고유한 기본 합성 울음소리 — SPECIES[speciesKey].call 스펙으로 파형·음 높이·울음 횟수를 달리해요
  function synthAnimal(speciesKey, zone, destination, toneOverride) {
    var ctx = audio.ctx;
    if (!ctx) return null;
    var spec = toneOverride || (SPECIES[speciesKey] || SPECIES.goose).call;
    var rate = zone === 'brisk' ? 1.2 : 1.0;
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
      friendId: null,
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
      if (voice.friendId && friendVoice[voice.friendId] === voice) friendVoice[voice.friendId] = null;
      out.disconnect();
    }, Math.max(80, tail));
    return voice;
  }

  /* ---------------------------------------------------------------
     4-b. 실제 Web Audio 음향 분석 (AI 통화 목소리 분석 리포트)
          · analyzeAudioBlob(blob): 녹음 Blob을 decodeAudioData로 디코딩해 실측 분석
          · analyzeSynth(species): 기본 합성 소리도 OfflineAudioContext로 렌더해 실측
          · 항목: 평균 F0(자기상관) · RMS dB · SNR 추정 · 활성 프레임(말소리 밀도)
                 · Spectral Centroid/ZCR 음색 밝기 · AI 통화 적합도(0~100) · 추천 스타일/구역
     --------------------------------------------------------------- */
  var ANALYSIS_PITCH = { minHz: 70, maxHz: 600 };
  var CALL_STYLES = {
    calm: { key: 'calm', name: '긴급·안심 상담형', desc: '낮고 차분한 목소리로 불안한 고객을 먼저 안심시키는 상담 스타일이에요. 누전·누수 같은 긴급 문의에 잘 맞아요.', zone: 'plain', industry: '누전·전기' },
    kind: { key: 'kind', name: '예약·안내 친절형', desc: '균형 잡힌 목소리로 천천히 안내하고 예약을 정리하는 상담 스타일이에요. 매장·예약 문의에 잘 맞아요.', zone: 'echo', industry: '매장·예약' },
    fast: { key: 'fast', name: '빠른 접수·배정형', desc: '밝고 또렷한 목소리로 증상과 주소를 빠르게 받아 접수하는 상담 스타일이에요. 인테리어·설비 문의에 잘 맞아요.', zone: 'brisk', industry: '인테리어·설비' }
  };

  function percentile(arr, p) {
    if (!arr || !arr.length) return 0;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    var idx = (s.length - 1) * p;
    var lo = Math.floor(idx), hi = Math.ceil(idx);
    if (lo === hi) return s[lo];
    return s[lo] + (s[hi] - s[lo]) * (idx - lo);
  }

  function fft(re, im) {
    var n = re.length;
    var i, j = 0;
    for (i = 0; i < n; i++) {
      if (i < j) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
      var m = n >> 1;
      while (m >= 1 && j >= m) { j -= m; m >>= 1; }
      j += m;
    }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len;
      var wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        var half = len >> 1;
        for (var k = 0; k < half; k++) {
          var ur = re[i + k], ui = im[i + k];
          var xr = re[i + k + half], xi = im[i + k + half];
          var vr = xr * cr - xi * ci;
          var vi = xr * ci + xi * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + half] = ur - vr; im[i + k + half] = ui - vi;
          var ncr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = ncr;
        }
      }
    }
  }

  function spectralCentroid(mono, start, len, sr) {
    if (len < 64) return 0;
    var fftSize = 256;
    while (fftSize < len && fftSize < 4096) fftSize <<= 1;
    var re = new Float32Array(fftSize), im = new Float32Array(fftSize);
    var useLen = Math.min(len, fftSize);
    for (var i = 0; i < fftSize; i++) {
      var v = i < useLen ? mono[start + i] : 0;
      var w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.max(1, useLen - 1));
      re[i] = v * w;
    }
    fft(re, im);
    var half = fftSize >> 1;
    var minBin = Math.max(1, Math.floor(80 * fftSize / sr));
    var maxBin = Math.min(half - 1, Math.floor(5000 * fftSize / sr));
    var num = 0, den = 0;
    for (var k = minBin; k <= maxBin; k++) {
      var mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      var f = k * sr / fftSize;
      num += f * mag; den += mag;
    }
    return den > 1e-9 ? num / den : 0;
  }

  function zeroCrossRate(mono, start, len, sr) {
    if (len < 2) return 0;
    var crossings = 0;
    var prev = mono[start];
    for (var i = 1; i < len; i++) {
      var v = mono[start + i];
      if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) crossings++;
      prev = v;
    }
    return Math.round(crossings / Math.max(0.001, len / sr));
  }

  function estimatePitchFrame(frame, sr) {
    var n = frame.length;
    if (n < 64) return null;
    var i, mean = 0;
    for (i = 0; i < n; i++) mean += frame[i];
    mean /= n;
    var x = new Float32Array(n);
    var energy = 0;
    for (i = 0; i < n; i++) { x[i] = frame[i] - mean; energy += x[i] * x[i]; }
    if (energy <= 1e-8) return null;
    var minLag = Math.max(2, Math.floor(sr / ANALYSIS_PITCH.maxHz));
    var maxLag = Math.min(n - 2, Math.floor(sr / ANALYSIS_PITCH.minHz));
    if (maxLag <= minLag) return null;
    var r = new Float32Array(maxLag + 2);
    var lag, bestR = 0, bestLag = -1;
    for (lag = minLag; lag <= maxLag; lag++) {
      var num = 0, d1 = 0, d2 = 0;
      var limit = n - lag;
      for (i = 0; i < limit; i++) {
        var a = x[i], b = x[i + lag];
        num += a * b; d1 += a * a; d2 += b * b;
      }
      var val = num / (Math.sqrt(d1 * d2) + 1e-9);
      r[lag] = val;
      if (val > bestR) { bestR = val; bestLag = lag; }
    }
    if (bestLag < 0 || bestR < 0.38) return null;
    // 첫 번째로 나타나는 뚜렷한 봉우리 = 기본 주기 (배음 주기로 잘못 잡는 것 방지)
    var chosen = bestLag;
    for (lag = minLag + 1; lag < maxLag; lag++) {
      if (r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] >= bestR * 0.88) { chosen = lag; break; }
    }
    var y0 = r[chosen - 1], y1 = r[chosen], y2 = r[chosen + 1];
    var denom = y0 - 2 * y1 + y2;
    var shift = denom !== 0 ? 0.5 * (y0 - y2) / denom : 0;
    shift = clamp(shift, -0.5, 0.5);
    var lagExact = chosen + shift;
    if (lagExact <= 0) return null;
    return { hz: sr / lagExact, clarity: r[chosen] };
  }

  function analyzeAudioBuffer(buffer, opts) {
    opts = opts || {};
    var source = opts.source || 'recording';
    var sr = buffer.sampleRate;
    var chCount = Math.min(2, buffer.numberOfChannels || 1);
    var ch0 = buffer.getChannelData(0);
    var ch1 = chCount > 1 ? buffer.getChannelData(1) : null;
    var len = buffer.length;
    if (!len) return null;
    var mono = new Float32Array(len);
    var i, j;
    var overallSq = 0;
    var clipCount = 0;
    for (i = 0; i < len; i++) {
      var mv = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      mono[i] = mv;
      overallSq += mv * mv;
      if (mv >= 0.999 || mv <= -0.999) clipCount++;
    }
    var overallRms = Math.sqrt(overallSq / len);
    var rmsDb = Math.round(20 * Math.log10(Math.max(overallRms, 1e-7)) * 10) / 10;
    var durationMs = Math.round(len / sr * 1000);

    // 피치 분석용 다운샘플 (~12kHz, 박스 필터)
    var decFactor = Math.max(1, Math.round(sr / 12000));
    var dsr = sr / decFactor;
    var dlen = Math.floor(len / decFactor);
    var dec = new Float32Array(Math.max(1, dlen));
    for (var d = 0; d < dlen; d++) {
      var ss = 0, base = d * decFactor;
      for (var kk = 0; kk < decFactor; kk++) ss += mono[base + kk];
      dec[d] = ss / decFactor;
    }

    // 40ms 프레임 · 20ms 홉
    var frameLen = Math.max(128, Math.round(sr * 0.04));
    var hopLen = Math.max(64, Math.round(sr * 0.02));
    var dFrameLen = Math.max(48, Math.round(dsr * 0.04));
    var frames = [];
    for (var start = 0; start < len; start += hopLen) {
      var end = Math.min(len, start + frameLen);
      var flen = end - start;
      if (flen < Math.floor(frameLen * 0.5)) break;
      var sq = 0, peak = 0;
      for (j = start; j < end; j++) {
        var vv = mono[j]; sq += vv * vv;
        var av = vv < 0 ? -vv : vv; if (av > peak) peak = av;
      }
      var frms = Math.sqrt(sq / flen);
      frames.push({ start: start, len: flen, rms: frms, db: 20 * Math.log10(Math.max(frms, 1e-7)), peak: peak });
    }
    if (!frames.length) return null;

    var dbs = frames.map(function (f) { return f.db; });
    var noiseDb = percentile(dbs, 0.15);
    var loudestDb = Math.max.apply(null, dbs);
    var activeThresh = Math.max(noiseDb + 9, loudestDb - 32, -60);
    var active = frames.filter(function (f) { return f.db > activeThresh && f.db > -60; });
    var noActive = active.length === 0;
    if (noActive) active = frames.slice();

    var activePower = 0;
    for (i = 0; i < active.length; i++) activePower += Math.pow(10, active[i].db / 10);
    var activeDb = Math.round(10 * Math.log10(Math.max(activePower / active.length, 1e-14)) * 10) / 10;
    var peakVal = 0;
    for (i = 0; i < frames.length; i++) if (frames[i].peak > peakVal) peakVal = frames[i].peak;
    var peakDb = Math.round(20 * Math.log10(Math.max(peakVal, 1e-7)) * 10) / 10;
    var snrRaw = activeDb - noiseDb;
    if (noiseDb <= -85) snrRaw = Math.max(snrRaw, 50);
    var snrDb = Math.round(clamp(snrRaw, 0, 60) * 10) / 10;
    var densityPct = Math.round(active.length / frames.length * 100);

    // 피치 · 스펙트럼 · ZCR (활성 프레임 기준)
    var pitchList = [];
    var centroidSum = 0, zcrSum = 0, weightSum = 0;
    var pitchRatioBase = active.length;
    for (i = 0; i < active.length; i++) {
      var f = active[i];
      var dStart = Math.round(f.start / decFactor);
      var dEnd = Math.min(dlen, dStart + Math.round(f.len / decFactor));
      if (dEnd - dStart >= 48) {
        var dframe = dec.subarray(dStart, dEnd);
        var est = estimatePitchFrame(dframe, dsr);
        if (est && est.hz >= ANALYSIS_PITCH.minHz && est.hz <= ANALYSIS_PITCH.maxHz) {
          pitchList.push({ hz: est.hz, clarity: est.clarity, w: f.rms });
        }
      }
      var cent = spectralCentroid(mono, f.start, f.len, sr);
      var zc = zeroCrossRate(mono, f.start, f.len, sr);
      var wgt = Math.max(1e-9, f.rms * f.rms);
      if (cent > 0) { centroidSum += cent * wgt; }
      zcrSum += zc * wgt;
      weightSum += wgt;
    }
    var centroidHz = weightSum > 0 ? Math.round(centroidSum / weightSum) : 0;
    var zcr = weightSum > 0 ? Math.round(zcrSum / weightSum) : 0;

    var f0Hz = null, stability = 0, pitchRatio = 0;
    if (pitchList.length) {
      pitchRatio = pitchList.length / pitchRatioBase;
      var hzs = pitchList.map(function (p) { return p.hz; }).sort(function (a, b) { return a - b; });
      var median = hzs[Math.floor(hzs.length / 2)];
      var inSum = 0, inSq = 0, inCount = 0;
      for (i = 0; i < hzs.length; i++) {
        if (hzs[i] >= median * 0.72 && hzs[i] <= median * 1.38) { inSum += hzs[i]; inSq += hzs[i] * hzs[i]; inCount++; }
      }
      if (inCount > 0) {
        var meanHz = inSum / inCount;
        var varHz = Math.max(0, inSq / inCount - meanHz * meanHz);
        var stdHz = Math.sqrt(varHz);
        f0Hz = Math.round(meanHz * 10) / 10;
        stability = clamp(1 - stdHz / Math.max(1, meanHz), 0, 1);
      }
    }

    // 분류 라벨
    var f0Label;
    if (f0Hz == null) f0Label = '음높이 감지 어려움';
    else if (f0Hz < 146) f0Label = '차분한 중저음(80~145Hz)';
    else if (f0Hz <= 205) f0Label = '균형 잡힌 중음(146~205Hz)';
    else f0Label = '밝고 또렷한 고음(206Hz+)';

    var tooQuiet = activeDb < -34 || peakDb < -26;
    var clipping = activeDb > -2 || (peakDb > -0.3 && clipCount / Math.max(1, len) > 0.02);
    var volLabel = clipping ? '너무 큼(클리핑 주의)' : (tooQuiet ? '너무 작음' : '적정 음량');
    var snrLabel = snrDb >= 25 ? '깨끗함' : (snrDb >= 15 ? '보통' : '주변 잡음 주의');
    var envLabel;
    if (tooQuiet) envLabel = '너무 작음 · 조용한 곳에서 2.5초 다시 녹음 권장';
    else if (clipping) envLabel = '소리가 큼 · 마이크와 조금 떨어져 다시 녹음 권장';
    else if (snrDb >= 25) envLabel = '조용한 환경 (AI 통화 적합)';
    else if (snrDb >= 15) envLabel = '보통 환경 (AI 통화 가능)';
    else envLabel = '주변 잡음 주의 · 조용한 곳에서 2.5초 다시 녹음 권장';

    var densityLabel = densityPct < 30 ? '말소리가 드물어요' : (densityPct <= 85 ? '말소리 구간이 적당해요' : '쉬지 않고 이어서 말했어요');
    var brightness = clamp((Math.log2(Math.max(300, Math.min(5000, centroidHz || 900))) - Math.log2(500)) / (Math.log2(3000) - Math.log2(500)), 0, 1);
    var timbreLabel = brightness < 0.4 ? '따뜻함 쪽 음색' : (brightness < 0.62 ? '균형 잡힌 음색' : '또렷함 쪽 음색');

    // AI 통화 적합도 (0~100, 항목별 가중 합산)
    var clarityPts = clamp(snrDb / 30, 0, 1) * 30;
    var volPts;
    if (activeDb >= -34 && activeDb <= -6) volPts = 20;
    else if (activeDb < -34) volPts = clamp(20 - (-34 - activeDb) * 1.2, 0, 20);
    else volPts = clamp(20 - (activeDb + 6) * 2.5, 0, 20);
    if (clipping) volPts = Math.min(volPts, 8);
    var pitchPts = clamp(pitchRatio, 0, 1) * 15 + clamp(stability, 0, 1) * 5;
    var densityPts;
    if (densityPct >= 30 && densityPct <= 85) densityPts = 15;
    else if (densityPct < 30) densityPts = clamp(15 - (30 - densityPct) * 0.45, 0, 15);
    else densityPts = clamp(15 - (densityPct - 85) * 0.6, 0, 15);
    var timbrePts = clamp(15 - Math.abs(brightness - 0.5) * 10, 5, 15);
    var rawScore = clarityPts + volPts + pitchPts + densityPts + timbrePts;
    var score = clamp(Math.round(rawScore), 0, 100);

    var breakdown = [
      { label: '선명도(SNR)', pts: Math.round(clarityPts * 10) / 10, max: 30 },
      { label: '음량 적정', pts: Math.round(volPts * 10) / 10, max: 20 },
      { label: '음높이 안정', pts: Math.round(pitchPts * 10) / 10, max: 20 },
      { label: '말소리 밀도', pts: Math.round(densityPts * 10) / 10, max: 15 },
      { label: '음색 균형', pts: Math.round(timbrePts * 10) / 10, max: 15 }
    ];

    // 추천 AI 상담 스타일 · 소리 효과
    var styleKey;
    if (f0Hz != null) {
      if (f0Hz < 146) styleKey = 'calm';
      else if (f0Hz >= 206 || brightness >= 0.62) styleKey = 'fast';
      else styleKey = 'kind';
    } else {
      styleKey = brightness >= 0.55 ? 'fast' : (brightness >= 0.38 ? 'kind' : 'calm');
    }
    var st = CALL_STYLES[styleKey];
    var z = ZONES[st.zone];
    var style = { key: st.key, name: st.name, desc: st.desc, zone: st.zone, zoneName: z.name, zoneHint: z.hint, industry: st.industry };

    var warnings = [];
    if (durationMs < 500) warnings.push('녹음이 0.5초보다 짧아 정확도가 낮아요. 조용한 곳에서 2.5초 다시 녹음 권장');
    if (tooQuiet) warnings.push('음량이 너무 작아요. 조용한 곳에서 2.5초 다시 녹음 권장');
    else if (snrDb < 15) warnings.push('주변 잡음이 섞여 있어요. 조용한 곳에서 2.5초 다시 녹음 권장');
    if (clipping) warnings.push('소리가 너무 커서 일부가 찌그러졌어요. 마이크와 조금 떨어져 다시 녹음해 주세요.');
    if (f0Hz == null) warnings.push('음높이를 감지하기 어려워요. 목소리로 또렷하게 다시 녹음해 주세요.');

    return {
      ok: true,
      source: source,
      species: opts.species || null,
      measuredAt: Date.now(),
      durationMs: durationMs,
      sampleRate: sr,
      frames: frames.length,
      activeFrames: active.length,
      f0: { hz: f0Hz, label: f0Label, stable: Math.round(stability * 100) / 100, ratio: Math.round(pitchRatio * 100) / 100 },
      volume: { rmsDb: rmsDb, activeDb: activeDb, peakDb: peakDb, snrDb: snrDb, label: volLabel, snrLabel: snrLabel, envLabel: envLabel, noiseDb: Math.round(noiseDb * 10) / 10 },
      density: { pct: densityPct, label: densityLabel },
      timbre: { centroidHz: centroidHz, zcr: zcr, brightness: Math.round(brightness * 100) / 100, label: timbreLabel },
      score: score,
      breakdown: breakdown,
      style: style,
      warnings: warnings,
      advisory: warnings.length ? warnings[0] : null
    };
  }

  function decodeAnyBlob(blob) {
    if (!blob) return Promise.resolve(null);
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
    }).catch(function () { return null; });
  }

  function analyzeAudioBlob(blob, opts) {
    return decodeAnyBlob(blob).then(function (buf) {
      if (!buf) return null;
      try { return analyzeAudioBuffer(buf, { source: (opts && opts.source) || 'recording' }); }
      catch (e) { return null; }
    });
  }

  function fallbackSynthBuffer(spec, sr) {
    var total = (spec.dur + spec.gap) * spec.count + 0.14;
    var n = Math.ceil(sr * total);
    var data = new Float32Array(n);
    var t = 0.02, lp = 0;
    var lpCoef = clamp((spec.lp || 1800) / sr * 6.283, 0.02, 1);
    for (var i = 0; i < spec.count; i++) {
      var dur = spec.dur;
      var s0 = Math.floor(t * sr), s1 = Math.min(n, Math.floor((t + dur) * sr));
      var phase = 0;
      for (var s = s0; s < s1; s++) {
        var pr = (s - s0) / Math.max(1, s1 - s0);
        var f = spec.f0 * Math.pow(spec.f1 / spec.f0, pr);
        var vib = spec.vibrato ? Math.sin(2 * Math.PI * spec.vibrato * (s / sr)) * (spec.vibDepth || 0) : 0;
        phase += (f + vib) / sr;
        var saw = (phase % 1) * 2 - 1;
        var tri = Math.abs(((phase + 0.25) % 1) * 4 - 2) - 1;
        var sine = Math.sin(2 * Math.PI * phase);
        var w = spec.wave === 'sine' ? sine : (spec.wave === 'triangle' ? tri : saw);
        lp += lpCoef * (w - lp);
        var env = Math.min(1, pr / 0.12) * Math.pow(Math.max(0, 1 - pr), 0.5);
        data[s] = lp * env * (spec.vol || 0.2);
      }
      t += spec.dur + spec.gap;
    }
    return { sampleRate: sr, length: n, numberOfChannels: 1, duration: n / sr, getChannelData: function () { return data; } };
  }

  function renderSynthBuffer(speciesKey) {
    var spec = (SPECIES[speciesKey] || SPECIES.goose).call;
    var sr = 44100;
    var total = (spec.dur + spec.gap) * spec.count + 0.14;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return Promise.resolve(fallbackSynthBuffer(spec, sr));
    try {
      var ctx = new OAC(1, Math.ceil(sr * total), sr);
      var t = 0.02;
      for (var i = 0; i < spec.count; i++) {
        var dur = spec.dur;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var filter = ctx.createBiquadFilter();
        osc.type = spec.wave;
        osc.frequency.setValueAtTime(Math.max(40, spec.f0), t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, spec.f1), t + dur * 0.92);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(spec.lp || 1800, t);
        filter.Q.value = 0.7;
        var amp = Math.max(0.02, spec.vol || 0.2);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(amp, t + Math.min(0.035, dur * 0.3));
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.98);
        osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.03);
        if (spec.vibrato) {
          var lfo = ctx.createOscillator();
          var lg = ctx.createGain();
          lfo.frequency.value = spec.vibrato;
          lg.gain.value = spec.vibDepth || 12;
          lfo.connect(lg); lg.connect(osc.frequency);
          lfo.start(t); lfo.stop(t + dur + 0.03);
        }
        t += spec.dur + spec.gap;
      }
      var p = ctx.startRendering();
      if (p && typeof p.then === 'function') {
        return p.then(function (buf) { return buf || fallbackSynthBuffer(spec, sr); }).catch(function () { return fallbackSynthBuffer(spec, sr); });
      }
    } catch (e) {}
    return Promise.resolve(fallbackSynthBuffer(spec, sr));
  }

  function analyzeSynth(speciesKey) {
    return renderSynthBuffer(speciesKey).then(function (buf) {
      if (!buf) return null;
      try { return analyzeAudioBuffer(buf, { source: 'synth', species: speciesKey }); }
      catch (e) { return null; }
    });
  }

  function encodeWav(buffer) {
    var numCh = Math.min(2, buffer.numberOfChannels || 1);
    var sr = buffer.sampleRate;
    var len = buffer.length;
    var blockAlign = numCh * 2;
    var dataSize = len * blockAlign;
    var ab = new ArrayBuffer(44 + dataSize);
    var view = new DataView(ab);
    function writeStr(off, s) { for (var i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); }
    writeStr(0, 'RIFF'); view.setUint32(4, 36 + dataSize, true); writeStr(8, 'WAVE'); writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, numCh, true);
    view.setUint32(24, sr, true); view.setUint32(28, sr * blockAlign, true); view.setUint16(32, blockAlign, true); view.setUint16(34, 16, true);
    writeStr(36, 'data'); view.setUint32(40, dataSize, true);
    var chans = [];
    for (var c = 0; c < numCh; c++) chans.push(buffer.getChannelData(c));
    var off = 44;
    for (var i = 0; i < len; i++) {
      for (var c2 = 0; c2 < numCh; c2++) {
        var s = clamp(chans[c2][i], -1, 1);
        view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        off += 2;
      }
    }
    return new Blob([view], { type: 'audio/wav' });
  }

  // QA·확장을 위해 분석 모듈을 작게 공개해요.
  try {
    window.ieumseonAudioAnalysis = { analyzeAudioBlob: analyzeAudioBlob, analyzeAudioBuffer: analyzeAudioBuffer, analyzeSynth: analyzeSynth, encodeWav: encodeWav };
  } catch (e) {}

  /* ---------------------------------------------------------------
     5. 소리 공방 렌더링 · 드래그 · 클릭 재생
     --------------------------------------------------------------- */
  function findFriend(id) {
    if (!id) return null;
    for (var i = 0; i < state.friends.length; i++) {
      if (state.friends[i].id === id) return state.friends[i];
    }
    return null;
  }
  function findFriendEl(id) {
    var box = $('#studio-friends');
    if (!box || !id) return null;
    return box.querySelector('.studio-friend[data-id="' + id + '"]');
  }

  function emitPlay(a, source, zone) {
    lastPlay = { id: a.id, name: a.name, species: a.species, zone: zone, source: source, at: Date.now() };
    var stage = $('#studio-stage');
    if (stage) stage.dataset.lastPlay = a.id + ':' + source;
    try {
      document.dispatchEvent(new CustomEvent('studio:play', { detail: lastPlay }));
    } catch (e) {}
  }

  function bubbleFor(a) {
    var list = (SPECIES[a.species] || SPECIES.goose).bubbles;
    return list[Math.floor(Math.random() * list.length)];
  }

  function sparkFriend(el, a) {
    el.classList.remove('is-playing', 'is-hop');
    void el.offsetWidth;
    el.classList.add('is-playing');
    var b = el.querySelector('.studio-bubble');
    if (b) b.textContent = bubbleFor(a);
    if (el._playTimer) clearTimeout(el._playTimer);
    el._playTimer = setTimeout(function () { el.classList.remove('is-playing'); }, 1350);
    el.classList.add('is-hop');
    if (el._hopTimer) clearTimeout(el._hopTimer);
    el._hopTimer = setTimeout(function () { el.classList.remove('is-hop'); }, 620);
  }

  function playFriend(a, source) {
    if (!a) return;
    if (state.muted) {
      if (source === 'manual') showToast('소리를 꺼 두었어요. 공방 오른쪽 위의 소리 켜기를 눌러 주세요.');
      return;
    }
    ensureAudio();
    armAuto();
    // 클릭 재생 직후(1.5초)·입장 직후에는 잠시 그 자리에서 쉬며 소리에 집중하게 해요.
    var mo = motion[a.id];
    if (mo) {
      if (source === 'manual' || source === 'welcome') enterRest(mo, 1500);
      else if (source === 'drop') enterRest(mo, 550);
    }
    var el = findFriendEl(a.id);
    if (el) sparkFriend(el, a);
    var zone = zoneOf(a.x);
    emitPlay(a, source, zone);
    if (friendVoice[a.id]) {
      stopVoice(friendVoice[a.id]);
      friendVoice[a.id] = null;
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
          v = synthAnimal(a.species, zone);
          if (v) v.friendId = a.id;
        }
        if (v) friendVoice[a.id] = v;
      });
    } else {
      var sv = synthAnimal(a.species, zone);
      if (sv) {
        sv.friendId = a.id;
        friendVoice[a.id] = sv;
      }
    }
  }

  function selectFriend(id) {
    selectedId = id;
    updateChrome();
    renderAnalysis();
  }

  /* ---------------------------------------------------------------
     5-a. AI 통화용 분석 리포트 카드 · WAV 저장 · AI 통화 등록 신청 동선
     --------------------------------------------------------------- */
  var analysisPending = {};
  function setText(sel, text) { var el = $(sel); if (el) el.textContent = text; }

  function currentAnalysisFriend() {
    var a = findFriend(selectedId);
    if (a) return a;
    return state.friends.length ? state.friends[0] : null;
  }

  function ensureAnalysis(a) {
    if (!a) return Promise.resolve(null);
    if (a.analysis) return Promise.resolve(a.analysis);
    if (analysisPending[a.id]) return analysisPending[a.id];
    var ready;
    if (a.hasVoice && !voiceBlobs[a.id]) {
      ready = idb.get(a.id).then(function (blob) {
        if (blob && typeof Blob !== 'undefined' && blob instanceof Blob) { voiceBlobs[a.id] = blob; return true; }
        a.hasVoice = false; saveState(); updateChrome(); return false;
      }).catch(function () { return !!voiceBlobs[a.id]; });
    } else {
      ready = Promise.resolve(!!voiceBlobs[a.id]);
    }
    analysisPending[a.id] = ready.then(function (hasBlob) {
      if (hasBlob && voiceBlobs[a.id]) return analyzeAudioBlob(voiceBlobs[a.id], { source: 'recording' });
      return analyzeSynth(a.species);
    }).then(function (rep) {
      delete analysisPending[a.id];
      if (rep) {
        a.analysis = rep;
        a.analysisAt = rep.measuredAt;
        saveState();
        var cur = currentAnalysisFriend();
        if (cur && cur.id === a.id) renderAnalysis();
      }
      return rep;
    }).catch(function () { delete analysisPending[a.id]; return null; });
    return analysisPending[a.id];
  }

  function renderAnalysis() {
    var card = $('#analysis-card');
    if (!card) return;
    var a = currentAnalysisFriend();
    var wavBtn = $('#analysis-wav-btn');
    var applyBtn = $('#analysis-apply-btn');
    var warn = $('#analysis-warn');
    var gauge = $('#analysis-gauge');
    var fill = $('#analysis-gauge-fill');
    if (!a) {
      card.dataset.state = 'idle';
      setText('#analysis-subject', '아직 분석한 목소리가 없어요');
      setText('#analysis-score', '--');
      setText('#analysis-f0', '--'); setText('#analysis-f0-label', '녹음하거나 입장하면 측정돼요');
      setText('#analysis-rms', '--'); setText('#analysis-vol-label', '--');
      setText('#analysis-density', '--'); setText('#analysis-density-label', '--');
      setText('#analysis-timbre', '--'); setText('#analysis-timbre-label', '따뜻함 ↔ 또렷함');
      setText('#analysis-style', '--');
      setText('#analysis-style-desc', '분석이 끝나면 내 목소리에 맞는 상담 스타일을 추천해요.');
      setText('#analysis-zone', '추천 소리 효과 · --');
      setText('#analysis-breakdown', '아직 분석 전이에요.');
      if (warn) { warn.hidden = true; warn.textContent = ''; }
      if (gauge) gauge.setAttribute('aria-valuenow', '0');
      if (fill) fill.style.width = '0%';
      if (wavBtn) wavBtn.disabled = true;
      if (applyBtn) applyBtn.disabled = true;
      return;
    }
    var sp = SPECIES[a.species] || SPECIES.goose;
    var subject = a.name + ' · ' + (a.hasVoice ? '내 녹음 목소리 (실측)' : '기본 ' + sp.ko + ' 소리 (합성 실측)');
    var rep = a.analysis;
    if (!rep) {
      card.dataset.state = 'loading';
      setText('#analysis-subject', subject);
      setText('#analysis-score', '··');
      setText('#analysis-f0', '분석 중...'); setText('#analysis-f0-label', '잠시만 기다려 주세요');
      setText('#analysis-rms', '분석 중...'); setText('#analysis-vol-label', '');
      setText('#analysis-density', '분석 중...'); setText('#analysis-density-label', '');
      setText('#analysis-timbre', '분석 중...'); setText('#analysis-timbre-label', '');
      setText('#analysis-style', '분석 중...');
      setText('#analysis-style-desc', '목소리 샘플에서 주파수·음량·선명도를 계산하고 있어요.');
      setText('#analysis-zone', '추천 소리 효과 · --');
      setText('#analysis-breakdown', '아직 분석 전이에요.');
      if (warn) { warn.hidden = true; warn.textContent = ''; }
      if (gauge) gauge.setAttribute('aria-valuenow', '0');
      if (fill) fill.style.width = '0%';
      if (wavBtn) wavBtn.disabled = false;
      if (applyBtn) applyBtn.disabled = true;
      ensureAnalysis(a);
      return;
    }
    card.dataset.state = 'ready';
    setText('#analysis-subject', subject);
    setText('#analysis-score', String(rep.score));
    if (gauge) gauge.setAttribute('aria-valuenow', String(rep.score));
    if (fill) fill.style.width = clamp(rep.score, 0, 100) + '%';
    if (warn) {
      if (rep.advisory) { warn.textContent = '※ ' + rep.advisory; warn.hidden = false; }
      else { warn.hidden = true; warn.textContent = ''; }
    }
    setText('#analysis-f0', rep.f0.hz != null ? rep.f0.hz + ' Hz' : '감지 안 됨');
    setText('#analysis-f0-label', rep.f0.label + (rep.f0.stable ? ' · 안정도 ' + Math.round(rep.f0.stable * 100) + '%' : ''));
    setText('#analysis-rms', rep.volume.rmsDb + ' dB');
    setText('#analysis-vol-label', 'SNR ' + rep.volume.snrDb + ' dB (' + rep.volume.snrLabel + ') · ' + rep.volume.label + ' · ' + rep.volume.envLabel);
    setText('#analysis-density', rep.density.pct + '%');
    setText('#analysis-density-label', rep.density.label);
    setText('#analysis-timbre', rep.timbre.centroidHz + ' Hz');
    setText('#analysis-timbre-label', rep.timbre.label + ' · 밝기 ' + Number(rep.timbre.brightness).toFixed(2) + ' · ZCR ' + rep.timbre.zcr + '/s');
    setText('#analysis-style', rep.style.name);
    setText('#analysis-style-desc', rep.style.desc);
    setText('#analysis-zone', '추천 소리 효과 · ' + rep.style.zoneName + ' (' + rep.style.zoneHint + ')');
    setText('#analysis-breakdown', '이번 측정: ' + rep.breakdown.map(function (b) { return b.label + ' ' + b.pts + '/' + b.max; }).join(' · ') + ' = ' + rep.score + '점');
    if (wavBtn) wavBtn.disabled = false;
    if (applyBtn) applyBtn.disabled = false;
  }

  function buildAnalysisSummary(a, rep) {
    var sp = SPECIES[a.species] || SPECIES.goose;
    var lines = [];
    lines.push('[AI 통화 목소리 분석 요약 · 브라우저 실측]');
    lines.push('대상: ' + a.name + ' (' + sp.ko + ', ' + (a.hasVoice ? '내 녹음' : '기본 합성 소리 실측') + ')');
    lines.push('평균 기본 주파수(F0): ' + (rep.f0.hz != null ? rep.f0.hz + 'Hz · ' + rep.f0.label : rep.f0.label));
    lines.push('음량·선명도: RMS ' + rep.volume.rmsDb + 'dB (활성 ' + rep.volume.activeDb + 'dB) · SNR ' + rep.volume.snrDb + 'dB · ' + rep.volume.envLabel);
    lines.push('말소리 밀도: ' + rep.density.pct + '% (' + rep.density.label + ') · 음색 밝기: ' + rep.timbre.label + ' (Spectral Centroid ' + rep.timbre.centroidHz + 'Hz · ZCR ' + rep.timbre.zcr + '/s)');
    lines.push('AI 통화 적합도: ' + rep.score + '/100 (' + rep.breakdown.map(function (b) { return b.label + ' ' + b.pts + '/' + b.max; }).join(' · ') + ')');
    lines.push('추천 AI 상담 스타일: ' + rep.style.name + ' · 추천 소리 효과: ' + rep.style.zoneName + ' (' + rep.style.zoneHint + ')');
    if (rep.advisory) lines.push('녹음 안내: ' + rep.advisory);
    return lines.join('\n');
  }

  function downloadVoiceWav() {
    var a = currentAnalysisFriend();
    if (!a) return;
    var btn = $('#analysis-wav-btn');
    if (btn) btn.disabled = true;
    var hasBlob = !!voiceBlobs[a.id];
    var getBuf = hasBlob ? decodeBlob(a.id) : renderSynthBuffer(a.species);
    Promise.resolve(getBuf).then(function (buf) {
      if (btn) btn.disabled = false;
      if (!buf) { showToast('저장할 소리를 준비하지 못했어요. 다시 녹음해 주세요.'); return; }
      var wav = encodeWav(buf);
      var safe = String(a.name || 'voice').replace(/[\\/:*?"<>|\s]+/g, '-');
      var link = document.createElement('a');
      var url = URL.createObjectURL(wav);
      link.href = url;
      link.download = 'ieumseon-' + safe + '.wav';
      link.style.display = 'none';
      document.body.appendChild(link);
      try {
        link.click();
        document.dispatchEvent(new CustomEvent('studio:wav', { detail: { id: a.id, name: a.name, bytes: wav.size } }));
        showToast(hasBlob ? '내 녹음을 WAV 파일로 저장했어요.' : '기본 ' + (SPECIES[a.species] || SPECIES.goose).ko + ' 소리를 WAV 파일로 저장했어요.');
      } catch (e) { showToast('WAV 저장을 시작하지 못했어요. 다시 눌러 주세요.'); }
      setTimeout(function () {
        try { URL.revokeObjectURL(url); } catch (e) {}
        if (link.parentNode) link.parentNode.removeChild(link);
      }, 1500);
    }).catch(function () {
      if (btn) btn.disabled = false;
      showToast('저장할 소리를 준비하지 못했어요. 다시 눌러 주세요.');
    });
  }

  function applyWithVoice() {
    var a = currentAnalysisFriend();
    if (!a) return;
    function go(rep) {
      if (!rep) { showToast('분석 결과를 준비하지 못했어요. 잠시 뒤 다시 눌러 주세요.'); return; }
      var ta = $('#f-voice-report');
      var row = $('#f-voice-report-row');
      if (ta) ta.value = buildAnalysisSummary(a, rep);
      if (row) row.hidden = false;
      var ind = $('#f-industry');
      if (ind && rep.style && rep.style.industry) {
        ind.value = rep.style.industry;
        ind.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var note = $('#f-note');
      if (note) {
        var auto = '「' + a.name + '」 목소리 분석 결과(적합도 ' + rep.score + '점 · 추천 ' + rep.style.name + ')로 AI 통화 등록을 신청하고 싶어요.';
        if (!note.value.trim() || note.dataset.autofilled === '1') { note.value = auto; note.dataset.autofilled = '1'; }
      }
      var form = $('#apply-form');
      var done = $('#apply-done');
      if (form && form.hidden) { form.hidden = false; if (done) done.hidden = true; }
      var err = $('#form-error'); if (err) err.hidden = true;
      var consentRow = $('#f-consent-row');
      var consent = $('#f-consent');
      if (consentRow) {
        consentRow.classList.remove('is-highlight');
        void consentRow.offsetWidth;
        if (!consent || !consent.checked) consentRow.classList.add('is-highlight');
      }
      var applySec = $('#apply');
      if (applySec && applySec.scrollIntoView) {
        try { applySec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { applySec.scrollIntoView(); }
      }
      if (consent) setTimeout(function () { try { consent.focus({ preventScroll: true }); } catch (e) {} }, 650);
      showToast('분석 요약을 사전 신청 폼에 채웠어요. 동의 체크 후 신청해 주세요.');
    }
    if (a.analysis) go(a.analysis);
    else ensureAnalysis(a).then(go);
  }

  function spawnFoot(x, y) {
    var box = $('#studio-friends');
    if (!box) return;
    var f = document.createElement('span');
    f.className = 'studio-foot';
    f.setAttribute('aria-hidden', 'true');
    f.style.left = (x * 100).toFixed(2) + '%';
    f.style.top = (y * 100).toFixed(2) + '%';
    f.style.setProperty('--rot', (Math.random() * 36 - 18).toFixed(0) + 'deg');
    box.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1700);
  }

  function bindFriend(el, a) {
    var drag = null;

    el.addEventListener('dragstart', function (ev) { ev.preventDefault(); });

    // 마우스 오버·키보드 포커스 중에는 딱 멈춰서 잡거나 누르기 쉽게 해요.
    el.addEventListener('pointerenter', function (ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse' && ev.pointerType !== 'pen') return;
      var mo = motion[a.id];
      if (mo) { mo.hover = true; holdMotion(mo); }
    });
    el.addEventListener('pointerleave', function () {
      var mo = motion[a.id];
      if (mo) mo.hover = false;
    });
    el.addEventListener('focus', function () {
      var mo = motion[a.id];
      if (!mo) return;
      // 마우스·터치로 누른 직후의 포커스는 '포커스 중지'로 치지 않아요(키보드 포커스만 멈춤).
      if (Date.now() - (mo.lastPointerTs || 0) < 900) return;
      var fv = false;
      try { fv = el.matches(':focus-visible'); } catch (e) { fv = false; }
      if (fv) { mo.focus = true; holdMotion(mo); }
    });
    el.addEventListener('blur', function () {
      var mo = motion[a.id];
      if (mo) mo.focus = false;
    });

    el.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if (drag) return;
      ensureAudio();
      var mo = motion[a.id];
      if (mo) {
        mo.drag = true; mo.focus = false; mo.lastPointerTs = Date.now();
        mo.tx = a.x; mo.ty = a.y;
        // 드래그 중인 친구는 맨 앞(z-index: 999)에 놓고, 쉬기·걷기 동작은 잠시 멈춰요.
        if (mo.el) { mo.el.classList.remove('is-walking', 'is-resting'); mo.el.style.zIndex = '999'; }
      }
      var box = $('#studio-friends');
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
      var nx = clamp((ev.clientX - drag.offX - rect.left) / rect.width, ROAM.x0, ROAM.x1);
      var ny = clamp((ev.clientY - drag.offY - rect.top) / rect.height, ROAM.y0, ROAM.y1);
      a.x = nx; a.y = ny;
      el.style.left = (nx * 100).toFixed(2) + '%';
      el.style.top = (ny * 100).toFixed(2) + '%';
      var z = zoneOf(nx);
      if (el.dataset.zone !== z) {
        el.dataset.zone = z;
        el.setAttribute('aria-label', a.name + ' · ' + ZONES[z].name + ' · 목소리 듣기');
        if (a.id === selectedId) updateChrome();
      }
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
      var mo = motion[a.id];
      if (mo) {
        mo.drag = false;
        mo.tx = a.x; mo.ty = a.y;
        if (mo.el) mo.el.style.zIndex = String(Math.round(parseFloat((a.y * 100).toFixed(2))));
        if (moved) {
          // 놓은 자리에서 꼭 잠깐(약 1.5초) 쉬었다가 다시 온 공방을 자유롭게 돌아다녀요.
          mo.restUntil = Date.now() + DROP_REST_MS;
          setMotionState(mo, 'rest');
        } else {
          mo.restUntil = 0;
        }
      }
      if (!moved) return;
      el._dragged = true;
      if (cancelled) return;
      var z = zoneOf(a.x);
      el.dataset.zone = z;
      el.setAttribute('aria-label', a.name + ' · ' + ZONES[z].name + ' · 목소리 듣기');
      saveState();
      updateChrome();
      showToast(a.name + ' · ' + ZONES[z].name + ' (' + ZONES[z].hint + ')');
      if (!state.muted) playFriend(a, 'drop');
    }
    el.addEventListener('pointerup', function (ev) { finishDrag(ev, false); });
    el.addEventListener('pointercancel', function (ev) { finishDrag(ev, true); });

    el.addEventListener('click', function () {
      if (el._dragged) { el._dragged = false; return; }
      var mo = motion[a.id];
      if (mo) { mo.focus = false; mo.lastPointerTs = Date.now(); }
      selectFriend(a.id);
      playFriend(a, 'manual');
    });
  }

  function renderFriends() {
    var box = $('#studio-friends');
    if (!box) return;
    box.innerHTML = '';
    motion = {};
    state.friends.forEach(function (a) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'studio-friend';
      el.dataset.id = a.id;
      el.dataset.species = a.species;
      el.dataset.zone = zoneOf(a.x);
      el.style.left = (a.x * 100).toFixed(2) + '%';
      el.style.top = (a.y * 100).toFixed(2) + '%';
      el.setAttribute('aria-label', a.name + ' · ' + ZONES[zoneOf(a.x)].name + ' · 목소리 듣기');
      el.innerHTML =
        '<span class="studio-ripple" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="studio-bubble" aria-hidden="true"></span>' +
        '<span class="studio-figure" aria-hidden="true">' + friendSvg(a.species) + '</span>' +
        '<span class="studio-name"></span>';
      el.querySelector('.studio-name').textContent = a.name;
      bindFriend(el, a);
      box.appendChild(el);
      motion[a.id] = createMotion(el, a);
    });
    if (selectedId && !findFriend(selectedId)) selectedId = null;
    updateChrome();
  }

  /* ---------------------------------------------------------------
     5-b. 열린 공방 자유 횡단: walk ↔ rest 상태 머신
          · 친구마다 공방 전체(ROAM: 좌우 8%~92%, 상하 14%~76%)에서 새 목표를 골라 아장아장 걸어감
            (22~36px/s, 친구마다 속도가 조금씩 다르고 방향에 따라 scaleX 좌우 반전 + 걸음 바운스)
          · 도착하면 2.2~5.5초 그 자리에서 쉼 (is-resting: 눈 깜빡임 + 부드러운 호흡·기울임)
          · 서로 겹쳐 지나갈 수 있고, z-index = Math.round(y * 100)로 아래쪽(앞) 친구가 위에 그려짐 (드래그 중 999)
          · 위치(x)가 바뀌면 data-zone이 실시간으로 바뀌어 그 자리 소리 효과가 재생됨
          · 드래그 중 · 마우스 오버 · 키보드 포커스 때는 멈춰서 잡기 쉽게 함
          · prefers-reduced-motion: reduce 이면 배회 없이 가만히 대기
     --------------------------------------------------------------- */
  function createMotion(el, a) {
    var stage = $('#studio-stage');
    var mo = {
      el: el,
      a: a,
      svg: el.querySelector('.studio-figure svg'),
      tx: a.x,
      ty: a.y,
      face: 1,
      drag: false,
      hover: false,
      focus: false,
      pauseUntil: 0,
      state: 'rest',
      restUntil: Date.now() + 1200 + Math.random() * 1400,
      speed: WANDER_SPEED_MIN + Math.random() * (WANDER_SPEED_MAX - WANDER_SPEED_MIN),
      rectW: stage && stage.clientWidth ? stage.clientWidth : 350,
      rectH: stage && stage.clientHeight ? stage.clientHeight : 380
    };
    // 깊이 정렬: 아래쪽(y가 큰) 친구가 위쪽 친구 앞에 그려져요 (z-index = Math.round(y * 100)).
    el.style.zIndex = String(Math.round(parseFloat((a.y * 100).toFixed(2))));
    el.dataset.state = mo.state;
    el.classList.add('is-resting');
    return mo;
  }

  function pickWanderTarget(mo) {
    var a = mo.a;
    var rw = mo.rectW || 350, rh = mo.rectH || 380;
    // 가까운 곳도 가고, 반대쪽 끝으로도 가로질러 가요.
    var wantFar = Math.random() < 0.58;
    var tx = a.x, ty = a.y;
    for (var i = 0; i < 12; i++) {
      var cx, cy;
      if (wantFar) {
        cx = a.x < 0.5
          ? 0.52 + Math.random() * (ROAM.x1 - 0.52)
          : ROAM.x0 + Math.random() * (0.48 - ROAM.x0);
        cy = ROAM.y0 + Math.random() * (ROAM.y1 - ROAM.y0);
      } else {
        cx = clamp(a.x + (Math.random() - 0.5) * 0.34, ROAM.x0, ROAM.x1);
        cy = clamp(a.y + (Math.random() - 0.5) * 0.34, ROAM.y0, ROAM.y1);
      }
      tx = cx; ty = cy;
      var dpx = (tx - a.x) * rw, dpy = (ty - a.y) * rh;
      if (Math.sqrt(dpx * dpx + dpy * dpy) >= (wantFar ? 110 : 34)) break;
    }
    mo.tx = tx;
    mo.ty = ty;
  }

  function setMotionState(mo, state) {
    if (!mo) return;
    mo.state = state;
    if (!mo.el) return;
    mo.el.classList.toggle('is-walking', state === 'walk');
    mo.el.classList.toggle('is-resting', state === 'rest');
    if (mo.el.dataset.state !== state) mo.el.dataset.state = state;
  }

  // 그 자리에서 잠깐(또는 restUntil까지) 쉬게 해요. 이미 쉬는 중이면 더 늦게까지 연장하고,
  // 드래그 직후처럼 클래스가 떼어진 상태에서도 is-resting을 다시 붙여요.
  function enterRest(mo, ms) {
    if (!mo) return;
    var until = Date.now() + Math.max(0, ms || 0);
    mo.restUntil = Math.max(mo.state === 'rest' ? (mo.restUntil || 0) : 0, until);
    setMotionState(mo, 'rest');
  }

  // 마우스 오버·키보드 포커스 중에는 걸음만 멈춰서 잡거나 누르기 쉽게 해요.
  function holdMotion(mo) {
    if (!mo || !mo.el) return;
    mo.el.classList.remove('is-walking');
  }

  function setFace(mo, dir) {
    if (!mo || !dir || mo.face === dir) return;
    mo.face = dir;
    if (mo.svg) mo.svg.style.transform = dir < 0 ? 'scaleX(-1)' : '';
    if (mo.el) mo.el.dataset.face = dir < 0 ? 'left' : 'right';
  }

  function placeFriend(mo) {
    var a = mo.a;
    if (!mo.el) return;
    var xPct = parseFloat((a.x * 100).toFixed(2));
    var yPct = parseFloat((a.y * 100).toFixed(2));
    mo.el.style.left = xPct.toFixed(2) + '%';
    mo.el.style.top = yPct.toFixed(2) + '%';
    // 앞뒤 깊이: 아래쪽(앞)에 있는 친구가 위쪽(뒤) 친구 앞에 그려지게 z-index = Math.round(y * 100)
    if (!mo.drag) mo.el.style.zIndex = String(Math.round(yPct));
  }

  // 지금 서 있는 x 위치의 구역(소리 효과)을 실시간으로 반영해요.
  function updateZone(mo) {
    var z = zoneOf(mo.a.x);
    if (!mo.el || mo.el.dataset.zone === z) return;
    mo.el.dataset.zone = z;
    mo.el.setAttribute('aria-label', mo.a.name + ' · ' + ZONES[z].name + ' · 목소리 듣기');
    if (mo.a.id === selectedId) updateChrome();
  }

  function refreshMotionRects(push) {
    var stage = $('#studio-stage');
    var w = stage && stage.clientWidth ? stage.clientWidth : 350;
    var h = stage && stage.clientHeight ? stage.clientHeight : 380;
    Object.keys(motion).forEach(function (id) {
      var mo = motion[id];
      if (!mo) return;
      mo.rectW = w;
      mo.rectH = h;
      if (push) { mo.tx = mo.a.x; mo.ty = mo.a.y; }
      mo.tx = clamp(mo.tx, ROAM.x0, ROAM.x1);
      mo.ty = clamp(mo.ty, ROAM.y0, ROAM.y1);
    });
  }

  function wanderTick(ts) {
    wander.raf = requestAnimationFrame(wanderTick);
    var dt = Math.min(0.05, Math.max(0.001, (ts - (wander.last || ts)) / 1000));
    wander.last = ts;
    if (wander.reduce || document.hidden) return;
    var now = Date.now();
    var ids = Object.keys(motion);
    for (var i = 0; i < ids.length; i++) {
      var mo = motion[ids[i]];
      if (!mo || !mo.el || !mo.a) continue;
      if (mo.drag || mo.hover || mo.focus) { holdMotion(mo); continue; }
      if (now < mo.pauseUntil) { holdMotion(mo); continue; }
      if (mo.state === 'rest') {
        if (now < mo.restUntil) { setMotionState(mo, 'rest'); continue; }
        // 쉬기 끝. 공방 전체에서 새 목표를 골라 출발!
        pickWanderTarget(mo);
        setMotionState(mo, 'walk');
      }
      var px = (mo.tx - mo.a.x) * mo.rectW;
      var py = (mo.ty - mo.a.y) * mo.rectH;
      var plen = Math.sqrt(px * px + py * py);
      if (plen < 0.5) {
        mo.a.x = mo.tx; mo.a.y = mo.ty;
        placeFriend(mo);
        updateZone(mo);
        mo.restUntil = now + REST_MIN_MS + Math.random() * (REST_MAX_MS - REST_MIN_MS);
        setMotionState(mo, 'rest');
        continue;
      }
      var step = Math.min(plen, mo.speed * dt);
      mo.a.x = clamp(mo.a.x + (px / plen) * step / mo.rectW, ROAM.x0, ROAM.x1);
      mo.a.y = clamp(mo.a.y + (py / plen) * step / mo.rectH, ROAM.y0, ROAM.y1);
      placeFriend(mo);
      if (Math.abs(px) > 3) setFace(mo, px < 0 ? -1 : 1);
      if (step >= plen) {
        // 목표 지점에 도착. 여기서 2.2~5.5초 쉬어요.
        mo.a.x = mo.tx; mo.a.y = mo.ty;
        placeFriend(mo);
        updateZone(mo);
        mo.restUntil = now + REST_MIN_MS + Math.random() * (REST_MAX_MS - REST_MIN_MS);
        setMotionState(mo, 'rest');
      } else {
        setMotionState(mo, 'walk');
        updateZone(mo);
      }
    }
  }

  function startWander() {
    if (!wander.raf) wander.raf = requestAnimationFrame(wanderTick);
    var stage = $('#studio-stage');
    if (stage) stage.dataset.wandering = wander.reduce ? 'off' : 'on';
  }

  /* ---------------------------------------------------------------
     6. 6초 자동 울림 · 음소거 · 상태 표시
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
    if (!state.friends.length || state.muted || document.hidden) {
      updateAutoStatus();
      return;
    }
    auto.remaining -= 1;
    if (auto.remaining <= 0) {
      auto.remaining = AUTO_SEC;
      var list = state.friends;
      auto.index = (auto.index + 1) % list.length;
      playFriend(list[auto.index], 'auto');
    }
    updateAutoStatus();
  }

  function updateAutoStatus() {
    var el = $('#studio-auto-status');
    if (!el) return;
    el.classList.remove('is-on', 'is-off');
    if (!state.friends.length) {
      el.textContent = '거위와 인사하면 초원에 첫 친구가 와요.';
    } else if (state.muted) {
      el.classList.add('is-off');
      el.textContent = '소리를 꺼 두었어요. 오른쪽 위 소리 켜기를 누르면 다시 울려요.';
    } else if (!auto.armed) {
      el.textContent = '친구를 한 번 누르면 6초마다 자동으로 울리기 시작해요.';
    } else {
      el.classList.add('is-on');
      el.textContent = '6초마다 자동으로 울리고 있어요 · 다음 소리 ' + auto.remaining + '초 뒤';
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
      if (!silent) showToast('소리를 켰어요. 6초마다 다시 울려요.');
    }
    if (state.muted && !silent) showToast('소리 공방을 조용히 했어요. 소리와 6초 자동 울림을 멈췄어요.');
    saveState();
    updateChrome();
  }

  function updateChrome() {
    var section = $('#studio');
    if (!section) return;
    var n = state.friends.length;
    section.classList.toggle('has-friends', n > 0);
    section.dataset.muted = state.muted ? 'true' : 'false';
    section.dataset.armed = auto.armed ? 'true' : 'false';

    var stage = $('#studio-stage');
    if (stage) {
      stage.dataset.muted = state.muted ? 'true' : 'false';
      stage.dataset.friends = String(n);
      stage.dataset.auto = auto.armed && !state.muted ? 'on' : 'off';
    }
    var empty = $('#studio-empty');
    if (empty) empty.hidden = n > 0;

    var mute = $('#studio-mute');
    if (mute) {
      mute.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      mute.setAttribute('aria-label', state.muted ? '소리 공방 소리 켜기' : '소리 공방 음소거');
      var label = $('#studio-mute-label');
      if (label) label.textContent = state.muted ? '소리 켜기' : '음소거';
    }

    $$('.studio-friend').forEach(function (el) {
      el.classList.toggle('is-selected', el.dataset.id === selectedId);
    });

    var sel = findFriend(selectedId);
    var selLabel = $('#studio-selected-label');
    if (selLabel) {
      if (sel) {
        var z = ZONES[zoneOf(sel.x)];
        selLabel.textContent = sel.name + ' · ' + SPECIES[sel.species].ko + ' · ' + z.name + ' (' + z.hint + ') · ' + (sel.hasVoice ? '내 녹음 목소리' : '기본 합성 소리');
      } else if (n) {
        selLabel.textContent = '친구를 누르면 이름과 소리 구역이 여기에 보여요. 잡아서 원하는 곳에 놓을 수도 있어요.';
      } else {
        selLabel.textContent = '친구를 누르면 이름과 소리 효과가 여기에 보여요.';
      }
    }

    var rere = $('#studio-rerecord-btn');
    var del = $('#studio-delete-btn');
    var reset = $('#studio-reset-btn');
    var choirBtn = $('#studio-choir-btn');
    if (rere) rere.disabled = !sel;
    if (del) del.disabled = !sel;
    if (reset) reset.disabled = n === 0;
    if (choirBtn) choirBtn.disabled = n === 0;

    updateAutoStatus();
  }

  var toastTimer = null;
  function showToast(msg) {
    var t = $('#studio-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2800);
  }

  /* ---------------------------------------------------------------
     7. 친구 부르기 · 치우기 · 초기화
     --------------------------------------------------------------- */
  // 새 친구는 초원 전체에서 기존 친구들과 가장 멀리 떨어진 자리에 나타나요 (첫 친구는 왼쪽 위 잔디에서).
  function pickSlot() {
    if (!state.friends.length) return { x: 0.20, y: 0.42 };
    var best = { x: 0.5, y: 0.45 }, bestD = -1;
    for (var i = 0; i < 18; i++) {
      var cx = ROAM.x0 + 0.04 + Math.random() * (ROAM.x1 - ROAM.x0 - 0.08);
      var cy = ROAM.y0 + 0.06 + Math.random() * (ROAM.y1 - ROAM.y0 - 0.12);
      var minD = 1e9;
      state.friends.forEach(function (a) {
        var d = Math.sqrt((a.x - cx) * (a.x - cx) + (a.y - cy) * (a.y - cy));
        if (d < minD) minD = d;
      });
      if (minD > bestD) { bestD = minD; best = { x: cx, y: cy }; }
    }
    return best;
  }
  function newId() {
    return 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function deleteSelected() {
    var a = findFriend(selectedId);
    if (!a) return;
    if (friendVoice[a.id]) stopVoice(friendVoice[a.id]);
    delete friendVoice[a.id];
    delete voiceBlobs[a.id];
    delete buffers[a.id];
    playTokens[a.id] = 0;
    idb.del(a.id).catch(function () {});
    state.friends = state.friends.filter(function (x) { return x.id !== a.id; });
    selectedId = null;
    delete analysisPending[a.id];
    saveState();
    renderFriends();
    renderAnalysis();
    showToast(a.name + '를 소리 공방에서 치웠어요.');
  }

  function resetStudio() {
    stopAllVoices();
    state.friends = [];
    selectedId = null;
    auto.index = -1;
    auto.remaining = AUTO_SEC;
    voiceBlobs = {};
    buffers = {};
    analysisPending = {};
    idb.clear().catch(function () {});
    saveState();
    renderFriends();
    renderAnalysis();
    showToast('소리 공방을 새로 정돈했어요. 거위의 목소리 확인부터 다시 시작해요.');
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
     8. 거위 목소리 확인 모달 · 2.5초 녹음 · 즉시 음향 분석
     --------------------------------------------------------------- */
  var verify = { open: false, mode: 'new', species: 'goose', friendId: null, opener: null, presetName: null };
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
    preview: null,
    analysis: null,
    token: 0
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

  function renderVerifyAnalysis(rep) {
    var box = $('#verify-analysis');
    var line = $('#verify-analysis-line');
    if (!box || !line || !rep) return;
    var parts = [];
    parts.push(rep.f0.hz != null ? '평균 F0 ' + rep.f0.hz + 'Hz (' + rep.f0.label.replace(/\(.*\)/, '') + ')' : rep.f0.label);
    parts.push('RMS ' + rep.volume.rmsDb + 'dB (' + rep.volume.label + ')');
    parts.push('SNR ' + rep.volume.snrDb + 'dB (' + rep.volume.snrLabel + ')');
    parts.push('밀도 ' + rep.density.pct + '%');
    parts.push('적합도 ' + rep.score + '점');
    parts.push('추천 ' + rep.style.name + ' · ' + rep.style.zoneName);
    line.textContent = parts.join(' · ') + (rep.advisory ? ' ※ ' + rep.advisory : '');
    box.hidden = false;
    try {
      document.dispatchEvent(new CustomEvent('studio:analysis', { detail: { source: rep.source, score: rep.score, f0: rep.f0.hz, rmsDb: rep.volume.rmsDb, style: rep.style.name } }));
    } catch (e) {}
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
    rec.analysis = null;
    rec.token = (rec.token || 0) + 1;
    rec.state = 'idle';
    var pb = $('#verify-playback'); if (pb) pb.hidden = true;
    var va = $('#verify-analysis'); if (va) va.hidden = true;
    var val = $('#verify-analysis-line'); if (val) val.textContent = '';
    var enter = $('#verify-enter-btn'); if (enter) enter.disabled = true;
    var prev = $('#verify-preview-btn'); if (prev) prev.textContent = '미리듣기';
    var timer = $('#verify-timer'); if (timer) timer.textContent = '0.0 / 2.5초';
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
    if (st) st.textContent = '빨간 버튼을 누르면 2.5초 동안 녹음해요.';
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
        if (tt) tt.textContent = fmtRecSec(Date.now() - rec.startedAt) + ' / 2.5초';
        if (st) st.textContent = '녹음 완료! 목소리를 분석하고 있어요...';
        if (rb) { rb.dataset.recording = 'false'; rb.setAttribute('aria-label', '다시 녹음'); }
        setMeter(0);

        // 녹음이 끝나자마자 실제 음향 분석 실행 (2.5초 자동 정지 · 수동 정지 모두)
        rec.analysis = null;
        var tok = rec.token;
        var va = $('#verify-analysis');
        var val = $('#verify-analysis-line');
        if (va) va.hidden = false;
        if (val) val.textContent = '녹음에서 주파수·음량·선명도를 분석하고 있어요...';
        analyzeAudioBlob(blob, { source: 'recording' }).then(function (rep) {
          if (tok !== rec.token || rec.state !== 'ready') return;
          rec.analysis = rep;
          if (rep) {
            renderVerifyAnalysis(rep);
            if (st) st.textContent = '녹음 완료! 분석 리포트가 준비됐어요. 괜찮으면 입장하기를 눌러 주세요.';
          } else if (val) {
            val.textContent = '이 녹음은 분석하지 못했어요. 다시 녹음해 주세요.';
          }
        });
      };

      rec.startedAt = Date.now();
      rec.token = (rec.token || 0) + 1;
      rec.state = 'recording';
      var rb = $('#verify-record');
      if (rb) { rb.dataset.recording = 'true'; rb.setAttribute('aria-label', '녹음 멈추기'); }
      if (stEl) stEl.textContent = '듣고 있어요... 2.5초 동안 목소리를 들려주세요!';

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
        if (tt2) tt2.textContent = fmtRecSec(elapsed) + ' / 2.5초';
        if (elapsed >= MAX_REC_MS) stopRecording();
      }, 50);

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
    var ttStop = $('#verify-timer');
    if (ttStop) ttStop.textContent = fmtRecSec(Date.now() - rec.startedAt) + ' / 2.5초';
    var st = $('#verify-rec-state');
    if (st) st.textContent = '녹음을 정리하고 있어요...';
    try { rec.recorder.stop(); } catch (e) {}
  }

  function onRecordClick() {
    if (rec.state === 'recording') { stopRecording(); return; }
    if (rec.state === 'requesting' || rec.state === 'stopping') return;
    if (rec.state === 'ready') clearReady();
    var st = $('#verify-rec-state');
    if (st) st.textContent = '빨간 버튼을 누르면 2.5초 동안 녹음해요.';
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
    verify.friendId = opts.friendId || null;
    verify.presetName = opts.name ? String(opts.name).slice(0, 16) : null;
    verify.opener = document.activeElement;
    if (!SPECIES[verify.species]) verify.species = 'goose';
    // 첫 친구는 언제나 내 거위 고정 — 초원이 비어 있으면 새 친구는 거위로만 입장해요
    if (verify.mode === 'new' && state.friends.length === 0) { verify.species = 'goose'; verify.presetName = null; }
    var target = verify.mode === 'rerecord' ? findFriend(verify.friendId) : null;
    if (verify.mode === 'rerecord' && !target) { verify.mode = 'new'; verify.friendId = null; }
    var sp = SPECIES[verify.species];

    var title = $('#verify-title');
    var sub = $('#verify-sub');
    var nameInput = $('#verify-name');
    var enterBtn = $('#verify-enter-btn');
    var defBtn = $('#verify-default-btn');
    var figureBox = $('#verify-animal');
    if (figureBox) figureBox.innerHTML = friendSvg(verify.species);

    if (verify.mode === 'rerecord') {
      title.textContent = target.name + ' 목소리를 다시 녹음해요!';
      sub.textContent = '새 목소리로 바꾸면 소리 공방에서 바로 새 소리로 울려요.';
      nameInput.value = target.name;
      nameInput.placeholder = '예: ' + sp.defaultName;
      enterBtn.textContent = '새 목소리로 바꾸기';
      defBtn.textContent = '기본 ' + sp.ko + ' 소리로 바꾸기';
    } else if (verify.species === 'goose') {
      title.textContent = '본인 확인이 필요합니다! 마법의 한마디를 들려주세요.';
      sub.textContent = '거위가 목소리를 2.5초 동안 병에 담아 두고, 소리 공방에 놓아 둬요.';
      nameInput.value = verify.presetName || sp.defaultName;
      nameInput.placeholder = '예: ' + sp.defaultName;
      enterBtn.textContent = '이 목소리로 소리 공방 입장하기';
      defBtn.textContent = '기본 거위 소리로 바로 입장하기';
    } else {
      title.textContent = sp.ko + '도 본인 확인이 필요해요! 마법의 한마디를 들려주세요.';
      sub.textContent = sp.ko + josa(sp.ko, '이', '가') + ' 목소리를 2.5초 동안 병에 담아 두고, 소리 공방에 놓아 둬요.';
      nameInput.value = verify.presetName || sp.defaultName;
      nameInput.placeholder = '예: ' + sp.defaultName;
      enterBtn.textContent = '이 목소리로 소리 공방 입장하기';
      defBtn.textContent = '기본 ' + sp.ko + ' 소리로 바로 입장하기';
    }

    resetRecorder();
    modal.hidden = false;
    document.body.classList.add('studio-locked');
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
    if (!spModal || spModal.hidden) document.body.classList.remove('studio-locked');
    if (verify.opener && verify.opener.focus) {
      try { verify.opener.focus({ preventScroll: true }); } catch (e) {}
    }
    verify.opener = null;
    verify.presetName = null;
  }

  // 새 친구를 초원에 바로 입장시켜요 ('기본 소리 그대로 입장' · 검증 완료 공통)
  function admitNewFriend(speciesKey, name, blob, analysis) {
    var sp = SPECIES[speciesKey] || SPECIES.goose;
    var slot = pickSlot();
    var friend = {
      id: newId(),
      species: speciesKey,
      name: ((name && String(name).trim()) || sp.defaultName).slice(0, 16),
      x: slot.x,
      y: slot.y,
      hasVoice: !!blob,
      analysis: blob ? (analysis || null) : null,
      analysisAt: (blob && analysis) ? analysis.measuredAt : 0,
      createdAt: Date.now(),
      source: 'user'
    };
    state.friends.push(friend);
    if (blob) {
      voiceBlobs[friend.id] = blob;
      idb.put(friend.id, blob).catch(function () {});
    }
    if (state.muted) setMuted(false, true);
    saveState();
    selectedId = friend.id;
    renderFriends();
    renderAnalysis();
    ensureAudio();
    armAuto();
    var mark = friend.hasVoice ? '🎙️ ' : (friend.species === 'goose' ? '🪿 ' : '✨ ');
    showToast(mark + friend.name + ', 소리 공방에 왔어요!');
    setTimeout(function () {
      var board = $('#studio-board');
      if (board && board.scrollIntoView) {
        try { board.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      }
      playFriend(friend, 'welcome');
    }, 80);
    return friend;
  }

  function completeVerify(useRecording) {
    var nameInput = $('#verify-name');
    var target = verify.mode === 'rerecord' ? findFriend(verify.friendId) : null;
    var isNew = verify.mode !== 'rerecord';
    var speciesKey = verify.species;
    // ★ 첫 친구는 무조건 내 거위 고정! 초원이 비어 있을 때의 첫 입장은 언제나 거위 1마리
    if (isNew && state.friends.length === 0) speciesKey = 'goose';
    var sp = SPECIES[speciesKey] || SPECIES.goose;
    var fallbackName = target ? target.name : sp.defaultName;
    var typed = nameInput ? nameInput.value.trim() : '';
    if (isNew && state.friends.length === 0 && typed && typed === (SPECIES[verify.species] || {}).defaultName && speciesKey === 'goose') typed = sp.defaultName;
    var name = ((typed || fallbackName) || sp.defaultName).slice(0, 16);
    var blob = useRecording ? rec.data : null;
    if (useRecording && !blob) return;

    if (!isNew) {
      var friend = target;
      if (!friend) return;
      friend.name = name;
      if (blob) {
        friend.hasVoice = true;
        friend.analysis = rec.analysis || null;
        friend.analysisAt = friend.analysis ? friend.analysis.measuredAt : 0;
        voiceBlobs[friend.id] = blob;
        buffers[friend.id] = null;
        idb.put(friend.id, blob).catch(function () {});
      } else {
        friend.hasVoice = false;
        friend.analysis = null;
        friend.analysisAt = 0;
        delete voiceBlobs[friend.id];
        delete buffers[friend.id];
        idb.del(friend.id).catch(function () {});
      }
      if (state.muted) setMuted(false, true);
      saveState();
      selectedId = friend.id;
      renderFriends();
      closeVerify();
      renderAnalysis();
      ensureAudio();
      armAuto();
      showToast(friend.name + ' 목소리를 새로 저장했어요.');
      setTimeout(function () {
        var board = $('#studio-board');
        if (board && board.scrollIntoView) {
          try { board.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        }
        playFriend(friend, 'manual');
      }, 80);
      return;
    }

    var addedAnalysis = blob ? (rec.analysis || null) : null;
    closeVerify();
    admitNewFriend(speciesKey, name, blob, addedAnalysis);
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
     9. 친구 더 부르기 모달 — 열 때마다 랜덤 동물 10종 중 한 마리 추첨
        · 직전에 뽑힌 동물·초원에 가장 많이 있는 동물은 가급적 피해 다양하게!
        · '다시 뽑기': 다른 동물로 즉시 전환 (이름이 기본값이면 새 동물 이름으로 자동 갱신)
        · 이름을 적고 '2.5초 녹음' 또는 '기본 소리 그대로 입장': 초원에 즉시 추가
     --------------------------------------------------------------- */
  var speciesDraw = { current: null, recent: [], prevDefault: '', opener: null };

  function pickRandomAnimal(excludeList) {
    var counts = {};
    state.friends.forEach(function (a) { counts[a.species] = (counts[a.species] || 0) + 1; });
    var ex = excludeList || [];
    var cands = ANIMAL_SPECIES.filter(function (k) { return ex.indexOf(k) < 0; });
    if (!cands.length) cands = ANIMAL_SPECIES.slice();
    // 초원에 가장 많이 있는 동물은 가급적 피하고 여러 종이 골고루 나오게!
    var maxC = 0;
    ANIMAL_SPECIES.forEach(function (k) { var c = counts[k] || 0; if (c > maxC) maxC = c; });
    if (maxC >= 1) {
      var varied = cands.filter(function (k) { return (counts[k] || 0) < maxC; });
      if (varied.length >= 4) cands = varied;
    }
    var total = 0;
    var weights = cands.map(function (k) {
      var c = counts[k] || 0;
      var w = 1 / (1 + c * c * 1.5);
      total += w;
      return w;
    });
    var r = Math.random() * total;
    for (var i = 0; i < cands.length; i++) {
      r -= weights[i];
      if (r <= 0) return cands[i];
    }
    return cands[cands.length - 1];
  }

  function showRandomAnimal(key) {
    var sp = SPECIES[key] || SPECIES.goose;
    speciesDraw.current = key;
    var nameInput = $('#species-name');
    if (nameInput) {
      var cur = nameInput.value.trim();
      if (!cur || cur === speciesDraw.prevDefault) nameInput.value = sp.defaultName;
    }
    speciesDraw.prevDefault = sp.defaultName;
    var preview = $('#species-preview');
    if (preview) preview.innerHTML = friendSvg(key);
    var banner = $('#species-banner');
    var bannerText = '짜잔! 오늘은 ' + sp.ko + josa(sp.ko, '이', '가') + ' 왔어요!';
    if (banner) banner.textContent = bannerText;
    var sound = $('#species-sound');
    if (sound) sound.textContent = '"' + sp.bubbles[0] + '" 하고 울어요';
    try {
      document.dispatchEvent(new CustomEvent('studio:draw', { detail: { species: key, ko: sp.ko, banner: bannerText } }));
    } catch (e) {}
  }

  function drawNextAnimal() {
    var key = pickRandomAnimal(speciesDraw.recent);
    showRandomAnimal(key);
    speciesDraw.recent.push(key);
    if (speciesDraw.recent.length > 2) speciesDraw.recent.shift();
    return key;
  }

  function speciesNameValue() {
    var sp = SPECIES[speciesDraw.current] || SPECIES.goose;
    var input = $('#species-name');
    return ((input && input.value.trim()) || sp.defaultName).slice(0, 16);
  }

  function initSpecies() {
    var modal = $('#species-modal');
    if (!modal) return;
    var closeBtn = $('#species-close');
    if (closeBtn) closeBtn.addEventListener('click', closeSpecies);
    $$('[data-close-species]', modal).forEach(function (el) {
      el.addEventListener('click', closeSpecies);
    });
    var reroll = $('#species-reroll-btn');
    if (reroll) reroll.addEventListener('click', function () { drawNextAnimal(); });
    var recBtn = $('#species-record-btn');
    if (recBtn) {
      recBtn.addEventListener('click', function () {
        var key = speciesDraw.current || 'duck';
        var name = speciesNameValue();
        closeSpecies();
        if (state.friends.length === 0) { openVerify({ mode: 'new', species: 'goose' }); return; }
        openVerify({ mode: 'new', species: key, name: name });
      });
    }
    var defBtn = $('#species-default-btn');
    if (defBtn) {
      defBtn.addEventListener('click', function () {
        var key = speciesDraw.current || 'duck';
        var name = speciesNameValue();
        if (state.friends.length === 0) { key = 'goose'; name = SPECIES.goose.defaultName; }
        closeSpecies();
        admitNewFriend(key, name, null, null);
      });
    }
    var nameInput = $('#species-name');
    if (nameInput) {
      nameInput.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        var d = $('#species-default-btn');
        if (d) d.click();
      });
    }
  }

  function openSpecies() {
    var modal = $('#species-modal');
    if (!modal) return;
    // 첫 친구는 내 거위 고정 — 초원이 비어 있으면 거위 목소리 확인부터!
    if (state.friends.length === 0) {
      showToast('첫 친구는 내 거위예요. 거위 목소리 확인부터 시작해 주세요!');
      var emptyBtn = $('#studio-empty-btn');
      if (emptyBtn && emptyBtn.focus) { try { emptyBtn.focus({ preventScroll: true }); } catch (e) {} }
      return;
    }
    speciesDraw.opener = document.activeElement;
    speciesDraw.prevDefault = '';
    var nameInput = $('#species-name');
    if (nameInput) nameInput.value = '';
    modal.hidden = false;
    document.body.classList.add('studio-locked');
    drawNextAnimal();
    setTimeout(function () {
      try { var rb = $('#species-reroll-btn'); if (rb) rb.focus(); } catch (e) {}
    }, 40);
  }
  function closeSpecies() {
    var modal = $('#species-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    var vModal = $('#verify-modal');
    if (!vModal || vModal.hidden) document.body.classList.remove('studio-locked');
    var op = speciesDraw.opener || speciesOpener;
    if (op && op.focus) {
      try { op.focus({ preventScroll: true }); } catch (e) {}
    }
    speciesDraw.opener = null;
    speciesOpener = null;
  }

  /* ---------------------------------------------------------------
     10. 이달의 인기 소리 랭킹 (예시 카드 · 합성 톤 미리듣기)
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
    var zone = data.zone || 'plain';
    var v = synthAnimal('goose', zone, audio.rankGain, data.tone);
    if (v) rankVoice = v;
    var cards = $$('.rank-card');
    cards.forEach(function (c, idx) {
      var on = idx === i;
      c.classList.toggle('is-playing', on);
      var b = c.querySelector('.rank-play');
      if (b) b.classList.toggle('is-playing', on);
    });
    try {
      document.dispatchEvent(new CustomEvent('studio:tone', { detail: { index: i, name: data.name } }));
    } catch (e) {}
    if (rankTimers[i]) clearTimeout(rankTimers[i]);
    var rate = zone === 'brisk' ? 1.2 : 1.0;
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
      if (avatar && !avatar.querySelector('svg')) {
        var key = avatar.dataset.friend || (RANKS[i] && RANKS[i].friend) || 'goose';
        avatar.innerHTML = friendSvg(key);
      }
      var btn = $('.rank-play', card);
      if (btn) {
        btn.addEventListener('click', function () { playRankTone(i); });
      }
    });
  }

  /* ---------------------------------------------------------------
     10-b. 합창단 만들기 (유튜브 쇼츠)
        · 공방 친구들의 녹음/합성음을 OfflineAudioContext로 도-미-솔-도 화음·리듬으로 믹싱 (약 8초)
        · 위치별 소리 효과: 원본 소리 · 경쾌하게(1.2배) · 잔향 에코
        · 합창 WAV 다운로드 · 9:16(720×1280) 캔버스 리듬 영상 MediaRecorder 다운로드
        · 유튜브 쇼츠 제목·설명·해시태그 복사
     --------------------------------------------------------------- */
  var CHOIR_START = 0.2;
  var CHOIR_STEP = 0.5;
  var CHOIR_SEC = 8.0;
  var CHOIR_ROLES = [0, 4, 7, 12, 16, 19]; // 도-미-솔-도-미-솔 (반음)
  var CHOIR_ROLE_NAMES = ['도', '미', '솔', '높은 도', '높은 미', '높은 솔'];
  var CHOIR_PATTERNS = [
    [0, 2, 4, 6, 8, 10, 12, 14],
    [0, 2, 4, 6, 8, 10, 12, 14],
    [0, 2, 4, 6, 8, 10, 12, 14],
    [0, 4, 8, 12],
    [1, 5, 9, 13],
    [3, 7, 11, 15]
  ];
  var CHOIR_DURS = [0.52, 0.52, 0.52, 1.0, 0.4, 0.4];
  var choir = { cache: null, cacheSig: '', events: [], peaks: null, images: {}, playing: null, recording: false, opener: null };

  function choirSignature() {
    return state.friends.map(function (a) { return a.id + ':' + zoneOf(a.x) + ':' + (a.hasVoice ? '1' : '0') + ':' + (a.analysisAt || 0); }).join('|');
  }

  function choirAssignments() {
    var friends = state.friends.slice(0, 12);
    var roles = [];
    if (!friends.length) return roles;
    for (var r = 0; r < 6; r++) {
      var f = friends[r % friends.length];
      roles.push({ role: r, friend: f, semis: CHOIR_ROLES[r], zone: zoneOf(f.x), steps: CHOIR_PATTERNS[r], dur: CHOIR_DURS[r] });
    }
    return roles;
  }

  function choirBuildEvents() {
    var events = [];
    choirAssignments().forEach(function (r) {
      r.steps.forEach(function (st) {
        events.push({ t: CHOIR_START + st * CHOIR_STEP, role: r.role, friendId: r.friend.id, name: r.friend.name, species: r.friend.species, zone: r.zone, semis: r.semis, dur: r.dur });
      });
    });
    events.sort(function (a, b) { return a.t - b.t; });
    return events;
  }

  function getFriendAudioBuffer(a) {
    if (voiceBlobs[a.id]) {
      return decodeAnyBlob(voiceBlobs[a.id]).then(function (b) { return b || renderSynthBuffer(a.species); });
    }
    return renderSynthBuffer(a.species);
  }

  function buildChoirBuffer() {
    var sig = choirSignature();
    if (choir.cache && choir.cacheSig === sig) { choir.events = choirBuildEvents(); return Promise.resolve(choir.cache); }
    var roles = choirAssignments();
    if (!roles.length) return Promise.resolve(null);
    var events = choirBuildEvents();
    var uniq = [];
    roles.forEach(function (r) { if (uniq.indexOf(r.friend) < 0) uniq.push(r.friend); });
    return Promise.all(uniq.map(function (f) {
      return getFriendAudioBuffer(f).then(function (b) { return { id: f.id, buf: b }; });
    })).then(function (list) {
      var bufs = {};
      list.forEach(function (x) { bufs[x.id] = x.buf; });
      var sr = 44100;
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OAC) return null;
      var ctx;
      try { ctx = new OAC(1, Math.ceil(sr * CHOIR_SEC), sr); } catch (e) { return null; }
      var master = ctx.createGain();
      master.gain.setValueAtTime(0.8, 0);
      master.gain.setValueAtTime(0.8, Math.max(0.1, CHOIR_SEC - 0.5));
      master.gain.linearRampToValueAtTime(0.0001, CHOIR_SEC - 0.02);
      if (ctx.createDynamicsCompressor) {
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;
        master.connect(comp); comp.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
      var zoneInputs = {};
      function zoneInput(zone) {
        if (zone !== 'echo') return master;
        if (zoneInputs.echo) return zoneInputs.echo;
        var input = ctx.createGain();
        var dry = ctx.createGain(); dry.gain.value = 0.85;
        var wet = ctx.createGain(); wet.gain.value = 0.42;
        var delay = ctx.createDelay(1.0); delay.delayTime.value = 0.26;
        var fb = ctx.createGain(); fb.gain.value = 0.32;
        var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2100;
        input.connect(dry); dry.connect(master);
        input.connect(delay); delay.connect(lp); lp.connect(wet); wet.connect(master);
        lp.connect(fb); fb.connect(delay);
        zoneInputs.echo = input;
        return input;
      }
      events.forEach(function (ev) {
        var srcBuf = bufs[ev.friendId];
        if (!srcBuf) return;
        var zoneRate = ev.zone === 'brisk' ? 1.2 : 1.0;
        var rate = Math.pow(2, ev.semis / 12) * zoneRate;
        var offset = 0.02;
        var srcDur = ev.dur * rate;
        if (offset + srcDur > srcBuf.duration) srcDur = Math.max(0.12, srcBuf.duration - offset);
        var realDur = srcDur / rate;
        var src = ctx.createBufferSource();
        src.buffer = srcBuf;
        src.playbackRate.value = rate;
        var g = ctx.createGain();
        var when = ev.t;
        var atk = 0.025;
        var rel = Math.min(0.1, realDur * 0.4);
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(0.45, when + atk);
        g.gain.setValueAtTime(0.45, when + Math.max(atk + 0.01, realDur - rel));
        g.gain.exponentialRampToValueAtTime(0.0001, when + realDur);
        src.connect(g); g.connect(zoneInput(ev.zone));
        try { src.start(when, offset, srcDur); } catch (e) {}
      });
      return ctx.startRendering().then(function (rendered) {
        choir.cache = rendered;
        choir.cacheSig = sig;
        choir.events = events;
        choir.peaks = computePeaks(rendered, 48);
        return rendered;
      });
    }).catch(function () { return null; });
  }

  function computePeaks(buffer, n) {
    var data = buffer.getChannelData(0);
    var len = data.length;
    var out = [];
    for (var i = 0; i < n; i++) {
      var s = Math.floor(i * len / n), e = Math.min(len, Math.floor((i + 1) * len / n));
      var peak = 0;
      for (var j = s; j < e; j += 6) { var v = data[j] < 0 ? -data[j] : data[j]; if (v > peak) peak = v; }
      out.push(Math.min(1, peak * 1.7));
    }
    return out;
  }

  function choirImage(species) {
    if (choir.images[species]) return choir.images[species];
    var img = new Image();
    try { img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(friendSvg(species)); } catch (e) {}
    choir.images[species] = img;
    return img;
  }

  function drawChoirFrame(canvas, t) {
    if (!canvas) return;
    var g = canvas.getContext('2d');
    if (!g) return;
    var W = canvas.width, H = canvas.height;
    var tc = clamp(t, 0, CHOIR_SEC);
    g.clearRect(0, 0, W, H);
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#EEF5EE');
    bg.addColorStop(0.5, '#F3F7F0');
    bg.addColorStop(1, '#E1EEF0');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // 부드러운 원 장식
    g.fillStyle = 'rgba(255, 240, 205, 0.8)'; g.beginPath(); g.arc(80, 130, 160, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(199, 226, 222, 0.42)'; g.beginPath(); g.arc(665, 330, 130, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(226, 220, 244, 0.5)'; g.beginPath(); g.arc(105, 1110, 170, 0, Math.PI * 2); g.fill();
    // 반짝이 별
    var stars = [[120, 300, 12], [610, 190, 9], [560, 480, 7], [90, 620, 8], [640, 780, 10], [70, 900, 7], [590, 960, 8], [420, 130, 6]];
    for (var s = 0; s < stars.length; s++) {
      var tw = 0.35 + 0.55 * Math.abs(Math.sin(tc * 2.2 + s * 1.3));
      g.fillStyle = s % 2 ? 'rgba(233, 200, 106, ' + tw.toFixed(2) + ')' : 'rgba(185, 169, 228, ' + tw.toFixed(2) + ')';
      g.beginPath(); g.arc(stars[s][0], stars[s][1], stars[s][2], 0, Math.PI * 2); g.fill();
    }
    // 타이틀
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#1B4D5C';
    g.font = '800 64px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    g.fillText('이음선 소리 합창단', W / 2, 172);
    g.fillStyle = '#50646C';
    g.font = '700 28px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    g.fillText('내 목소리로 만든 AI 통화 합창', W / 2, 222);

    // 참여 친구
    var roles = choirAssignments();
    var people = [];
    roles.forEach(function (r) { if (!people.some(function (p) { return p.id === r.friend.id; })) people.push(r.friend); });
    var events = choir.events || [];
    var n = people.length;
    var cols = n > 3 ? Math.ceil(n / 2) : n;
    var rows = n > 3 ? 2 : 1;
    for (var i = 0; i < n; i++) {
      var p = people[i];
      var row = Math.floor(i / cols);
      var col = i % cols;
      var rowCount = rows === 1 ? n : (row === 0 ? cols : n - cols);
      var spacing = Math.min(230, W / (Math.max(1, rowCount) + 0.5));
      var cx = W / 2 + (col - (rowCount - 1) / 2) * spacing;
      var cy = rows === 1 ? 540 : (row === 0 ? 450 : 700);
      // 리듬 바운스
      var bounce = 0;
      var glow = 0;
      for (var e = 0; e < events.length; e++) {
        var ev = events[e];
        if (ev.friendId !== p.id) continue;
        var k = (tc - ev.t) / (ev.dur + 0.14);
        if (k >= 0 && k <= 1) {
          var b = Math.sin(Math.PI * k);
          if (b > bounce) bounce = b;
          if (b > glow) glow = b;
        }
      }
      var r = 104 + bounce * 10;
      var yy = cy - bounce * 26;
      g.save();
      g.fillStyle = 'rgba(255, 255, 255, ' + (0.72 + glow * 0.25).toFixed(2) + ')';
      g.beginPath(); g.arc(cx, yy - 6, r + 10 + glow * 10, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(27, 77, 92, ' + (0.16 + glow * 0.35).toFixed(2) + ')';
      g.lineWidth = 4;
      g.stroke();
      var img = choirImage(p.species);
      if (img && img.complete && img.naturalWidth) {
        var size = 208;
        g.drawImage(img, cx - size / 2, yy - size / 2 - 6, size, size);
      }
      g.restore();
      // 이름표
      g.font = '800 26px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
      var nm = p.name.length > 9 ? p.name.slice(0, 9) + '…' : p.name;
      var tw2 = g.measureText(nm).width + 34;
      g.fillStyle = 'rgba(255, 255, 255, 0.92)';
      var pillY = yy + r - 4;
      g.beginPath();
      if (g.roundRect) g.roundRect(cx - tw2 / 2, pillY, tw2, 42, 21);
      else g.rect(cx - tw2 / 2, pillY, tw2, 42);
      g.fill();
      g.fillStyle = '#17252B';
      g.textBaseline = 'middle';
      g.fillText(nm, cx, pillY + 22);
      g.textBaseline = 'alphabetic';
    }

    // 파형
    var peaks = choir.peaks;
    var bars = 44;
    var barW = 9, gap = 5;
    var startX = (W - (bars * (barW + gap) - gap)) / 2;
    var baseY = 1030;
    var shift = Math.floor(tc * 11);
    for (var bi = 0; bi < bars; bi++) {
      var amp;
      if (peaks && peaks.length) {
        amp = peaks[(bi + shift) % peaks.length];
      } else {
        amp = 0.25 + 0.25 * Math.abs(Math.sin(tc * 6 + bi * 0.6));
      }
      var beatPulse = 0.85 + 0.15 * Math.abs(Math.cos((tc - CHOIR_START) / CHOIR_STEP * Math.PI));
      var bh = 10 + amp * beatPulse * 112;
      g.fillStyle = bi % 3 === 0 ? 'rgba(216, 111, 69, 0.8)' : 'rgba(70, 125, 108, 0.78)';
      g.beginPath();
      if (g.roundRect) g.roundRect(startX + bi * (barW + gap), baseY - bh / 2, barW, bh, barW / 2);
      else g.rect(startX + bi * (barW + gap), baseY - bh / 2, barW, bh);
      g.fill();
    }

    // 진행 막대
    var px0 = 60, px1 = W - 60, py = 1122;
    g.fillStyle = 'rgba(27, 77, 92, 0.14)';
    g.beginPath();
    if (g.roundRect) g.roundRect(px0, py, px1 - px0, 10, 5); else g.rect(px0, py, px1 - px0, 10);
    g.fill();
    g.fillStyle = '#D86F45';
    g.beginPath();
    if (g.roundRect) g.roundRect(px0, py, (px1 - px0) * clamp(tc / CHOIR_SEC, 0, 1), 10, 5); else g.rect(px0, py, (px1 - px0) * clamp(tc / CHOIR_SEC, 0, 1), 10);
    g.fill();

    // 꼬리말
    g.fillStyle = '#1B4D5C';
    g.font = '800 30px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    g.fillText('이음선 · ieumseon.github.io', W / 2, 1206);
    g.fillStyle = '#50646C';
    g.font = '600 22px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    g.fillText('#이음선 #소리합창단 #AI목소리 #Shorts', W / 2, 1246);
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    try { link.click(); } catch (e) {}
    setTimeout(function () {
      try { URL.revokeObjectURL(url); } catch (e) {}
      if (link.parentNode) link.parentNode.removeChild(link);
    }, 2000);
  }

  function choirMeta() {
    var title = '이음선 소리 합창단 · 내 목소리로 만든 AI 전화 상담 합창 #Shorts';
    var desc = [
      '내 목소리를 녹음해서 만든 소리 공방 합창단이에요.',
      '거위와 친구들의 목소리를 도-미-솔-도 화음과 리듬으로 섞어 짧은 합창 쇼츠를 만들었어요.',
      '이음선은 사장님 목소리로 070 AI 전화 상담을 받아 주는 서비스예요. 목소리 분석 리포트와 합창단은 https://ieumseon.github.io 에서 바로 체험할 수 있어요.'
    ].join('\n');
    var tags = '#이음선 #소리합창단 #AI목소리 #AI전화상담 #쇼츠 #Shorts';
    return { title: title, desc: desc, tags: tags, full: '제목: ' + title + '\n\n설명:\n' + desc + '\n\n' + tags };
  }

  function fillChoirMembers() {
    var roles = choirAssignments();
    var el = $('#choir-members');
    if (!el) return;
    var seen = {};
    var parts = [];
    roles.forEach(function (r) {
      var key = r.friend.id + ':' + r.role;
      if (seen[key]) return;
      seen[key] = 1;
      var sp = SPECIES[r.friend.species] || SPECIES.goose;
      parts.push(r.friend.name + '(' + sp.ko + ' · ' + CHOIR_ROLE_NAMES[r.role] + ' · ' + ZONES[r.zone].name + ')');
    });
    el.textContent = '참여 ' + roles.length + '개 화음 역할 · ' + parts.join(' / ');
  }

  function fillChoirMeta() {
    var ta = $('#choir-meta-text');
    if (ta) ta.value = choirMeta().full;
  }

  function copyChoirMeta() {
    var ta = $('#choir-meta-text');
    var text = ta ? ta.value : '';
    if (!text) fillChoirMeta();
    text = ta ? ta.value : '';
    function ok() { showToast('쇼츠 제목·설명·해시태그를 복사했어요. 유튜브에 붙여 넣어 보세요.'); }
    function fallback() {
      try {
        ta.focus(); ta.select();
        var done = document.execCommand('copy');
        if (done) ok(); else showToast('복사가 막혔어요. 아래 칸을 길게 눌러 직접 복사해 주세요.');
      } catch (e) { showToast('복사가 막혔어요. 아래 칸을 길게 눌러 직접 복사해 주세요.'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok).catch(fallback);
    } else fallback();
  }

  function stopChoirPlay(quiet) {
    var p = choir.playing;
    choir.playing = null;
    if (p) {
      try { p.src.onended = null; p.src.stop(); } catch (e) {}
      try { p.src.disconnect(); } catch (e) {}
      try { p.gain.disconnect(); } catch (e) {}
    }
    var btn = $('#choir-play-btn');
    if (btn) btn.textContent = '합창 미리듣기';
    if (!quiet) drawChoirFrame($('#choir-canvas'), 0);
  }

  function toggleChoirPlay() {
    if (choir.playing) { stopChoirPlay(false); return; }
    if (state.muted) { showToast('소리를 꺼 두었어요. 소리 켜기를 누르면 합창이 들려요.'); return; }
    var status = $('#choir-status');
    if (status) status.textContent = '합창을 도-미-솔-도 화음으로 믹싱하고 있어요...';
    buildChoirBuffer().then(function (buf) {
      if (!buf) { showToast('합창을 만들지 못했어요.'); if (status) status.textContent = '합창을 만들지 못했어요. 다시 눌러 주세요.'; return; }
      var ctx = ensureAudio();
      if (!ctx) return;
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var gain = ctx.createGain();
      gain.gain.value = 0.95;
      src.connect(gain); gain.connect(audio.master);
      var started = ctx.currentTime;
      var handle = { src: src, gain: gain };
      choir.playing = handle;
      var btn = $('#choir-play-btn');
      if (btn) btn.textContent = '합창 멈추기';
      if (status) status.textContent = '합창 재생 중 · 약 ' + CHOIR_SEC + '초 (도-미-솔-도 화음 · 구역 효과 적용)';
      src.onended = function () { if (choir.playing === handle) stopChoirPlay(true); };
      try { src.start(); } catch (e) { stopChoirPlay(false); return; }
      var canvas = $('#choir-canvas');
      function tick() {
        if (choir.playing !== handle) return;
        var t = ctx.currentTime - started;
        drawChoirFrame(canvas, t);
        if (t < CHOIR_SEC + 0.2) requestAnimationFrame(tick);
      }
      tick();
      try { document.dispatchEvent(new CustomEvent('studio:choirPlay', { detail: { seconds: CHOIR_SEC } })); } catch (e) {}
    });
  }

  function downloadChoirWav() {
    var btn = $('#choir-wav-btn');
    if (btn) btn.disabled = true;
    var status = $('#choir-status');
    buildChoirBuffer().then(function (buf) {
      if (btn) btn.disabled = false;
      if (!buf) { showToast('합창을 만들지 못했어요.'); return; }
      var wav = encodeWav(buf);
      downloadBlob(wav, 'ieumseon-choir.wav');
      if (status) status.textContent = '합창 WAV(' + Math.round(wav.size / 1024) + 'KB · 약 ' + CHOIR_SEC + '초)를 저장했어요.';
      showToast('합창 WAV 파일을 저장했어요.');
      try { document.dispatchEvent(new CustomEvent('studio:choirWav', { detail: { bytes: wav.size, seconds: CHOIR_SEC } })); } catch (e) {}
    }).catch(function () { if (btn) btn.disabled = false; showToast('합창을 만들지 못했어요.'); });
  }

  function pickVideoMime() {
    if (!window.MediaRecorder) return '';
    var list = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    for (var i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }

  function recordChoirVideo() {
    if (choir.recording) return;
    if (!state.friends.length) { showToast('먼저 거위 목소리를 확인해 주세요.'); return; }
    var btn = $('#choir-video-btn');
    var status = $('#choir-status');
    var canvas = $('#choir-canvas');
    if (!canvas || typeof canvas.captureStream !== 'function' || !window.MediaRecorder) {
      if (status) status.textContent = '이 브라우저에서는 영상 녹화를 지원하지 않아요. 합창 WAV를 저장해 다른 편집 앱에서 영상으로 만들어 보세요.';
      showToast('이 브라우저에서는 쇼츠 영상 녹화를 지원하지 않아요.');
      return;
    }
    choir.recording = true;
    if (btn) btn.disabled = true;
    if (status) status.textContent = '합창 음원을 준비하고 있어요...';
    buildChoirBuffer().then(function (buf) {
      if (!buf) throw new Error('no buffer');
      var ctx = ensureAudio();
      if (!ctx) throw new Error('no audio');
      var mime = pickVideoMime();
      var stream = canvas.captureStream(30);
      var dest = ctx.createMediaStreamDestination();
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var gain = ctx.createGain();
      gain.gain.value = 0.95;
      src.connect(gain); gain.connect(dest);
      gain.connect(ctx.destination);
      var aTracks = dest.stream.getAudioTracks();
      if (aTracks.length) stream.addTrack(aTracks[0]);
      var rec;
      try { rec = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2600000 }) : new MediaRecorder(stream); }
      catch (e) {
        try { rec = new MediaRecorder(stream); } catch (e2) { throw new Error('recorder'); }
      }
      var chunks = [];
      rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      rec.onstop = function () {
        try { src.onended = null; src.stop(); } catch (e) {}
        try { gain.disconnect(); } catch (e) {}
        try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
        choir.recording = false;
        if (btn) btn.disabled = false;
        var type = rec.mimeType || mime || 'video/webm';
        var ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
        var blob = new Blob(chunks, { type: type });
        if (!blob.size) {
          if (status) status.textContent = '영상 만들기에 실패했어요. 다시 눌러 주세요.';
          showToast('쇼츠 영상을 만들지 못했어요. 다시 눌러 주세요.');
          return;
        }
        downloadBlob(blob, 'ieumseon-choir-shorts.' + ext);
        if (status) status.textContent = '합창 쇼츠 영상(' + ext.toUpperCase() + ', 약 ' + (CHOIR_SEC + 0.3).toFixed(1) + '초 · 720×1280)을 저장했어요. 유튜브에 올려 보세요!';
        showToast('합창 쇼츠 영상을 저장했어요.');
        try { document.dispatchEvent(new CustomEvent('studio:choirVideo', { detail: { bytes: blob.size, type: type, ext: ext } })); } catch (e) {}
        drawChoirFrame(canvas, 0);
      };
      var started = ctx.currentTime + 0.08;
      rec.start();
      src.start(started);
      if (status) status.textContent = '합창 쇼츠 영상(약 ' + (CHOIR_SEC + 0.3).toFixed(1) + '초)을 녹화하고 있어요... 소리를 끄지 마세요.';
      function tick() {
        if (!choir.recording) return;
        var t = Math.max(0, ctx.currentTime - started);
        drawChoirFrame(canvas, t);
        if (t >= CHOIR_SEC + 0.35) {
          try { rec.stop(); } catch (e) {}
          return;
        }
        requestAnimationFrame(tick);
      }
      tick();
    }).catch(function () {
      choir.recording = false;
      if (btn) btn.disabled = false;
      if (status) status.textContent = '이 브라우저에서는 영상 녹화를 지원하지 않아요. 합창 WAV를 저장해 다른 편집 앱에서 영상으로 만들어 보세요.';
      showToast('쇼츠 영상을 만들지 못했어요. 합창 WAV를 저장해 보세요.');
    });
  }

  function openChoir() {
    var modal = $('#choir-modal');
    if (!modal) return;
    if (!state.friends.length) { showToast('먼저 거위 목소리를 확인해 주세요.'); return; }
    choir.opener = document.activeElement;
    choir.events = choirBuildEvents();
    modal.hidden = false;
    document.body.classList.add('studio-locked');
    fillChoirMembers();
    fillChoirMeta();
    var roles = choirAssignments();
    roles.forEach(function (r) { choirImage(r.friend.species); });
    drawChoirFrame($('#choir-canvas'), 0);
    var status = $('#choir-status');
    if (status) status.textContent = '합창 미리듣기를 누르면 도-미-솔-도 화음으로 섞은 합창이 바로 재생돼요.';
    buildChoirBuffer().then(function (buf) {
      if (buf && !modal.hidden) drawChoirFrame($('#choir-canvas'), 0);
    });
    var first = $('#choir-play-btn');
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 40);
  }

  function closeChoir() {
    var modal = $('#choir-modal');
    if (!modal || modal.hidden) return;
    stopChoirPlay(true);
    modal.hidden = true;
    var v = $('#verify-modal');
    var s = $('#species-modal');
    if ((!v || v.hidden) && (!s || s.hidden)) document.body.classList.remove('studio-locked');
    if (choir.opener && choir.opener.focus) { try { choir.opener.focus({ preventScroll: true }); } catch (e) {} }
    choir.opener = null;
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
    var section = $('#studio');
    if (!section) return;

    loadState();
    var idbLoads = state.friends.map(function (a) {
      return idb.get(a.id).then(function (blob) {
        if (blob && typeof Blob !== 'undefined' && blob instanceof Blob) {
          voiceBlobs[a.id] = blob;
          delete buffers[a.id];
        } else if (a.hasVoice) {
          a.hasVoice = false;
          a.analysis = null;
          a.analysisAt = 0;
          saveState();
          updateChrome();
        }
      }).catch(function () {});
    });

    initVerify();
    initSpecies();
    initRanking();
    renderFriends();
    renderAnalysis();
    if (idbLoads.length) {
      Promise.all(idbLoads).then(function () { renderAnalysis(); });
    }

    bindClick('#hero-verify-btn', function () { openVerify({ mode: 'new', species: 'goose' }); });
    bindClick('#studio-start-btn', function () { openVerify({ mode: 'new', species: 'goose' }); });
    bindClick('#studio-empty-btn', function () { openVerify({ mode: 'new', species: 'goose' }); });
    bindClick('#studio-add-btn', openSpecies);
    bindClick('#studio-choir-btn', openChoir);
    bindClick('#choir-close', closeChoir);
    $$('[data-close-choir]').forEach(function (el) { el.addEventListener('click', closeChoir); });
    bindClick('#choir-play-btn', toggleChoirPlay);
    bindClick('#choir-wav-btn', downloadChoirWav);
    bindClick('#choir-video-btn', recordChoirVideo);
    bindClick('#choir-copy-btn', copyChoirMeta);
    bindClick('#studio-mute', function () { setMuted(!state.muted); });
    bindClick('#analysis-wav-btn', downloadVoiceWav);
    bindClick('#analysis-apply-btn', applyWithVoice);
    var consent = $('#f-consent');
    if (consent) {
      consent.addEventListener('change', function () {
        var row = $('#f-consent-row');
        if (row && consent.checked) row.classList.remove('is-highlight');
      });
    }
    bindClick('#studio-rerecord-btn', function () {
      var a = findFriend(selectedId);
      if (a) openVerify({ mode: 'rerecord', species: a.species, friendId: a.id });
    });
    armConfirm($('#studio-delete-btn'), '정말 치울까요?', deleteSelected);
    armConfirm($('#studio-reset-btn'), '정말 초기화할까요?', resetStudio);

    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var vModal = $('#verify-modal');
      var sModal = $('#species-modal');
      var cModal = $('#choir-modal');
      if (vModal && !vModal.hidden) closeVerify();
      else if (sModal && !sModal.hidden) closeSpecies();
      else if (cModal && !cModal.hidden) closeChoir();
    });

    var stage = $('#studio-stage');
    if (stage) stage.addEventListener('pointerdown', function () { ensureAudio(); }, { passive: true });

    // 자율 배회 시작 · prefers-reduced-motion 존중
    try {
      var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      wander.reduce = !!(mq && mq.matches);
      if (mq) {
        var onMq = function (ev) {
          wander.reduce = !!ev.matches;
          Object.keys(motion).forEach(function (id) { holdMotion(motion[id]); });
          if (stage) stage.dataset.wandering = wander.reduce ? 'off' : 'on';
        };
        if (mq.addEventListener) mq.addEventListener('change', onMq);
        else if (mq.addListener) mq.addListener(onMq);
      }
    } catch (e) { wander.reduce = false; }
    startWander();
    window.addEventListener('resize', function () { refreshMotionRects(false); }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
