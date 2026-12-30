/* 이음선 (ieumseon) — 서비스 홈: AI 통화 등록 신청 · 목소리 고르기 · 요금 비교 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var pageLoadedAt = Date.now();
  var FORMSUBMIT_URL = 'https://formsubmit.co/cdecb81394c2db2874b9dba04094f1b1';

  function won(n) {
    return '₩' + Math.round(n).toLocaleString('ko-KR');
  }

  /* ---------------------------------------------------------------
     1. 요금 비교 (통신 실비 + 이음선 AI 이용료 vs 기존 콘솔)
     --------------------------------------------------------------- */
  var CONSOLE_BASE = 5000;
  var CONSOLE_INCLUDED_IN = 500;
  var CONSOLE_INCLUDED_OUT = 50;
  var TEL_NUMBER = 1220;
  var TEL_IN = 2.6;
  var TEL_OUT = 28.5;
  var IEUM_SUB = 9900;
  var PREMIUM_DIFF = 93;

  var MODELS = {
    mini:  { rate: 39,  mode: 'pass' },
    noeul: { rate: 98,  mode: 'sub' },
    anna:  { rate: 191, mode: 'subdiff' }
  };

  var inEl = $('#in-min');
  var outEl = $('#out-min');
  var inVal = $('#in-val');
  var outVal = $('#out-val');
  var oldTotal = $('#old-total');
  var newTotal = $('#new-total');
  var saveBar = $('#save-bar');

  function paintRange(el) {
    var min = Number(el.min), max = Number(el.max), val = Number(el.value);
    var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', pct + '%');
  }

  function compute() {
    if (!inEl || !outEl) return;
    var inMin = Number(inEl.value);
    var outMin = Number(outEl.value);
    var mins = inMin + outMin;
    var checked = $('input[name="model"]:checked');
    var model = MODELS[checked ? checked.value : 'noeul'] || MODELS.noeul;

    if (inVal) inVal.textContent = inMin.toLocaleString('ko-KR');
    if (outVal) outVal.textContent = outMin.toLocaleString('ko-KR');
    paintRange(inEl);
    paintRange(outEl);

    // 기존 콘솔 직접 결제
    var oldInOver = Math.max(0, inMin - CONSOLE_INCLUDED_IN);
    var oldOutOver = Math.max(0, outMin - CONSOLE_INCLUDED_OUT);
    var oldSum = CONSOLE_BASE + model.rate * mins + oldInOver * TEL_IN + oldOutOver * TEL_OUT;

    // 이음선 베타 목표가
    var aiSum;
    if (model.mode === 'pass') aiSum = model.rate * mins;
    else if (model.mode === 'sub') aiSum = IEUM_SUB;
    else aiSum = IEUM_SUB + PREMIUM_DIFF * mins;
    var newSum = TEL_NUMBER + inMin * TEL_IN + outMin * TEL_OUT + aiSum;

    if (oldTotal) oldTotal.textContent = won(oldSum);
    if (newTotal) newTotal.textContent = won(newSum);

    if (saveBar) {
      var gap = oldSum - newSum;
      saveBar.classList.remove('is-save', 'is-more', 'is-even');
      if (gap > 0) {
        var pct = oldSum > 0 ? Math.round((gap / oldSum) * 100) : 0;
        saveBar.classList.add('is-save');
        saveBar.innerHTML = '이 통화량이면 이음선이 <strong>월 ' + won(gap) + '</strong> 더 싸요 <span class="pct">(약 ' + pct + '%)</span>';
      } else if (gap < 0) {
        saveBar.classList.add('is-more');
        saveBar.innerHTML = '이 통화량에서는 기존 콘솔이 <strong>월 ' + won(-gap) + '</strong> 더 저렴해요';
      } else {
        saveBar.classList.add('is-even');
        saveBar.innerHTML = '이 통화량에서는 두 요금이 비슷해요.';
      }
    }
  }

  if (inEl && outEl) {
    inEl.addEventListener('input', compute);
    outEl.addEventListener('input', compute);
    $$('input[name="model"]').forEach(function (r) { r.addEventListener('change', compute); });
    compute();
  }

  /* ---------------------------------------------------------------
     2. 원클릭 AI 통화 등록 신청
     - 기본: IeumseonAPI.applyVoiceApplication → Worker /api/applications (Supabase 저장)
     - 실패/오프라인일 때만: FormSubmit 숨은 iframe 백업으로 자동 폴백
     --------------------------------------------------------------- */
  var form = $('#apply-form');
  var done = $('#apply-done');
  var errEl = $('#form-error');
  var submitBtn = $('#apply-submit');
  var againBtn = $('#apply-again');
  var sink = $('#ieum-sink');
  var honey = $('#f-honey');
  var businessEl = $('#f-business');
  var phoneEl = $('#f-phone');
  var industryField = $('#industry-field');
  var voiceField = $('#voice-field');
  var voiceHint = $('#voice-hint');
  var consentEl = $('#f-consent');
  var emailEl = $('#f-email');
  var memoEl = $('#f-memo');
  var pickedVoiceEl = $('#picked-voice');

  /* 목소리 카드(신청서 앞)와 신청서의 '선택한 목소리' 표시·내 목소리 안내를 맞춘다 */
  function syncVoiceUI() {
    var checked = voiceField ? voiceField.querySelector('input[name="desired_voice"]:checked') : null;
    var val = checked ? checked.value : '';
    if (voiceHint) voiceHint.hidden = !(checked && checked.value === '내 목소리 녹음');
    if (pickedVoiceEl) pickedVoiceEl.textContent = val || '안나 킴 · 자연스러운 실시간 여성';
  }

  var busy = false;
  var fallbackActive = false;
  var fallbackTimer = null;
  var fallbackStartedAt = null;

  /* 신청 건 이용 기간(기본 5일) — 내부 기록용 · 화면에는 문구를 쓰지 않는다 */
  function rememberFallbackTrial() {
    var api = window.IeumseonAPI;
    if (!api || typeof api.rememberTrial !== 'function') return null;
    return api.rememberTrial({
      applicationId: null,
      trialDays: 5,
      trialStartedAt: fallbackStartedAt || new Date().toISOString(),
      source: 'formsubmit'
    });
  }

  function setError(message) {
    if (!errEl) return;
    errEl.textContent = message || '';
    errEl.hidden = !message;
  }

  function setBusy(on, label) {
    busy = on;
    if (!submitBtn) return;
    submitBtn.disabled = on;
    submitBtn.textContent = label || (on ? '접수 중…' : '신청서 보내기');
  }

  function clearFieldMarks() {
    if (businessEl) { businessEl.classList.remove('field-error'); businessEl.removeAttribute('aria-invalid'); }
    if (phoneEl) { phoneEl.classList.remove('field-error'); phoneEl.removeAttribute('aria-invalid'); }
    if (emailEl) { emailEl.classList.remove('field-error'); emailEl.removeAttribute('aria-invalid'); }
    if (industryField) industryField.classList.remove('has-error');
    if (voiceField) voiceField.classList.remove('has-error');
  }

  function isPhoneLike(v) {
    var compact = String(v || '').replace(/[\s\-().]/g, '');
    if (/^\+?82\d{8,10}$/.test(compact)) return true;
    return /^0\d{8,10}$/.test(compact);
  }
  function isEmailLike(v) {
    return /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(String(v || '').trim());
  }

  function selectedValue(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function readForm() {
    return {
      businessName: businessEl ? businessEl.value.trim() : '',
      phone: phoneEl ? phoneEl.value.trim() : '',
      industry: selectedValue('industry'),
      desiredVoice: selectedValue('desired_voice'),
      email: emailEl ? emailEl.value.trim() : '',
      memo: memoEl ? memoEl.value.trim() : '',
      consented10pct: !!(consentEl && consentEl.checked),
      website: honey ? honey.value : '',
      elapsedMs: Date.now() - pageLoadedAt
    };
  }

  function validate(p) {
    clearFieldMarks();
    if (!p.businessName) {
      if (businessEl) { businessEl.classList.add('field-error'); businessEl.setAttribute('aria-invalid', 'true'); businessEl.focus(); }
      return '상호 / 이름을 입력해 주세요.';
    }
    if (!p.phone) {
      if (phoneEl) { phoneEl.classList.add('field-error'); phoneEl.setAttribute('aria-invalid', 'true'); phoneEl.focus(); }
      return '연락처를 입력해 주세요.';
    }
    if (!isPhoneLike(p.phone)) {
      if (phoneEl) { phoneEl.classList.add('field-error'); phoneEl.setAttribute('aria-invalid', 'true'); phoneEl.focus(); }
      return '연락처를 010-0000-0000 형식으로 입력해 주세요.';
    }
    if (!p.industry) {
      if (industryField) {
        industryField.classList.add('has-error');
        var firstChip = industryField.querySelector('input');
        if (firstChip) firstChip.focus();
      }
      return '업종을 하나 골라 주세요.';
    }
    if (!p.desiredVoice) {
      if (voiceField) {
        voiceField.classList.add('has-error');
        var vChip = voiceField.querySelector('input');
        if (vChip) vChip.focus();
      }
      return '원하는 목소리를 하나 골라 주세요.';
    }
    if (p.email && !isEmailLike(p.email)) {
      if (emailEl) { emailEl.classList.add('field-error'); emailEl.setAttribute('aria-invalid', 'true'); emailEl.focus(); }
      return '이메일 주소를 확인해 주세요.';
    }
    if (!p.consented10pct) {
      if (consentEl) consentEl.focus();
      return '접수 · 안내 연락 동의에 체크해 주세요.';
    }
    return '';
  }

  function memoSummary(p) {
    var parts = [];
    if (p.memo) parts.push('메모: ' + p.memo);
    if (p.email) parts.push('이메일: ' + p.email);
    return parts.join(' · ').slice(0, 1500);
  }

  function showDone(id) {
    fallbackActive = false;
    if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    if (form) form.removeAttribute('target');
    setBusy(false, '신청서 보내기');
    setError('');
    if (!form || !done) return;
    form.hidden = true;
    done.hidden = false;
    var idWrap = $('#done-id');
    var idVal = $('#done-id-value');
    if (idWrap && idVal) {
      if (id) {
        idVal.textContent = String(id).slice(0, 8).toUpperCase();
        idWrap.hidden = false;
      } else {
        idWrap.hidden = true;
      }
    }
    try { done.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { done.scrollIntoView(); }
  }

  function showFailure(message) {
    fallbackActive = false;
    if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    if (form) form.removeAttribute('target');
    setBusy(false, '신청서 보내기');
    setError(message);
  }

  /* FormSubmit 숨은 iframe 백업 (클라우드 저장 실패/오프라인일 때만) */
  function submitViaFormSubmit() {
    if (!form) return;
    fallbackActive = true;
    if (!fallbackStartedAt) fallbackStartedAt = new Date().toISOString();
    setBusy(true, '접수 중…');
    form.setAttribute('action', FORMSUBMIT_URL);
    form.setAttribute('target', 'ieum-sink');
    var nextInput = form.querySelector('input[name="_next"]');
    if (nextInput) nextInput.value = location.origin + location.pathname + '?sent=1#apply';
    if (fallbackTimer) clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(function () {
      if (!fallbackActive) return;
      showFailure('지금은 접수가 조금 늦어지고 있어요. 잠시 뒤 다시 눌러 주세요.');
    }, 20000);
    try {
      HTMLFormElement.prototype.submit.call(form);
    } catch (e) {
      showFailure('지금은 전송이 되지 않았어요. 잠시 뒤 다시 눌러 주세요.');
    }
  }

  if (sink) {
    sink.addEventListener('load', function () {
      if (!fallbackActive) return;
      var href = '';
      var search = '';
      try {
        href = sink.contentWindow.location.href;
        search = sink.contentWindow.location.search;
      } catch (e) { href = ''; }
      if (!href || href.indexOf('about:blank') === 0) return;
      if (href.indexOf(location.origin) === 0 && /[?&]sent=1(&|$)/.test(search)) {
        rememberFallbackTrial();
        showDone(null);
        try { history.replaceState(null, '', location.pathname + '#apply'); } catch (e) {}
      } else {
        showFailure('접수가 되지 않았어요. 잠시 뒤 다시 한 번 눌러 주세요.');
      }
    });
  }

  function submitCloud(p) {
    var api = window.IeumseonAPI;
    var cloud = !!(api && typeof api.applyVoiceApplication === 'function' && api.state && api.state().mode === 'cloud');
    if (!cloud) { submitViaFormSubmit(p); return; }

    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      submitViaFormSubmit(p);
    }, 12000);

    var payload = {
      businessName: p.businessName,
      phone: p.phone,
      industry: p.industry,
      desiredVoice: p.desiredVoice,
      audioSummary: memoSummary(p),
      consented10pct: p.consented10pct,
      consentVersion: 'v1',
      trialDays: 5,
      website: p.website,
      elapsedMs: p.elapsedMs
    };

    Promise.resolve(api.applyVoiceApplication(payload)).then(function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      if (res && res.ok) showDone(res.id || null);
      else submitViaFormSubmit(p);
    }, function () {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      submitViaFormSubmit(p);
    });
  }

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (busy) return;
      setError('');
      var p = readForm();
      var problem = validate(p);
      if (problem) { setError(problem); return; }

      // 허니팟에 값이 차 있으면 봇으로 보고 조용히 접수 화면만 보여준다.
      if (p.website) { showDone(null); return; }

      setBusy(true, '접수 중…');

      // 텔레그램 실시간 알림(1초) — 기존 접수(Supabase · FormSubmit 백업)와 병렬로 보내요.
      // 여기서 실패해도 기존 접수 절차는 그대로 진행되므로 신청에 지장이 없어요.
      try {
        fetch('https://lead-notify.ieumseon.workers.dev/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body: JSON.stringify({
            site: '이음선',
            business: p.businessName,
            phone: p.phone,
            industry: p.industry,
            voice: p.desiredVoice,
            memo: p.memo,
            email: p.email
          })
        }).catch(function () {});
      } catch (e) {}

      submitCloud(p);
    });

    [businessEl, phoneEl, emailEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener('input', function () {
        el.classList.remove('field-error');
        el.removeAttribute('aria-invalid');
      });
    });
    [industryField, voiceField].forEach(function (fs) {
      if (!fs) return;
      fs.addEventListener('change', function () { fs.classList.remove('has-error'); });
    });
    // 목소리 카드는 신청서(form="apply-form")의 '원하는 목소리' 라디오와 같은 값이다.
    if (voiceField) {
      voiceField.addEventListener('change', syncVoiceUI);
      syncVoiceUI();
    }
  }

  if (againBtn) {
    againBtn.addEventListener('click', function () {
      if (!form || !done) return;
      done.hidden = true;
      form.hidden = false;
      setError('');
      setBusy(false, '신청서 보내기');
      form.reset();
      clearFieldMarks();
      syncVoiceUI();
      try { form.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { form.scrollIntoView(); }
      if (businessEl) {
        try { businessEl.focus({ preventScroll: true }); } catch (e) { businessEl.focus(); }
      }
    });
  }

  /* 히어로 CTA: #apply 앵커로 부드럽게 이동(스크롤은 브라우저가 처리). PC에서는 첫 칸에 바로 입력할 수 있게 포커스 */
  var heroBtn = $('#hero-apply-btn');
  if (heroBtn) {
    heroBtn.addEventListener('click', function () {
      setTimeout(function () {
        var isWide = !!(window.matchMedia && window.matchMedia('(min-width: 980px)').matches);
        if (isWide && form && !form.hidden && businessEl) {
          try { businessEl.focus({ preventScroll: true }); } catch (e) {}
        }
      }, 450);
    });
  }

  /* ---------------------------------------------------------------
     3. 헤더 그림자
     --------------------------------------------------------------- */
  var header = $('#site-header');
  if (header) {
    var onScroll = function () {
      if (window.scrollY > 8) header.classList.add('is-scrolled');
      else header.classList.remove('is-scrolled');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
})();
