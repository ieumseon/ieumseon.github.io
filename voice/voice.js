/* 이음선 (ieumseon) — v9 내 목소리 AI 등록 (/voice/)
 * 1) 인증 문장 녹음(MediaRecorder) 또는 파일 업로드 → 브라우저 음질 검사
 * 2) 법적 안전 3단계 분리 동의 + 전자 확인서(계약 원문 + 서명 시각 + 버전의 SHA-256 해시)
 * 3) Worker POST /api/applications 로 접수(desired_voice: "내 목소리(AI등록)") + 사본 다운로드
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var pageLoadedAt = Date.now();
  var CONTRACT_VERSION = 'v1.0-20261229';
  var MAX_BYTES = 2 * 1024 * 1024;
  var MIN_SEC = 10;
  var MAX_SEC = 30;
  var DEFAULT_REC_NOTE = '마이크 권한을 허용하면 바로 녹음할 수 있어요. 10초가 지나면 끝낼 수 있고, 30초가 되면 자동으로 멈춰요.';

  /* -----------------------------------------------------------------
   * 0. 상태
   * ----------------------------------------------------------------- */
  var state = {
    challenge: { template: 0, code: '0000' },
    challengeText: '',
    audio: null,      // { blob, url, source, ext, mime, fileName, bytes, durationSec }
    quality: null,    // { pass, score, durationSec, rmsDb, clippingPct, silencePct, reasons }
    step1Done: false,
    signedAt: null,
    hashHex: null,
    contractText: '',
    submitResult: null,
    lastSummary: ''
  };

  var step1El = $('#step1');
  var step2El = $('#step2');
  var step3El = $('#step3');
  var doneEl = $('#voice-done');
  var badge1 = $('#badge1');
  var badge2 = $('#badge2');
  var badge3 = $('#badge3');
  var step1Error = $('#step1-error');
  var step2Error = $('#step2-error');
  var step3Error = $('#step3-error');
  var qualityEl = $('#quality');
  var clipBox = $('#clip-box');
  var clipAudio = $('#clip-audio');
  var clipMeta = $('#clip-meta');
  var recNote = $('#rec-note');
  var meterFill = $('#meter-fill');
  var meterDb = $('#meter-db');
  var recElapsed = $('#rec-elapsed');
  var recStateEl = $('#rec-state');
  var voiceFile = $('#voice-file');
  var captchaName = $('#captcha-name');
  var legalNameEl = $('#v-name');
  var phoneEl = $('#v-phone');
  var publicNameEl = $('#v-public');
  var cService = $('#c-service');
  var cAi = $('#c-ai');
  var cShare = $('#c-share');
  var cPledge = $('#c-pledge');
  var cWithdraw = $('#c-withdraw');
  var eSign = $('#e-sign');
  var captchaRead = $('#captcha-read');
  var contractTextEl = $('#contract-text');
  var submitBtn = $('#voice-submit');

  function showError(el, message) {
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function cleanName(v) {
    return String(v == null ? '' : v).replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localStamp(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function scrollToEl(el) {
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { el.scrollIntoView(); }
  }

  /* -----------------------------------------------------------------
   * 1. SHA-256 (crypto.subtle 우선 · 없으면 순수 JS 폴백)
   * ----------------------------------------------------------------- */
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256FallbackHex(bytes) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var len = bytes.length;
    var total = (((len + 9) + 63) >> 6) << 6;
    var msg = new Uint8Array(total);
    msg.set(bytes);
    msg[len] = 0x80;
    var dv = new DataView(msg.buffer);
    var bitLen = len * 8;
    dv.setUint32(total - 4, bitLen >>> 0, false);
    dv.setUint32(total - 8, Math.floor(bitLen / 4294967296), false);
    var w = new Uint32Array(64);
    for (var off = 0; off < total; off += 64) {
      var i;
      for (i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var j = 0; j < 64; j++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var out = '';
    for (var k = 0; k < 8; k++) out += ('00000000' + H[k].toString(16)).slice(-8);
    return out;
  }
  function bytesToHex(arr) {
    var s = '';
    for (var i = 0; i < arr.length; i++) s += ('0' + arr[i].toString(16)).slice(-2);
    return s;
  }
  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var escaped = unescape(encodeURIComponent(str));
    var out = new Uint8Array(escaped.length);
    for (var i = 0; i < escaped.length; i++) out[i] = escaped.charCodeAt(i);
    return out;
  }
  function sha256Hex(str) {
    var bytes = utf8Bytes(str);
    try {
      if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
        return window.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
          return bytesToHex(new Uint8Array(buf));
        }, function () { return sha256FallbackHex(bytes); });
      }
    } catch (e) { /* 폴백으로 */ }
    return Promise.resolve(sha256FallbackHex(bytes));
  }

  /* -----------------------------------------------------------------
   * 2. 인증 문장 (이름 포함 + 매번 랜덤 인증 번호)
   * ----------------------------------------------------------------- */
  function buildChallengeText(name, tpl, code) {
    var d = new Date();
    var dateStr = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    var core = '나는 ' + name + ' 본인이며, 이음선 AI 음성 생성 및 상담 안내 활용에 직접 동의합니다.';
    if (tpl === 1) return '인증 번호 ' + code + '. ' + core;
    if (tpl === 2) return '오늘은 ' + dateStr + '입니다. ' + core + ' 인증 번호 ' + code + '.';
    return core + ' 인증 번호 ' + code + '.';
  }

  function currentChallengeName() {
    var typed = cleanName(captchaName ? captchaName.value : '');
    return typed || '이음선 회원';
  }

  function refreshChallengeText() {
    var next = buildChallengeText(currentChallengeName(), state.challenge.template, state.challenge.code);
    if (next === state.challengeText) return;
    state.challengeText = next;
    var el = $('#challenge-text');
    if (el) el.textContent = '“' + next + '”';
    if (state.audio) {
      resetStep1Audio('인증 문장이 바뀌었어요. 새 문장으로 다시 녹음하거나 파일을 올려 주세요.');
    }
    var wasSigned = !!(eSign && eSign.checked);
    invalidateSignature();
    if (wasSigned) showError(step2Error, '내용이 바뀌어 전자 서명을 다시 확인해야 해요. 아래 전자 서명에 다시 체크해 주세요.');
    renderContractPreview();
    updateAll();
  }

  function rerollChallenge() {
    var next = Math.floor(Math.random() * 3);
    if (next === state.challenge.template) next = (next + 1) % 3;
    state.challenge.template = next;
    state.challenge.code = String(Math.floor(1000 + Math.random() * 9000));
    refreshChallengeText();
  }

  if ($('#challenge-reroll')) $('#challenge-reroll').addEventListener('click', rerollChallenge);

  /* 이름 입력 두 칸(1단계 인증 문장 / 2단계 실명·예명) 동기화 */
  var syncingName = false;
  function syncNameFrom(src, dst) {
    if (syncingName) return;
    syncingName = true;
    dst.value = src.value.slice(0, 30);
    syncingName = false;
    refreshChallengeText();
  }
  if (captchaName) {
    captchaName.addEventListener('input', function () { syncNameFrom(captchaName, legalNameEl); });
  }
  if (legalNameEl) {
    legalNameEl.addEventListener('input', function () {
      var wasSigned = !!(eSign && eSign.checked);
      syncNameFrom(legalNameEl, captchaName);
      showError(step2Error, '');
      if (wasSigned) {
        invalidateSignature();
        showError(step2Error, '내용이 바뀌어 전자 서명을 다시 확인해야 해요. 아래 전자 서명에 다시 체크해 주세요.');
      }
      renderContractPreview();
      updateAll();
    });
  }

  /* -----------------------------------------------------------------
   * 3. 녹음 (MediaRecorder + 실시간 음량 게이지·타이머)
   * ----------------------------------------------------------------- */
  var rec = { mr: null, stream: null, audioCtx: null, analyser: null, raf: 0, timer: 0, startedAt: 0, elapsedMs: 0, chunks: [], mime: '', active: false, pendingStop: false };

  function setRecState(text, cls) {
    if (!recStateEl) return;
    recStateEl.textContent = text;
    recStateEl.className = 'rec-state' + (cls ? ' ' + cls : '');
  }
  function fmtSec(ms) {
    return (Math.max(0, ms) / 1000).toFixed(1);
  }

  function pickMime() {
    if (!window.MediaRecorder || typeof window.MediaRecorder.isTypeSupported !== 'function') return '';
    var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < list.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) { /* 무시 */ }
    }
    return '';
  }

  function cleanupStream() {
    try { if (rec.stream) rec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* 무시 */ }
    rec.stream = null;
    try { if (rec.audioCtx && typeof rec.audioCtx.close === 'function') rec.audioCtx.close(); } catch (e) { /* 무시 */ }
    rec.audioCtx = null;
    rec.analyser = null;
  }

  function updateTimer() {
    if (!rec.active) return;
    var ms = performance.now() - rec.startedAt;
    if (ms >= MAX_SEC * 1000) {
      if (recElapsed) recElapsed.textContent = fmtSec(MAX_SEC * 1000);
      stopRecording();
      return;
    }
    if (recElapsed) recElapsed.textContent = fmtSec(ms);
  }

  function startMeterLoop() {
    if (!rec.analyser || !window.requestAnimationFrame) return;
    var buf = new Uint8Array(rec.analyser.fftSize);
    var lastText = 0;
    function tick(now) {
      if (!rec.active || !rec.analyser) return;
      rec.analyser.getByteTimeDomainData(buf);
      var sum = 0;
      for (var i = 0; i < buf.length; i++) {
        var v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      var rms = Math.sqrt(sum / buf.length);
      var db = rms > 0 ? 20 * Math.log10(rms) : -100;
      var pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
      if (meterFill) meterFill.style.width = pct.toFixed(1) + '%';
      if (now - lastText > 90) {
        lastText = now;
        if (meterDb) meterDb.textContent = db <= -59 ? '– dB' : Math.round(db) + ' dB';
      }
      rec.raf = window.requestAnimationFrame(tick);
    }
    rec.raf = window.requestAnimationFrame(tick);
  }

  function startRecording() {
    showError(step1Error, '');
    if (rec.active) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || !window.MediaRecorder) {
      showError(step1Error, '이 브라우저에서는 마이크 녹음을 바로 쓸 수 없어요. 파일 올리기로 진행해 주세요.');
      return;
    }
    $('#rec-start').disabled = true;
    setRecState('마이크 연결 중…', '');
    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    }).then(function (stream) {
      rec.stream = stream;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        rec.audioCtx = new AC();
        var src = rec.audioCtx.createMediaStreamSource(stream);
        rec.analyser = rec.audioCtx.createAnalyser();
        rec.analyser.fftSize = 2048;
        rec.analyser.smoothingTimeConstant = 0.6;
        src.connect(rec.analyser);
      } catch (e) { /* 음량 게이지는 선택 기능 */ }

      rec.mime = pickMime();
      try {
        rec.mr = rec.mime
          ? new window.MediaRecorder(stream, { mimeType: rec.mime, audioBitsPerSecond: 96000 })
          : new window.MediaRecorder(stream);
      } catch (e2) {
        try { rec.mr = new window.MediaRecorder(stream); rec.mime = ''; } catch (e3) {
          cleanupStream();
          $('#rec-start').disabled = false;
          setRecState('녹음 전', '');
          showError(step1Error, '녹음을 시작하지 못했어요. 파일 올리기로 진행해 주세요.');
          return;
        }
      }

      rec.chunks = [];
      rec.mr.ondataavailable = function (ev) {
        if (ev.data && ev.data.size) rec.chunks.push(ev.data);
      };
      rec.mr.onerror = function () { /* onstop 또는 아래 안전장치에서 처리 */ };
      rec.mr.onstop = handleRecorderStop;
      try {
        rec.mr.start(250);
      } catch (e4) {
        cleanupStream();
        $('#rec-start').disabled = false;
        setRecState('녹음 전', '');
        showError(step1Error, '녹음을 시작하지 못했어요. 파일 올리기로 진행해 주세요.');
        return;
      }

      rec.active = true;
      rec.startedAt = performance.now();
      $('#rec-start').disabled = true;
      $('#rec-start').textContent = '● 녹음 중…';
      $('#rec-stop').disabled = false;
      if (recElapsed) recElapsed.textContent = '00.0';
      setRecState('녹음 중', 'is-rec');
      if (recNote) recNote.textContent = '인증 문장을 또박또박 이어서 읽어 주세요. 10초가 지나면 끝낼 수 있어요.';
      rec.timer = setInterval(updateTimer, 100);
      startMeterLoop();
    }).catch(function (e) {
      $('#rec-start').disabled = false;
      setRecState('녹음 전', '');
      var nm = e && e.name ? e.name : '';
      var msg = '마이크를 켜지 못했어요. 파일 올리기로 진행할 수 있어요.';
      if (nm === 'NotAllowedError' || nm === 'SecurityError') msg = '마이크 권한이 필요해요. 브라우저 주소창의 마이크 권한을 허용한 뒤 다시 눌러 주세요.';
      else if (nm === 'NotFoundError' || nm === 'DevicesNotFoundError') msg = '마이크를 찾을 수 없어요. 파일 올리기로 진행할 수 있어요.';
      else if (nm === 'NotReadableError') msg = '다른 앱이 마이크를 쓰고 있어요. 잠시 뒤 다시 시도해 주세요.';
      showError(step1Error, msg);
    });
  }

  function stopRecording() {
    if (!rec.active || !rec.mr) return;
    rec.active = false;
    rec.elapsedMs = Math.min(MAX_SEC * 1000, performance.now() - rec.startedAt);
    if (recElapsed) recElapsed.textContent = fmtSec(rec.elapsedMs);
    if (rec.timer) { clearInterval(rec.timer); rec.timer = 0; }
    if (rec.raf) { cancelAnimationFrame(rec.raf); rec.raf = 0; }
    if (meterFill) meterFill.style.width = '0%';
    if (meterDb) meterDb.textContent = '– dB';
    $('#rec-stop').disabled = true;
    $('#rec-start').textContent = '● 다시 녹음';
    setRecState('검사 중…', '');
    rec.pendingStop = true;
    try {
      rec.mr.stop();
    } catch (e) {
      handleRecorderStop();
      return;
    }
    setTimeout(function () { if (rec.pendingStop) handleRecorderStop(); }, 1500);
  }

  function handleRecorderStop() {
    if (!rec.pendingStop) return;
    rec.pendingStop = false;
    cleanupStream();
    var mime = (rec.mime || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    var blob = new Blob(rec.chunks, { type: mime });
    rec.chunks = [];
    rec.mr = null;
    $('#rec-start').disabled = false;
    if (!blob.size) {
      setRecState('녹음 전', '');
      $('#rec-start').textContent = '● 녹음 시작';
      showError(step1Error, '녹음이 비어 있어요. 다시 시도해 주세요.');
      return;
    }
    var ext = mime === 'audio/mp4' ? 'm4a' : (mime === 'audio/ogg' ? 'ogg' : 'webm');
    loadAudioBlob(blob, { source: 'recording', ext: ext, mime: mime, fileName: 'voice-recording.' + ext });
  }

  function abortRecording() {
    if (rec.timer) { clearInterval(rec.timer); rec.timer = 0; }
    if (rec.raf) { cancelAnimationFrame(rec.raf); rec.raf = 0; }
    rec.active = false;
    rec.pendingStop = false;
    try { if (rec.mr && rec.mr.state !== 'inactive') rec.mr.stop(); } catch (e) { /* 무시 */ }
    rec.mr = null;
    rec.chunks = [];
    cleanupStream();
    if ($('#rec-start')) { $('#rec-start').disabled = false; $('#rec-start').textContent = '● 녹음 시작'; }
    if ($('#rec-stop')) $('#rec-stop').disabled = true;
    if (meterFill) meterFill.style.width = '0%';
    if (meterDb) meterDb.textContent = '– dB';
    if (recElapsed) recElapsed.textContent = '00.0';
    setRecState('녹음 전', '');
  }

  $('#rec-start').addEventListener('click', startRecording);
  $('#rec-stop').addEventListener('click', stopRecording);

  /* -----------------------------------------------------------------
   * 4. 파일 업로드 (WAV/MP3/M4A/WebM · 2MB 이하)
   * ----------------------------------------------------------------- */
  var UPLOAD_EXTS = { wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', webm: 'audio/webm' };

  voiceFile.addEventListener('change', function () {
    showError(step1Error, '');
    var file = voiceFile.files && voiceFile.files[0];
    var info = $('#voice-file-info');
    if (info) { info.hidden = true; info.textContent = ''; }
    if (!file) return;
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!UPLOAD_EXTS[ext]) {
      showError(step1Error, 'WAV · MP3 · M4A · WebM 파일만 올릴 수 있어요.');
      voiceFile.value = '';
      return;
    }
    if (file.size > MAX_BYTES) {
      showError(step1Error, '파일이 2MB를 넘어요(' + (file.size / 1048576).toFixed(2) + 'MB). 10~30초 · 2MB 이하로 올려 주세요.');
      voiceFile.value = '';
      return;
    }
    if (info) {
      info.hidden = false;
      info.textContent = '파일 확인 중… ' + file.name + ' · ' + Math.max(1, Math.round(file.size / 1024)) + 'KB';
    }
    loadAudioBlob(file, { source: 'upload', ext: ext, mime: file.type || UPLOAD_EXTS[ext], fileName: file.name }).then(function (ok) {
      if (!info) return;
      if (ok) info.textContent = '올린 파일: ' + file.name + ' · ' + Math.max(1, Math.round(file.size / 1024)) + 'KB';
      else info.hidden = true;
    });
  });

  /* -----------------------------------------------------------------
   * 5. 음성 해독 · 음질 검사
   * ----------------------------------------------------------------- */
  function analyzeBuffer(buf) {
    var sr = buf.sampleRate;
    var n = buf.length;
    var ch = buf.numberOfChannels;
    var dur = buf.duration;
    var data = new Float32Array(n);
    for (var c = 0; c < ch; c++) {
      var cd = buf.getChannelData(c);
      for (var i = 0; i < n; i++) data[i] += cd[i] / ch;
    }
    var sumSq = 0, clip = 0, peak = 0;
    for (var j = 0; j < n; j++) {
      var s = data[j];
      var a = s < 0 ? -s : s;
      sumSq += s * s;
      if (a > peak) peak = a;
      if (a >= 0.985) clip++;
    }
    var rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
    var rmsDb = rms > 0 ? 20 * Math.log10(rms) : -120;
    var clipPct = n > 0 ? (clip / n) * 100 : 100;

    var frameLen = Math.max(1, Math.round(sr * 0.05));
    var frames = Math.floor(n / frameLen);
    var silent = 0;
    for (var f = 0; f < frames; f++) {
      var start = f * frameLen;
      var fsum = 0;
      for (var k = 0; k < frameLen; k++) { var v = data[start + k]; fsum += v * v; }
      var frms = Math.sqrt(fsum / frameLen);
      var fdb = frms > 0 ? 20 * Math.log10(frms) : -120;
      if (fdb < -45) silent++;
    }
    var silencePct = frames > 0 ? (silent / frames) * 100 : 100;

    var reasons = [];
    var score = 100;
    if (dur < MIN_SEC) {
      score -= 40;
      reasons.push('길이가 ' + dur.toFixed(1) + '초라서 10초보다 짧아요. 문장을 끝까지 이어서 읽어 주세요.');
    }
    if (dur > MAX_SEC + 0.5) {
      score -= 30;
      reasons.push('길이가 ' + dur.toFixed(1) + '초라서 30초를 넘어요. 10~30초 안으로 맞춰 주세요.');
    }
    if (rms === 0) {
      score = 0;
      reasons.push('소리가 거의 들리지 않아요. 마이크나 파일을 확인해 주세요.');
    } else {
      if (rmsDb < -36) {
        score -= Math.min(40, Math.round((-36 - rmsDb) * 2.2));
        reasons.push('음량이 작아요(' + rmsDb.toFixed(1) + ' dB). 마이크에 조금 더 가까이 대고 말해 주세요.');
      }
      if (rmsDb > -6) {
        score -= Math.min(30, Math.round((rmsDb + 6) * 4));
        reasons.push('음량이 커요(' + rmsDb.toFixed(1) + ' dB). 마이크에서 조금 떨어져서 말해 주세요.');
      }
    }
    if (clipPct > 1) {
      score -= Math.min(35, Math.round(clipPct * 10));
      reasons.push('소리가 찢기는 구간(클리핑)이 ' + clipPct.toFixed(2) + '% 있어요.');
    } else if (clipPct > 0.2) {
      score -= 6;
    }
    if (silencePct > 40) {
      score -= Math.min(35, Math.round((silencePct - 40) * 1.1));
      reasons.push('무음 구간이 ' + Math.round(silencePct) + '%로 많아요. 문장을 이어서 읽어 주세요.');
    }
    if (score < 0) score = 0;
    if (score > 100) score = 100;

    return {
      pass: reasons.length === 0 && score >= 60,
      score: Math.round(score),
      durationSec: Math.round(dur * 10) / 10,
      rmsDb: Math.round(rmsDb * 10) / 10,
      clippingPct: Math.round(clipPct * 100) / 100,
      silencePct: Math.round(silencePct * 10) / 10,
      peak: Math.round(peak * 1000) / 1000,
      reasons: reasons
    };
  }

  function decodeAudio(arrayBuffer) {
    return new Promise(function (resolve, reject) {
      var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OC) { reject(new Error('no_offline_audio_context')); return; }
      var oc;
      try { oc = new OC(1, 1, 44100); } catch (e) { reject(e); return; }
      var ret;
      try {
        ret = oc.decodeAudioData(arrayBuffer, resolve, reject);
      } catch (e2) { reject(e2); return; }
      if (ret && typeof ret.then === 'function') ret.then(resolve, reject);
    });
  }

  function loadAudioBlob(blob, meta) {
    showError(step1Error, '');
    if (blob.size > MAX_BYTES) {
      showError(step1Error, '음성 파일이 2MB를 넘어요(' + (blob.size / 1048576).toFixed(2) + 'MB). 10~30초 · 2MB 이하로 다시 올려 주세요.');
      setRecState(state.audio ? '녹음 있음' : '녹음 전', state.audio ? 'is-done' : '');
      return Promise.resolve(false);
    }
    if (blob.size < 1024) {
      showError(step1Error, '음성 파일이 너무 작아요. 다시 녹음하거나 다른 파일을 올려 주세요.');
      setRecState(state.audio ? '녹음 있음' : '녹음 전', state.audio ? 'is-done' : '');
      return Promise.resolve(false);
    }
    return blob.arrayBuffer().then(function (buf) {
      return decodeAudio(buf);
    }).then(function (audioBuf) {
      var q = analyzeBuffer(audioBuf);
      if (state.audio && state.audio.url) { try { URL.revokeObjectURL(state.audio.url); } catch (e) { /* 무시 */ } }
      state.audio = {
        blob: blob,
        url: URL.createObjectURL(blob),
        source: meta.source,
        ext: meta.ext,
        mime: meta.mime,
        fileName: meta.fileName,
        bytes: blob.size,
        durationSec: q.durationSec
      };
      state.quality = q;
      captchaRead.checked = false;
      clipAudio.src = state.audio.url;
      try { clipAudio.load(); } catch (e2) { /* 무시 */ }
      var srcLabel = meta.source === 'recording' ? '직접 녹음' : '파일 업로드 · ' + meta.fileName;
      clipMeta.textContent = srcLabel + ' · ' + q.durationSec.toFixed(1) + '초 · ' + Math.max(1, Math.round(blob.size / 1024)) + 'KB';
      clipBox.hidden = false;
      renderQuality();
      setRecState(meta.source === 'recording' ? '녹음 완료' : '파일 확인 완료', 'is-done');
      if (recNote) recNote.textContent = q.pass
        ? '음질 검사 합격! 아래 “인증 문장을 소리 내어 직접 읽었어요”에 체크하면 1단계가 끝나요.'
        : '음질 검사 결과가 “다시 녹음 권장”이에요. 안내를 보고 다시 녹음해 주세요.';
      updateStep1Done();
      updateAll();
      return true;
    }).catch(function () {
      setRecState(state.audio ? '녹음 있음' : '녹음 전', state.audio ? 'is-done' : '');
      showError(step1Error, '음성 파일을 해석하지 못했어요. WAV · MP3 · M4A · WebM 파일인지 확인해 주세요.');
      return false;
    });
  }

  function setMetric(sel, value, bad) {
    var li = $(sel);
    if (!li) return;
    li.querySelector('strong').textContent = value;
    li.classList.toggle('is-bad', !!bad);
  }

  function renderQuality() {
    var q = state.quality;
    if (!q) { qualityEl.hidden = true; return; }
    qualityEl.hidden = false;
    qualityEl.className = 'quality ' + (q.pass ? 'is-pass' : 'is-fail');
    $('#quality-verdict').textContent = q.pass ? '합격' : '다시 녹음 권장';
    $('#quality-score').textContent = String(q.score);
    setMetric('#qm-dur', q.durationSec.toFixed(1) + '초', !(q.durationSec >= MIN_SEC && q.durationSec <= MAX_SEC + 0.5));
    setMetric('#qm-rms', q.rmsDb.toFixed(1) + ' dB', !(q.rmsDb >= -36 && q.rmsDb <= -6));
    setMetric('#qm-clip', q.clippingPct.toFixed(2) + '%', q.clippingPct > 1);
    setMetric('#qm-silence', q.silencePct.toFixed(1) + '%', q.silencePct > 40);
    var reason = $('#quality-reason');
    if (q.pass) reason.textContent = '음질 검사 합격! 이제 “인증 문장을 소리 내어 직접 읽었어요”에 체크하고 2단계로 넘어가세요.';
    else reason.textContent = q.reasons.join(' ');
  }

  function resetStep1Audio(message) {
    abortRecording();
    if (state.audio && state.audio.url) { try { URL.revokeObjectURL(state.audio.url); } catch (e) { /* 무시 */ } }
    state.audio = null;
    state.quality = null;
    clipBox.hidden = true;
    qualityEl.hidden = true;
    clipAudio.removeAttribute('src');
    try { clipAudio.load(); } catch (e2) { /* 무시 */ }
    captchaRead.checked = false;
    voiceFile.value = '';
    var info = $('#voice-file-info');
    if (info) { info.hidden = true; info.textContent = ''; }
    if (recNote) recNote.textContent = message || DEFAULT_REC_NOTE;
    updateStep1Done();
    updateAll();
  }

  captchaRead.addEventListener('change', function () {
    if (captchaRead.checked && !state.audio) {
      captchaRead.checked = false;
      showError(step1Error, '먼저 인증 문장을 녹음하거나 파일을 올려 주세요.');
      return;
    }
    showError(step1Error, '');
    updateStep1Done();
    updateAll();
  });

  function updateStep1Done() {
    var ok = !!(state.audio && state.quality && state.quality.pass && captchaRead.checked);
    state.step1Done = ok;
    if (badge1) {
      badge1.textContent = ok ? '✓' : '1';
      badge1.classList.toggle('is-done', ok);
    }
  }

  /* -----------------------------------------------------------------
   * 6. 3단계 분리 동의 · 당사자 정보 · 전자 서명
   * ----------------------------------------------------------------- */
  function normalizePhoneDigits(raw) {
    var d = String(raw || '').replace(/[^\d]/g, '');
    if (d.indexOf('82') === 0 && d.length >= 11) d = '0' + d.slice(2);
    return d;
  }
  function formatPhone(digits) {
    if (digits.length === 11) return digits.slice(0, 3) + '-' + digits.slice(3, 7) + '-' + digits.slice(7);
    if (digits.length === 10) return digits.slice(0, 3) + '-' + digits.slice(3, 6) + '-' + digits.slice(6);
    return digits;
  }

  function getConsents() {
    return {
      service: !!(cService && cService.checked),
      ai: !!(cAi && cAi.checked),
      share: !!(cShare && cShare.checked),
      pledge: !!(cPledge && cPledge.checked),
      withdraw: !!(cWithdraw && cWithdraw.checked)
    };
  }
  function getParty() {
    var digits = normalizePhoneDigits(phoneEl ? phoneEl.value : '');
    return {
      legalName: cleanName(legalNameEl ? legalNameEl.value : ''),
      phoneRaw: String(phoneEl ? phoneEl.value : '').trim(),
      phoneDigits: digits,
      phone: formatPhone(digits),
      publicName: cleanName(publicNameEl ? publicNameEl.value : '')
    };
  }

  function collectMissingStep2() {
    var c = getConsents();
    if (!c.service) return '필수 동의 “기본 서비스 이용 동의”에 체크해 주세요.';
    if (!c.pledge) return '필수 서약 “금지 용도 서약”에 체크해 주세요.';
    if (!c.withdraw) return '필수 확인 “철회·파기권 확인”에 체크해 주세요.';
    var p = getParty();
    if (!p.legalName) return '실명 / 예명을 입력해 주세요.';
    if (!/^010\d{7,8}$/.test(p.phoneDigits)) return '연락처를 010-0000-0000 형식으로 입력해 주세요.';
    if (!p.publicName) return '원하는 공개 이름을 입력해 주세요.';
    return '';
  }

  function contractDocument(signed, signedAt) {
    var p = getParty();
    var c = getConsents();
    var name = p.legalName || '(이름 미입력)';
    var pub = p.publicName || '(공개 이름 미입력)';
    var phone = p.phone || '(연락처 미입력)';
    var yn = function (b) { return b ? '동의함' : '미동의'; };
    var lines = [
      '이음선(ieumseon) 목소리 AI 등록 전자 동의서',
      '버전: ' + CONTRACT_VERSION,
      '',
      '본 동의서는 「전자문서 및 전자거래 기본법」에 따른 전자적 형태의 의사표시로, 아래 당사자 사이에 체결됩니다.',
      '· 서비스 제공자: 요정랜드 주식회사 · 이음선 (대표 황충범)',
      '· 등록자(본인): ' + name + ' (공개 이름: ' + pub + ', 연락처: ' + phone + ')',
      '',
      '제1조 (목적)',
      '이 동의서는 등록자의 목소리(이하 "음성 원본")를 이음선 AI 음성 서비스에 등록하고 활용하기 위한 범위·절차·권리를 정한다.',
      '',
      '제2조 (음성 저장·음질 분석·본인 확인 — 필수 동의)',
      '① 수집 항목: 인증 문장 녹음 또는 업로드 음성 파일(10~30초, 2MB 이하), 인증 문장, 음질 분석값(길이·음량·클리핑·무음 비율), 실명/예명, 연락처, 공개 이름.',
      '② 이용 목적: 음성 저장, 음질 분석, 본인 확인, 등록 접수 및 안내 연락.',
      '③ 보관 기간: 등록일부터 최대 1년 또는 등록자의 철회 요청 시까지.',
      '④ 이음선은 등록자의 별도 동의 없이 음성 원본을 제3자에게 판매하지 않는다. 다만 법령에 따라 요구되는 경우는 예외로 한다.',
      '',
      '제3조 (AI 음성 합성·복제 모델 적용 — 별도 분리 동의)',
      '① 목소리는 생체정보에 준하는 민감정보로 보고, 제2조의 기본 동의와 분리하여 별도로 동의를 받는다.',
      '② 동의한 경우에 한해 음성 원본으로 AI 음성 합성·복제 모델(음성 임베딩 및 합성 모델)을 만들고, 이음선의 070 AI 상담 안내 음성으로 활용한다.',
      '③ 이 항목에 동의하지 않으면 AI 음성 생성·복제는 진행되지 않는다.',
      '④ 동의를 철회하면 생성된 AI 모델과 파생 데이터를 파기한다.',
      '',
      '제4조 (타 고객 사용 시 수익 10% 정산 · 마켓 공개 — 별도 분리 동의)',
      '① 동의한 경우 등록자의 목소리는 공개 이름으로 이음선 목소리 마켓에 공개되어 다른 고객이 사용할 수 있다.',
      '② 정산 기준: 다른 고객이 등록자의 목소리를 사용해 발생한 매출(부가세 제외)의 10%.',
      '③ 지급 기준: 누적 정산금이 10,000원 이상이면 다음 달 15일에 지급하고, 10,000원 미만이면 누적하여 다음 정산에 합산한다. 정산 내역은 월 1회 안내한다.',
      '④ 계약 해지·철회 시: 해지일까지 발생한 사용분은 발생한 대로 정산하고, 해지 이후에는 신규 사용을 중단한다.',
      '⑤ 이 항목에 동의하지 않아도 제3조의 AI 음성 생성은 가능하되, 마켓 공개와 타 고객 사용은 진행하지 않는다.',
      '',
      '제5조 (금지 용도 서약 — 필수)',
      '① 등록자는 자신의 목소리를 사기, 보이스피싱, 타인 사칭, 혐오·차별, 불법 광고, 법령 위반 목적으로 사용하지 않으며, 이런 용도로 쓰이게 하지 않는다.',
      '② 등록자는 반드시 본인 목소리만 등록하며, 타인의 목소리를 도용하거나 동의 없이 등록하지 않는다.',
      '③ 이를 어기면 이음선은 계약을 해지하고 관계 기관에 알릴 수 있다.',
      '',
      '제6조 (철회·파기권 — 필수 확인)',
      '① 등록자는 언제든지 접수된 연락처 또는 이음선 홈페이지를 통해 등록 철회를 요청할 수 있다.',
      '② 철회 요청을 받으면 이음선은 지체 없이 이용을 중단하고, 음성 원본·생성된 AI 모델·파생 데이터를 파기한다. 다만 법령에 따라 보관해야 하는 기록은 예외로 한다.',
      '③ 이음선은 AI가 응대하는 통화에서 상대방이 AI 음성임을 알 수 있도록 "AI 음성 안내" 고지를 지킨다.',
      '④ 파기 결과는 요청한 연락처로 안내한다.',
      '',
      '제7조 (전자 동의서의 효력과 확인)',
      '① 이 동의서는 전자적 형태로 작성·보관되며, 계약 원문·서명 시각·버전(' + CONTRACT_VERSION + ')을 합친 값의 SHA-256 해시로 위·변조를 확인할 수 있다.',
      '② 이 동의서는 국내외 AI 음성 실무 기준(ElevenLabs·Respeecher·WellSaid 등 해외 AI 음성 사업자의 분리 동의 관행, 「개인정보 보호법」의 민감정보·생체정보 처리 기준, 「인공지능 발전과 신뢰 기반 조성 등에 관한 기본법」의 AI 고지 기준)을 반영한 1차 보호 장치이며, 유료 상업 출시 전 법률 전문가의 최종 검토를 권장한다.',
      '',
      '[등록자 확인]',
      '· 기본 서비스 이용 동의(필수): ' + yn(c.service),
      '· AI 음성 합성·복제 모델 적용 동의(선택): ' + yn(c.ai),
      '· 타 고객 사용 시 수익 10% 정산·마켓 공개 동의(선택): ' + yn(c.share),
      '· 금지 용도 서약(필수): ' + (c.pledge ? '서약함' : '미서약'),
      '· 철회·파기권 확인(필수): ' + (c.withdraw ? '확인함' : '미확인'),
      '· 전자 서명: ' + (signed ? name + ' (본인 확인 전자 서명)' : '서명 전'),
      '· 서명 시각: ' + (signed && signedAt ? signedAt : '서명 전'),
      '· 동의서 버전: ' + CONTRACT_VERSION
    ];
    return lines.join('\n');
  }

  function renderContractPreview() {
    if (!contractTextEl) return;
    contractTextEl.textContent = state.hashHex && state.contractText ? state.contractText : contractDocument(false, null);
  }

  function invalidateSignature() {
    if (eSign && eSign.checked) eSign.checked = false;
    state.signedAt = null;
    state.hashHex = null;
    state.contractText = '';
  }

  function onStep2Edited() {
    showError(step2Error, '');
    if (eSign && eSign.checked) {
      invalidateSignature();
      showError(step2Error, '내용이 바뀌어 전자 서명을 다시 확인해야 해요. 아래 전자 서명에 다시 체크해 주세요.');
    }
    renderContractPreview();
    updateAll();
  }

  /* 이름 칸 동기화는 refreshChallengeText 를 거치므로, 그 안의 서명 무효화 안내만 보완한다 */

  [cService, cAi, cShare, cPledge, cWithdraw].forEach(function (el) {
    if (el) el.addEventListener('change', onStep2Edited);
  });
  [phoneEl, publicNameEl].forEach(function (el) {
    if (el) el.addEventListener('input', onStep2Edited);
  });

  eSign.addEventListener('change', function () {
    if (!eSign.checked) {
      state.signedAt = null;
      state.hashHex = null;
      state.contractText = '';
      renderContractPreview();
      updateAll();
      return;
    }
    var missing = collectMissingStep2();
    if (missing) {
      eSign.checked = false;
      showError(step2Error, missing);
      updateAll();
      return;
    }
    showError(step2Error, '');
    var signedAt = new Date().toISOString();
    var doc = contractDocument(true, signedAt);
    sha256Hex(doc).then(function (hash) {
      if (!eSign.checked) return;
      state.signedAt = signedAt;
      state.contractText = doc;
      state.hashHex = hash;
      renderContractPreview();
      updateAll();
    });
  });

  /* -----------------------------------------------------------------
   * 7. 요약 · 상태 표시
   * ----------------------------------------------------------------- */
  function setReview(sel, text, ok) {
    var el = $(sel);
    if (!el) return;
    el.textContent = text;
    var li = el.closest ? el.closest('li') : el.parentElement;
    if (li) li.classList.toggle('is-ok', !!ok);
  }

  function updateAll() {
    var q = state.quality;
    var c = getConsents();
    var p = getParty();

    // 1단계 요약
    if (state.audio && q) {
      if (state.step1Done) setReview('#sum-audio', '합격 ' + q.score + '점 · ' + q.durationSec.toFixed(1) + '초', true);
      else if (q.pass && !captchaRead.checked) setReview('#sum-audio', '음질 합격 · 인증 문장 확인 필요', false);
      else setReview('#sum-audio', '다시 녹음 권장 · ' + q.score + '점', false);
    } else {
      setReview('#sum-audio', '아직 없어요', false);
    }

    // 2단계 요약
    var requiredDone = [c.service, c.pledge, c.withdraw].filter(Boolean).length;
    var optionalDone = (c.ai ? 1 : 0) + (c.share ? 1 : 0);
    if (requiredDone === 3) setReview('#sum-consent', '필수 3개 완료 · 선택 ' + optionalDone + '/2', true);
    else setReview('#sum-consent', '필수 ' + requiredDone + '/3 체크', false);
    if (badge2) {
      var b2 = requiredDone === 3;
      badge2.textContent = b2 ? '✓' : '2';
      badge2.classList.toggle('is-done', b2);
    }

    // 3단계 요약
    if (state.hashHex) setReview('#sum-sign', '서명 완료 · ' + localStamp(state.signedAt).slice(0, 16), true);
    else setReview('#sum-sign', '아직 안 했어요', false);
    var hp = $('#hash-preview');
    if (hp) {
      hp.hidden = !state.hashHex;
      var code = $('#sum-hash');
      if (code) code.textContent = state.hashHex || '';
    }
    if (badge3) {
      badge3.textContent = state.hashHex ? '✓' : '3';
      badge3.classList.toggle('is-done', !!state.hashHex);
    }
  }

  /* -----------------------------------------------------------------
   * 8. 제출 (Worker POST /api/applications)
   * ----------------------------------------------------------------- */
  function buildAudioSummary() {
    var c = getConsents();
    var p = getParty();
    var q = state.quality;
    var a = state.audio;
    var yn = function (b) { return b ? 'Y' : 'N'; };
    var src = a.source === 'recording' ? '직접녹음' : '파일업로드(' + a.fileName + ')';
    return '[내 목소리 AI등록] ' + CONTRACT_VERSION +
      ' | 해시: ' + state.hashHex +
      ' | 동의: 기본=' + yn(c.service) + ', AI복제=' + yn(c.ai) + ', 수익10%=' + yn(c.share) + ', 금지서약=' + yn(c.pledge) + ', 철회파기=' + yn(c.withdraw) +
      ' | 서명시각: ' + state.signedAt +
      ' | 인증문장: ' + (captchaRead.checked ? '완료' : '미완료') + ' ("' + state.challengeText + '")' +
      ' | 음질: ' + (q.pass ? '합격' : '재녹음권장') + ' ' + q.score + '점 (' + q.durationSec.toFixed(1) + '초, RMS ' + q.rmsDb.toFixed(1) + 'dB, 클리핑 ' + q.clippingPct.toFixed(2) + '%, 무음 ' + q.silencePct.toFixed(1) + '%)' +
      ' | 녹음: ' + src + '·' + a.ext + '·' + Math.max(1, Math.round(a.bytes / 1024)) + 'KB' +
      ' | 실명: ' + p.legalName + ' | 공개명: ' + p.publicName;
  }

  var submitting = false;
  function setSubmitting(on) {
    submitting = on;
    if (!submitBtn) return;
    submitBtn.disabled = on;
    submitBtn.textContent = on ? '접수 중…' : '전자 동의서 서명 · 접수하기';
  }

  function handleSubmit() {
    if (submitting) return;
    showError(step3Error, '');
    if (!state.audio || !state.quality) {
      showError(step3Error, '먼저 1단계에서 인증 문장을 녹음하거나 파일을 올려 주세요.');
      scrollToEl(step1El);
      return;
    }
    if (!state.quality.pass) {
      showError(step3Error, '1단계 음질 검사가 “다시 녹음 권장”이에요. 10~30초로 다시 녹음해 주세요.');
      scrollToEl(step1El);
      return;
    }
    if (!captchaRead.checked) {
      showError(step3Error, '1단계에서 “인증 문장을 소리 내어 직접 읽었어요”에 체크해 주세요.');
      scrollToEl(step1El);
      return;
    }
    var missing = collectMissingStep2();
    if (missing) {
      showError(step3Error, missing);
      scrollToEl(step2El);
      return;
    }
    if (!eSign.checked || !state.hashHex || !state.signedAt) {
      showError(step3Error, '2단계 전자 서명에 체크해 주세요.');
      scrollToEl(step2El);
      return;
    }
    // 허니팟에 값이 차 있으면 봇으로 보고 조용히 완료 화면만 보여준다
    if ($('#v-honey') && $('#v-honey').value) {
      state.submitResult = { id: null };
      showDone();
      return;
    }

    var api = window.IeumseonAPI;
    if (!api || typeof api.applyVoiceApplication !== 'function' || !api.state || api.state().mode !== 'cloud') {
      showError(step3Error, '지금은 접수 서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.');
      return;
    }

    setSubmitting(true);
    var wait = 1500 - (Date.now() - pageLoadedAt);
    var ready = wait > 0 ? sleep(wait) : Promise.resolve();
    ready.then(function () {
      var p = getParty();
      var summary = buildAudioSummary();
      state.lastSummary = summary;
      return api.applyVoiceApplication({
        businessName: p.publicName,
        phone: p.phoneRaw,
        industry: '내 목소리 AI 등록',
        desiredVoice: '내 목소리(AI등록)',
        audioSummary: summary,
        consented10pct: true,
        consentVersion: CONTRACT_VERSION,
        website: $('#v-honey') ? $('#v-honey').value : '',
        elapsedMs: Date.now() - pageLoadedAt
      });
    }).then(function (res) {
      setSubmitting(false);
      if (res && res.ok) {
        state.submitResult = { id: res.id || null };
        showDone();
        return;
      }
      var err = (res && res.error) || 'application_failed';
      var map = {
        rate_limited: '접수가 잠시 몰리고 있어요. 10분쯤 뒤에 다시 시도해 주세요.',
        network_error: '네트워크가 불안정해 접수되지 않았어요. 잠시 뒤 다시 눌러 주세요.',
        invalid_phone: '연락처 형식을 확인해 주세요.',
        consent_required: '필수 동의를 확인해 주세요.',
        payload_too_large: '접수 내용이 너무 길어요. 새로고침 후 다시 시도해 주세요.'
      };
      showError(step3Error, map[err] || ('접수가 되지 않았어요. 잠시 뒤 다시 시도해 주세요. (' + err + ')'));
    }, function () {
      setSubmitting(false);
      showError(step3Error, '네트워크가 불안정해 접수되지 않았어요. 잠시 뒤 다시 눌러 주세요.');
    });
  }
  if (submitBtn) submitBtn.addEventListener('click', handleSubmit);

  /* -----------------------------------------------------------------
   * 9. 완료 화면 · 사본 다운로드
   * ----------------------------------------------------------------- */
  function shortId() {
    var id = state.submitResult && state.submitResult.id;
    return id ? String(id).slice(0, 8).toUpperCase() : 'DRAFT';
  }

  function showDone() {
    step1El.hidden = true;
    step2El.hidden = true;
    step3El.hidden = true;
    doneEl.hidden = false;
    var idWrap = $('#v-done-id');
    var idVal = $('#v-done-id-value');
    var id = state.submitResult && state.submitResult.id;
    if (idWrap && idVal) {
      if (id) {
        idVal.textContent = String(id).slice(0, 8).toUpperCase();
        idWrap.hidden = false;
      } else {
        idWrap.hidden = true;
      }
    }
    var hashEl = $('#v-done-hash');
    if (hashEl) hashEl.textContent = state.hashHex || '';
    scrollToEl(doneEl);
  }

  function buildConsentTxt() {
    var id = state.submitResult && state.submitResult.id;
    return [
      '[이음선 전자 동의서 사본]',
      '접수번호: ' + (id || '-'),
      '동의서 버전: ' + CONTRACT_VERSION,
      '서명 시각(UTC): ' + state.signedAt,
      'SHA-256: ' + state.hashHex,
      '※ 아래 BEGIN ~ END 사이의 원문 전체(UTF-8, 줄바꿈 \\n 포함)를 SHA-256으로 계산하면 위 해시와 같습니다.',
      '',
      '----- BEGIN SIGNED CONTRACT (SHA-256) -----',
      state.contractText,
      '----- END SIGNED CONTRACT -----',
      ''
    ].join('\n');
  }

  function buildConsentJson() {
    var c = getConsents();
    var p = getParty();
    var q = state.quality;
    var a = state.audio;
    var id = state.submitResult && state.submitResult.id;
    return JSON.stringify({
      type: 'ieumseon-voice-consent',
      issuedBy: '이음선 (요정랜드 주식회사)',
      contractVersion: CONTRACT_VERSION,
      applicationId: id || null,
      signedAt: state.signedAt,
      hashAlgorithm: 'SHA-256',
      hash: state.hashHex,
      hashScope: 'contractText (UTF-8, 줄바꿈 \\n, 끝 개행 없음)',
      contractText: state.contractText,
      consents: {
        service: c.service,
        aiClone: c.ai,
        revenueShare10pct: c.share,
        prohibitedUsePledge: c.pledge,
        withdrawDestroyAck: c.withdraw,
        eSignature: true
      },
      party: { legalName: p.legalName, phone: p.phone, publicName: p.publicName },
      challenge: { sentence: state.challengeText, captchaCompleted: true },
      recording: {
        source: a ? a.source : null,
        ext: a ? a.ext : null,
        mime: a ? a.mime : null,
        bytes: a ? a.bytes : null,
        durationSec: q ? q.durationSec : null,
        quality: q ? { pass: q.pass, score: q.score, rmsDb: q.rmsDb, clippingPct: q.clippingPct, silencePct: q.silencePct } : null,
        audioUploaded: false,
        note: '녹음 원본은 지금은 이 브라우저에만 있어요. 자동 AI 변환 파이프라인이 켜지면 업로드·학습이 시작됩니다.'
      },
      pipelineStatus: 'queued_for_ai_conversion_pending_engine_key',
      pipelineNote: '현재 자동 AI 변환 대기열에 접수되었습니다. 실제 070 통화 자동 변환은 음성 엔진 API 키(ElevenLabs 또는 GPU 서버) 연결 후 무인으로 실행됩니다.',
      summaryStored: state.lastSummary
    }, null, 2);
  }

  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.remove(); } catch (e) { /* 무시 */ }
      try { URL.revokeObjectURL(url); } catch (e2) { /* 무시 */ }
    }, 4000);
  }

  $('#dl-txt').addEventListener('click', function () {
    if (!state.hashHex) return;
    downloadText('ieumseon-voice-consent-' + shortId() + '.txt', buildConsentTxt(), 'text/plain');
  });
  $('#dl-json').addEventListener('click', function () {
    if (!state.hashHex) return;
    downloadText('ieumseon-voice-consent-' + shortId() + '.json', buildConsentJson(), 'application/json');
  });
  $('#dl-audio').addEventListener('click', function () {
    if (!state.audio) return;
    var a = document.createElement('a');
    a.href = state.audio.url;
    a.download = 'ieumseon-voice-sample-' + shortId() + '.' + state.audio.ext;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { try { a.remove(); } catch (e) { /* 무시 */ } }, 1000);
  });

  $('#voice-again').addEventListener('click', function () {
    abortRecording();
    if (state.audio && state.audio.url) { try { URL.revokeObjectURL(state.audio.url); } catch (e) { /* 무시 */ } }
    state.audio = null;
    state.quality = null;
    state.step1Done = false;
    state.signedAt = null;
    state.hashHex = null;
    state.contractText = '';
    state.submitResult = null;
    state.lastSummary = '';
    [cService, cAi, cShare, cPledge, cWithdraw, eSign].forEach(function (el) { if (el) el.checked = false; });
    captchaName.value = '';
    legalNameEl.value = '';
    phoneEl.value = '';
    publicNameEl.value = '';
    voiceFile.value = '';
    var info = $('#voice-file-info');
    if (info) { info.hidden = true; info.textContent = ''; }
    clipBox.hidden = true;
    qualityEl.hidden = true;
    clipAudio.removeAttribute('src');
    try { clipAudio.load(); } catch (e2) { /* 무시 */ }
    captchaRead.checked = false;
    if (recNote) recNote.textContent = DEFAULT_REC_NOTE;
    showError(step1Error, '');
    showError(step2Error, '');
    showError(step3Error, '');
    state.challenge.template = Math.floor(Math.random() * 3);
    state.challenge.code = String(Math.floor(1000 + Math.random() * 9000));
    state.challengeText = '';
    refreshChallengeText();
    doneEl.hidden = true;
    step1El.hidden = false;
    step2El.hidden = false;
    step3El.hidden = false;
    updateStep1Done();
    renderContractPreview();
    updateAll();
    scrollToEl(step1El);
  });

  /* -----------------------------------------------------------------
   * 10. 시작 · 헤더 그림자
   * ----------------------------------------------------------------- */
  state.challenge.template = Math.floor(Math.random() * 3);
  state.challenge.code = String(Math.floor(1000 + Math.random() * 9000));
  state.challengeText = '';
  refreshChallengeText();
  renderContractPreview();
  updateAll();

  var header = $('#site-header');
  if (header) {
    var onScroll = function () {
      if (window.scrollY > 8) header.classList.add('is-scrolled');
      else header.classList.remove('is-scrolled');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* QA · 검증용 (비밀값 없음) */
  window.IeumseonVoice = {
    version: 'v9-20261229',
    getState: function () {
      return {
        step1Done: state.step1Done,
        signedAt: state.signedAt,
        hash: state.hashHex,
        contractVersion: CONTRACT_VERSION,
        quality: state.quality,
        challengeText: state.challengeText,
        applicationId: state.submitResult && state.submitResult.id,
        summary: state.lastSummary
      };
    },
    sha256Hex: sha256Hex,
    sha256FallbackHex: function (str) { return sha256FallbackHex(utf8Bytes(str)); },
    contractDocument: contractDocument,
    analyzeBuffer: analyzeBuffer
  };
})();
