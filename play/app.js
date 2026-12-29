/* 이음선 (ieumseon) — 요금 계산기 · 사전 신청 폼 · 스크롤 모션 */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function won(n) {
    return '₩' + Math.round(n).toLocaleString('ko-KR');
  }
  function rateWon(n) {
    return '₩' + (Number.isInteger(n) ? n.toLocaleString('ko-KR') : n.toFixed(1));
  }

  /* ---------------------------------------------------------------
     1. 요금 계산기
     - 기존 콘솔: 월 기본 플랜 + 모델 단가 × 전체 통화 분 + 포함량 초과 통신료
     - 이음선: 통신 실비(번호 + 수신 + 발신) + 이음선 AI 이용료
       · 오픈소스·미니: 구독 없이 저가 모델 실비
       · 노을·GPT-Live: 얼리버드 구독(노을급 AI 사용료 포함)
       · Anna Kim: 얼리버드 구독 + 프리미엄 음성 실비 차액
     --------------------------------------------------------------- */
  var CONSOLE_BASE = 5000;       // 한국AI통신 Individual 월 기본 (KAT Cloud 개인 5,500)
  var CONSOLE_INCLUDED_IN = 500;  // 포함 수신 분
  var CONSOLE_INCLUDED_OUT = 50;  // 포함 발신 분
  var TEL_NUMBER = 1220;         // 070 번호 유지비 (540~1,900 중간값)
  var TEL_IN = 2.6;              // 수신 통화료 (2.1~3.1 중간값)
  var TEL_OUT = 28.5;            // 발신 통화료 (26~31 중간값)
  var IEUM_SUB = 9900;           // 얼리버드 구독 예상가
  var PREMIUM_DIFF = 93;         // Anna Kim 191 - 노을 98

  var MODELS = {
    mini:  { label: '오픈소스·미니', rate: 39,  mode: 'pass' },
    noeul: { label: '노을',         rate: 98,  mode: 'sub' },
    anna:  { label: 'Anna Kim',     rate: 191, mode: 'subdiff' }
  };

  var inEl = $('#in-min');
  var outEl = $('#out-min');
  var inVal = $('#in-val');
  var outVal = $('#out-val');
  var oldLines = $('#old-lines');
  var newLines = $('#new-lines');
  var oldTotal = $('#old-total');
  var newTotal = $('#new-total');
  var saveBar = $('#save-bar');

  function lineHtml(title, sub, amount) {
    return '<div class="line"><dt>' + title + (sub ? '<span class="rate">' + sub + '</span>' : '') + '</dt><dd>' + won(amount) + '</dd></div>';
  }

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

    inVal.textContent = inMin.toLocaleString('ko-KR');
    outVal.textContent = outMin.toLocaleString('ko-KR');
    paintRange(inEl);
    paintRange(outEl);

    // 기존 AI 통신 콘솔 직접 결제
    var oldModel = model.rate * mins;
    var inOver = Math.max(0, inMin - CONSOLE_INCLUDED_IN);
    var outOver = Math.max(0, outMin - CONSOLE_INCLUDED_OUT);
    var oldInFee = inOver * TEL_IN;
    var oldOutFee = outOver * TEL_OUT;
    var oldSum = CONSOLE_BASE + oldModel + oldInFee + oldOutFee;

    var oldHtml = '';
    oldHtml += lineHtml('월 기본 플랜', '070 1개 · 수신 500분 · 발신 50분 포함', CONSOLE_BASE);
    oldHtml += lineHtml('AI 모델 사용료', rateWon(model.rate) + ' × ' + mins + '분', oldModel);
    if (inOver > 0 || outOver > 0) {
      var overSub = [];
      if (inOver > 0) overSub.push('수신 ' + inOver + '분');
      if (outOver > 0) overSub.push('발신 ' + outOver + '분');
      oldHtml += lineHtml('포함량 초과 통신료', overSub.join(' · '), oldInFee + oldOutFee);
    }
    oldLines.innerHTML = oldHtml;

    // 이음선 베타 목표가
    var telIn = inMin * TEL_IN;
    var telOut = outMin * TEL_OUT;
    var newHtml = '';
    newHtml += '<p class="group-label">통신 실비 · 사장님 명의 070 직접 결제</p>';
    newHtml += lineHtml('070 번호 유지비', '', TEL_NUMBER);
    newHtml += lineHtml('수신 통화료', rateWon(TEL_IN) + ' × ' + inMin + '분', telIn);
    newHtml += lineHtml('발신 통화료', rateWon(TEL_OUT) + ' × ' + outMin + '분', telOut);
    newHtml += '<p class="group-label">이음선 AI 이용료</p>';

    var aiSum = 0;
    if (model.mode === 'pass') {
      aiSum = model.rate * mins;
      newHtml += lineHtml('저가 모델 실비', rateWon(model.rate) + ' × ' + mins + '분 · 구독 없이', aiSum);
    } else if (model.mode === 'sub') {
      aiSum = IEUM_SUB;
      newHtml += lineHtml('얼리버드 구독 (예상)', '노을급 AI 사용료 포함', IEUM_SUB);
    } else {
      var diff = PREMIUM_DIFF * mins;
      aiSum = IEUM_SUB + diff;
      newHtml += lineHtml('얼리버드 구독 (예상)', '노을급 AI 사용료 포함', IEUM_SUB);
      newHtml += lineHtml('프리미엄 음성 실비 차액', rateWon(PREMIUM_DIFF) + ' × ' + mins + '분', diff);
    }
    newLines.innerHTML = newHtml;

    var newSum = TEL_NUMBER + telIn + telOut + aiSum;

    oldTotal.textContent = won(oldSum);
    newTotal.textContent = won(newSum);

    // 절약 안내
    var gap = oldSum - newSum;
    saveBar.classList.remove('is-save', 'is-more', 'is-even');
    if (gap > 0) {
      var pct = oldSum > 0 ? Math.round((gap / oldSum) * 100) : 0;
      saveBar.classList.add('is-save');
      saveBar.innerHTML = '이 통화량이면 이음선이 <strong>월 ' + won(gap) + '</strong> 더 싸요 <span class="pct">(약 ' + pct + '% 절약)</span>';
    } else if (gap < 0) {
      saveBar.classList.add('is-more');
      saveBar.innerHTML = '이 통화량에서는 기존 콘솔이 <strong>월 ' + won(-gap) + '</strong> 더 저렴해요 <span class="pct">(이음선 구독료가 고정으로 들어가요)</span>';
    } else {
      saveBar.classList.add('is-even');
      saveBar.innerHTML = '이 통화량에서는 두 요금이 비슷해요.';
    }
  }

  if (inEl && outEl) {
    inEl.addEventListener('input', compute);
    outEl.addEventListener('input', compute);
    $$('input[name="model"]').forEach(function (r) { r.addEventListener('change', compute); });
    compute();
  }

  /* ---------------------------------------------------------------
     2. 사전 신청 폼 (FormSubmit)
     - 유효성 검사를 통과하면 숨은 iframe(ieum-sink)으로 폼을 보낸다.
     - FormSubmit이 _next(같은 주소의 ?sent=1#apply)로 넘겨 주면 iframe의
       load 이벤트에서 접수 완료 화면을 띄운다.
     - JS가 없으면 폼이 그대로 FormSubmit으로 넘어가 thanks.html에서 끝난다.
     --------------------------------------------------------------- */
  var form = $('#apply-form');
  var done = $('#apply-done');
  var errEl = $('#form-error');
  var submitBtn = $('#apply-submit');
  var againBtn = $('#apply-again');
  var sink = $('#ieum-sink');
  var nextInput = form ? form.querySelector('input[name="_next"]') : null;

  function isEmailLike(v) {
    return /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v);
  }
  function isPhoneLike(v) {
    var compact = v.replace(/[\s\-().]/g, '');
    if (/^\+?82\d{8,10}$/.test(compact)) return true;
    return /^0\d{8,10}$/.test(compact);
  }
  function setFieldError(el, on) {
    if (!el) return;
    if (on) el.classList.add('field-error'); else el.classList.remove('field-error');
  }

  if (form) {
    var industry = $('#f-industry');
    var volume = $('#f-volume');
    var contact = $('#f-contact');
    var note = $('#f-note');
    var honey = $('#f-honey');
    var submitting = false;
    var submitTimer = null;

    [industry, volume, contact].forEach(function (el) {
      el.addEventListener('input', function () { setFieldError(el, false); });
      el.addEventListener('change', function () { setFieldError(el, false); });
    });

    function resetSubmitState() {
      if (submitTimer) { clearTimeout(submitTimer); submitTimer = null; }
      submitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = '사전 신청 보내기';
    }

    function showDone() {
      resetSubmitState();
      form.reset();
      form.hidden = true;
      done.hidden = false;
      errEl.hidden = true;
      if (done.scrollIntoView) done.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function showSendError(message) {
      resetSubmitState();
      errEl.textContent = message;
      errEl.hidden = false;
    }

    if (sink) {
      sink.addEventListener('load', function () {
        if (!submitting) return;
        var href = '';
        var search = '';
        try { href = sink.contentWindow.location.href; search = sink.contentWindow.location.search; } catch (e) { href = ''; }
        if (!href || href.indexOf('about:blank') === 0) return;
        if (href.indexOf(location.origin) === 0 && /[?&]sent=1(&|$)/.test(search)) {
          showDone();
          try { history.replaceState(null, '', location.pathname + location.search + '#apply'); } catch (e) {}
          return;
        }
        showSendError('지금은 전송이 되지 않았어요. 잠시 뒤 다시 한 번 눌러 주세요.');
      });
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (submitting) return;
      errEl.hidden = true;
      errEl.textContent = '';

      var problems = [];
      var firstBad = null;
      setFieldError(industry, false);
      setFieldError(volume, false);
      setFieldError(contact, false);

      if (!industry.value) { problems.push('업종을 골라 주세요.'); setFieldError(industry, true); firstBad = firstBad || industry; }
      if (!volume.value) { problems.push('원하시는 월 통화량을 골라 주세요.'); setFieldError(volume, true); firstBad = firstBad || volume; }
      var contactVal = contact.value.trim();
      if (!contactVal) {
        problems.push('연락처를 남겨 주세요.');
        setFieldError(contact, true);
        firstBad = firstBad || contact;
      } else if (!isEmailLike(contactVal) && !isPhoneLike(contactVal)) {
        problems.push('연락처를 전화번호나 이메일 형식으로 남겨 주세요.');
        setFieldError(contact, true);
        firstBad = firstBad || contact;
      }

      if (problems.length) {
        errEl.textContent = problems.join(' ');
        errEl.hidden = false;
        if (firstBad) firstBad.focus();
        return;
      }

      // 허니팟에 값이 차 있으면 실제 사람이 보낸 것이 아니라고 보고 조용히 접수 화면만 보여준다.
      if (honey && honey.value) {
        form.hidden = true;
        done.hidden = false;
        return;
      }

      submitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = '보내는 중이에요...';
      errEl.hidden = true;
      if (nextInput) nextInput.value = location.origin + location.pathname + '?sent=1#apply';
      form.setAttribute('target', 'ieum-sink');

      if (submitTimer) clearTimeout(submitTimer);
      submitTimer = setTimeout(function () {
        if (!submitting) return;
        showSendError('응답이 조금 늦어지고 있어요. 잠시 뒤에도 화면이 그대로라면 다시 한 번 눌러 주세요.');
      }, 25000);

      try {
        form.submit();
      } catch (e) {
        showSendError('지금은 전송이 되지 않았어요. 잠시 뒤 다시 한 번 눌러 주세요.');
      }
    });

    if (againBtn) {
      againBtn.addEventListener('click', function () {
        done.hidden = true;
        form.hidden = false;
        errEl.hidden = true;
        resetSubmitState();
        if (form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        industry.focus();
      });
    }
  }

  /* ---------------------------------------------------------------
     3. 스크롤 등장 모션 · 헤더 그림자
     --------------------------------------------------------------- */
  var revealEls = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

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
