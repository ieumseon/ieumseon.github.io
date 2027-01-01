/* 이음선 (ieumseon) — 통합 상담 타임라인 (/history/)
   · 사장님 전용: ADMIN_TOKEN 으로 로그인한 브라우저에서만 상담 데이터를 불러온다
   · 고객 정보는 /api/timeline (ADMIN_TOKEN 인증) 응답으로만 화면에 그린다 — 정적 파일에 데이터 없음
   · 채널 선택 설정(전화·재통화 기억·폼·문자)은 PATCH /api/settings 로 DB(tenant_settings)에 저장된다 */
(function () {
  'use strict';

  var API_BASE = 'https://ieumseon-api.ieumseon.workers.dev';
  var TENANT = 'owner';
  var TOKEN_SESSION = 'ieumseon.history.token.session';
  var TOKEN_LOCAL = 'ieumseon.history.token.local';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  var state = {
    token: '',
    settings: null,
    webhooks: null,
    items: [],
    filter: 'all',
    q: '',
    loading: false,
    open: {},
    settingsBusy: false
  };

  /* ---------------------------------------------------------------
     공통 유틸
     --------------------------------------------------------------- */
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function weekdayKo(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (!m) return '';
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return WEEKDAYS[d.getUTCDay()] || '';
  }
  function formatPhone(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return raw ? String(raw) : '';
  }
  var CHANNEL_META = {
    call: { icon: '📞', label: '전화', cls: 'b-call' },
    form: { icon: '📝', label: '폼', cls: 'b-form' },
    sms: { icon: '💬', label: '문자', cls: 'b-sms' }
  };
  var BUSINESS_META = {
    electric: { label: '⚡ 전기', cls: 'b-electric' },
    cleaning: { label: '🧹 청소', cls: 'b-cleaning' },
    ieumseon: { label: '🎙 이음선', cls: 'b-form' },
    unknown: { label: '미분류', cls: '' }
  };

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  function copyText(text) {
    function fallback() { return legacyCopy(text); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      var clip = navigator.clipboard.writeText(text).then(function () { return true; }).catch(fallback);
      var timer = new Promise(function (resolve) { setTimeout(function () { resolve(fallback()); }, 600); });
      return Promise.race([clip, timer]);
    }
    return Promise.resolve(fallback());
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* ---------------------------------------------------------------
     인증 · API
     --------------------------------------------------------------- */
  function saveToken(token, remember) {
    try {
      sessionStorage.setItem(TOKEN_SESSION, token);
      if (remember) localStorage.setItem(TOKEN_LOCAL, token);
      else localStorage.removeItem(TOKEN_LOCAL);
    } catch (e) { /* 저장 불가 환경은 무시 */ }
  }
  function readToken() {
    try {
      return localStorage.getItem(TOKEN_LOCAL) || sessionStorage.getItem(TOKEN_SESSION) || '';
    } catch (e) { return ''; }
  }
  function clearToken() {
    try {
      sessionStorage.removeItem(TOKEN_SESSION);
      localStorage.removeItem(TOKEN_LOCAL);
    } catch (e) { /* 무시 */ }
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = { 'Accept': 'application/json' };
    if (state.token) headers['X-Admin-Token'] = state.token;
    var init = { method: opts.method || 'GET', headers: headers, cache: 'no-store' };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return fetch(API_BASE + path, init).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        return { status: res.status, ok: res.ok, data: data };
      });
    });
  }

  function showLogin(message) {
    $('#app-view').hidden = true;
    $('#login-view').hidden = false;
    closeSettings();
    var err = $('#login-error');
    if (message) { err.textContent = message; err.hidden = false; }
    else { err.hidden = true; err.textContent = ''; }
    var input = $('#admin-token');
    input.value = '';
    setTimeout(function () { try { input.focus(); } catch (e) { /* 무시 */ } }, 30);
  }

  function showApp() {
    $('#login-view').hidden = true;
    $('#app-view').hidden = false;
  }

  /* ---------------------------------------------------------------
     로그인
     --------------------------------------------------------------- */
  function login(ev) {
    if (ev) ev.preventDefault();
    var input = $('#admin-token');
    var token = (input.value || '').trim();
    var err = $('#login-error');
    if (!token) {
      err.textContent = '관리자 토큰을 입력해 주세요.';
      err.hidden = false;
      return;
    }
    var btn = $('#login-btn');
    btn.disabled = true;
    btn.textContent = '확인 중…';
    state.token = token;
    api('/api/settings?tenant_id=' + encodeURIComponent(TENANT)).then(function (r) {
      btn.disabled = false;
      btn.textContent = '로그인';
      if (r.status === 200 && r.data && r.data.ok) {
        state.settings = r.data.settings;
        state.webhooks = r.data.webhooks;
        saveToken(token, $('#remember-token').checked);
        err.hidden = true;
        input.value = '';
        showApp();
        loadTimeline();
      } else if (r.status === 401) {
        state.token = '';
        err.textContent = '토큰이 맞지 않아요. 관리자 토큰을 다시 확인해 주세요.';
        err.hidden = false;
      } else {
        state.token = '';
        err.textContent = '지금 연결이 잘 안 돼요. 잠시 뒤 다시 시도해 주세요.';
        err.hidden = false;
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '로그인';
      state.token = '';
      err.textContent = '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
      err.hidden = false;
    });
  }

  function logout(message) {
    clearToken();
    state.token = '';
    state.settings = null;
    state.webhooks = null;
    state.items = [];
    state.filter = 'all';
    state.q = '';
    state.open = {};
    $('#search').value = '';
    showLogin(message || '');
  }

  /* ---------------------------------------------------------------
     타임라인 불러오기 · 그리기
     --------------------------------------------------------------- */
  function channelEnabled(ch) {
    if (!state.settings) return ch === 'call';
    if (ch === 'call') return state.settings.enable_call !== false;
    if (ch === 'form') return state.settings.enable_form === true;
    if (ch === 'sms') return state.settings.enable_sms === true;
    return true;
  }

  function loadTimeline() {
    if (!state.token) return;
    state.loading = true;
    $('#status-line').textContent = '불러오는 중…';
    var qs = '?tenant_id=' + encodeURIComponent(TENANT) + '&limit=200';
    if (state.q) qs += '&q=' + encodeURIComponent(state.q);
    api('/api/timeline' + qs).then(function (r) {
      state.loading = false;
      if (r.status === 401) { logout('로그인이 끝났어요. 다시 로그인해 주세요.'); return; }
      if (!r.ok || !r.data || !r.data.ok) {
        $('#status-line').textContent = '타임라인을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.';
        return;
      }
      state.items = Array.isArray(r.data.groups)
        ? r.data.groups.reduce(function (acc, g) { return acc.concat(g.items || []); }, [])
        : [];
      render();
    }).catch(function () {
      state.loading = false;
      $('#status-line').textContent = '인터넷 연결이 불안정해요. 잠시 뒤 다시 시도해 주세요.';
    });
  }

  function visibleItems() {
    return state.items.filter(function (it) {
      if (!channelEnabled(it.channel)) return false;
      if (state.filter === 'all') return true;
      if (state.filter === 'call' || state.filter === 'form' || state.filter === 'sms') return it.channel === state.filter;
      if (state.filter === 'electric' || state.filter === 'cleaning') return it.business === state.filter;
      if (state.filter === 'cutoff') return it.is_cutoff === true;
      return true;
    });
  }

  function renderStats() {
    var box = $('#stats');
    box.textContent = '';
    var base = state.items.filter(function (it) { return channelEnabled(it.channel); });
    var counts = { total: base.length, call: 0, form: 0, sms: 0, cutoff: 0 };
    base.forEach(function (it) {
      counts[it.channel] = (counts[it.channel] || 0) + 1;
      if (it.is_cutoff) counts.cutoff += 1;
    });
    var cards = [{ key: 'total', label: '전체 상담', value: counts.total }];
    if (channelEnabled('call')) cards.push({ key: 'call', label: '📞 전화', value: counts.call });
    if (channelEnabled('form')) cards.push({ key: 'form', label: '📝 폼', value: counts.form });
    if (channelEnabled('sms')) cards.push({ key: 'sms', label: '💬 문자', value: counts.sms });
    cards.push({ key: 'cutoff', label: '⚠️ 끊김', value: counts.cutoff, cutoff: true });
    cards.forEach(function (c) {
      var s = el('div', 'stat' + (c.cutoff ? ' is-cutoff' : ''));
      s.appendChild(el('small', '', c.label));
      s.appendChild(el('b', '', String(c.value)));
      box.appendChild(s);
    });
  }

  function renderChips() {
    var box = $('#filter-chips');
    box.textContent = '';
    var defs = [
      { key: 'all', label: '전체', ch: null },
      { key: 'call', label: '📞 전화', ch: 'call' },
      { key: 'form', label: '📝 폼', ch: 'form' },
      { key: 'sms', label: '💬 문자', ch: 'sms' },
      { key: 'electric', label: '⚡ 전기', ch: null },
      { key: 'cleaning', label: '🧹 청소', ch: null },
      { key: 'cutoff', label: '⚠️ 끊김', ch: null }
    ];
    var base = state.items.filter(function (it) { return channelEnabled(it.channel); });
    var chipShown = {};
    defs.forEach(function (d) {
      if (d.ch && !channelEnabled(d.ch)) return; // 꺼진 채널 칩은 숨긴다
      chipShown[d.key] = true;
      var n = 0;
      base.forEach(function (it) {
        if (d.key === 'all') n += 1;
        else if (d.key === 'call' || d.key === 'form' || d.key === 'sms') { if (it.channel === d.key) n += 1; }
        else if (d.key === 'electric' || d.key === 'cleaning') { if (it.business === d.key) n += 1; }
        else if (d.key === 'cutoff') { if (it.is_cutoff) n += 1; }
      });
      var b = el('button', 'chip');
      b.type = 'button';
      b.dataset.filter = d.key;
      b.setAttribute('aria-pressed', state.filter === d.key ? 'true' : 'false');
      b.appendChild(el('span', '', d.label));
      b.appendChild(el('span', 'cnt', String(n)));
      b.addEventListener('click', function () {
        state.filter = d.key;
        render();
      });
      box.appendChild(b);
    });
    if (!chipShown[state.filter]) state.filter = 'all';
  }

  function renderItem(it) {
    var cm = CHANNEL_META[it.channel] || CHANNEL_META.call;
    var bm = BUSINESS_META[it.business] || BUSINESS_META.unknown;
    var open = !!state.open[it.id];
    var wrap = el('article', 'item' + (open ? ' open' : ''));
    wrap.dataset.id = it.id;

    var btn = el('button', 'item-btn');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');

    var top = el('div', 'item-top');
    top.appendChild(el('span', 'time', it.time_kst || '--:--'));
    top.appendChild(el('span', 'badge ' + cm.cls, cm.icon + ' ' + cm.label));
    if (bm && bm.label) top.appendChild(el('span', 'badge ' + (bm.cls || ''), bm.label));
    if (it.is_cutoff) top.appendChild(el('span', 'badge b-cutoff', '⚠️ 끊김'));
    btn.appendChild(top);

    var who = it.customer_name ? it.customer_name : (it.customer_phone ? formatPhone(it.customer_phone) : '연락처 없음');
    if (it.customer_name && it.customer_phone) who += ' · ' + formatPhone(it.customer_phone);
    btn.appendChild(el('div', 'item-who', who));
    btn.appendChild(el('p', 'item-summary', it.summary || '(요약 없음)'));
    btn.appendChild(el('div', 'item-hint', open ? '접기 ▴' : '자세히 보기 ▾'));

    btn.addEventListener('click', function () {
      if (state.open[it.id]) delete state.open[it.id];
      else state.open[it.id] = true;
      render();
      if (state.open[it.id]) {
        var again = document.querySelector('.item[data-id="' + (window.CSS && CSS.escape ? CSS.escape(it.id) : it.id) + '"] .item-btn');
        if (again) { try { again.focus({ preventScroll: true }); } catch (e) { /* 무시 */ } }
      }
    });
    wrap.appendChild(btn);

    if (open) {
      var detail = el('div', 'item-detail');
      detail.appendChild(el('pre', 'detail-pre', it.detail || '(상세 내용이 없어요)'));
      var meta = el('div', 'detail-meta');
      meta.appendChild(el('span', '', '시각 ' + (it.date_kst || '') + ' ' + (it.time_kst || '')));
      meta.appendChild(el('span', '', '경로 ' + (cm.label) + ' · ' + (it.business === 'electric' ? '전기' : it.business === 'cleaning' ? '청소' : it.business === 'ieumseon' ? '이음선' : '미분류')));
      if (it.meta && it.meta.duration_sec !== undefined && it.meta.duration_sec !== null) {
        meta.appendChild(el('span', '', '통화 ' + it.meta.duration_sec + '초'));
      }
      if (it.meta && it.meta.hangup_source) {
        meta.appendChild(el('span', '', '종료 ' + (it.meta.hangup_source === 'caller' ? '고객이 끊음' : it.meta.hangup_source)));
      }
      if (it.meta && it.meta.cutoff_reason) meta.appendChild(el('span', '', '끊김 사유 ' + it.meta.cutoff_reason));
      if (it.source_ref) meta.appendChild(el('span', '', '기록 ' + it.source_ref));
      detail.appendChild(meta);
      wrap.appendChild(detail);
    }
    return wrap;
  }

  function render() {
    renderStats();
    renderChips();
    var list = visibleItems();
    var box = $('#timeline');
    box.textContent = '';
    var empty = $('#empty');

    var status = $('#status-line');
    if (state.q) {
      status.textContent = '“' + state.q + '” 검색 결과 ' + list.length + '건';
    } else {
      status.textContent = '상담 ' + list.length + '건 · 최신순';
    }

    if (!list.length) {
      empty.hidden = false;
      empty.textContent = state.q
        ? '검색 결과가 없어요. 다른 번호·이름·내용으로 찾아보세요.'
        : (state.items.length
          ? '지금 켜 둔 채널에 표시할 상담이 없어요. 채널 설정에서 다른 채널을 켜 보세요.'
          : '아직 기록된 상담이 없어요. 전화·폼·문자 상담이 들어오면 여기에 시간순으로 쌓여요.');
      return;
    }
    empty.hidden = true;

    var groups = [];
    var byDate = {};
    list.forEach(function (it) {
      var d = it.date_kst || '날짜 없음';
      if (!byDate[d]) {
        byDate[d] = { date_kst: d, items: [] };
        groups.push(byDate[d]);
      }
      byDate[d].items.push(it);
    });

    groups.forEach(function (g) {
      var sec = el('section', 'day-group');
      var head = el('div', 'day-head');
      head.appendChild(el('h2', '', g.date_kst + (weekdayKo(g.date_kst) ? ' (' + weekdayKo(g.date_kst) + ')' : '')));
      head.appendChild(el('span', 'day-count', g.items.length + '건'));
      sec.appendChild(head);
      var dl = el('div', 'day-list');
      g.items.forEach(function (it) { dl.appendChild(renderItem(it)); });
      sec.appendChild(dl);
      box.appendChild(sec);
    });
  }

  /* ---------------------------------------------------------------
     채널 선택 설정 드로어
     --------------------------------------------------------------- */
  function openSettings() {
    renderSettings();
    $('#settings-backdrop').hidden = false;
    $('#settings-drawer').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSettings() {
    var b = $('#settings-backdrop');
    var d = $('#settings-drawer');
    if (b) b.hidden = true;
    if (d) d.hidden = true;
    document.body.style.overflow = '';
  }

  function renderSettings() {
    if (!state.settings) return;
    var map = [
      ['tg-call', 'enable_call'],
      ['tg-memory', 'enable_caller_memory'],
      ['tg-form', 'enable_form'],
      ['tg-sms', 'enable_sms']
    ];
    map.forEach(function (pair) {
      var box = $('#' + pair[0]);
      if (box) box.checked = state.settings[pair[1]] === true;
    });
    var wb = $('#webhook-box');
    wb.textContent = '';

    if (state.settings.enable_form && state.webhooks && state.webhooks.form && state.webhooks.form.url) {
      wb.appendChild(buildWebhookCard(
        '📝 폼 접수 연동 웹훅',
        '내 홈페이지 폼에서 이 주소로 POST 하면 폼 접수가 타임라인에 자동으로 쌓여요.',
        state.webhooks.form.url,
        '{\n  "business": "electric",\n  "customer_phone": "010-0000-0000",\n  "customer_name": "홍길동",\n  "summary": "현관 앞 콘센트에서 스파크가 났어요",\n  "detail": "상세 상담 내용을 여기에 적어 주세요"\n}'
      ));
    } else if (!state.settings.enable_form) {
      wb.appendChild(el('p', 'webhook-off-note', '📝 폼 접수 연동을 켜면 내 홈페이지 폼에 그대로 붙일 수 있는 전용 웹훅 주소가 나타나요.'));
    }
    if (state.settings.enable_sms && state.webhooks && state.webhooks.sms && state.webhooks.sms.url) {
      wb.appendChild(buildWebhookCard(
        '💬 문자 연동 웹훅',
        '문자 수신 서비스에서 이 주소로 POST 하면 문자 상담이 타임라인에 자동으로 쌓여요.',
        state.webhooks.sms.url,
        '{\n  "business": "cleaning",\n  "customer_phone": "010-0000-0000",\n  "customer_name": "홍길동",\n  "summary": "입주청소 32평 견적 문의",\n  "detail": "문자 원문을 여기에 적어 주세요"\n}'
      ));
    } else if (!state.settings.enable_sms) {
      wb.appendChild(el('p', 'webhook-off-note', '💬 문자 연동을 켜면 문자 수신 서비스에 붙일 전용 웹훅 주소가 나타나요.'));
    }
  }

  function buildWebhookCard(title, desc, url, sampleJson) {
    var card = el('div', 'webhook-card');
    card.appendChild(el('h3', '', title));
    card.appendChild(el('p', '', desc));
    card.appendChild(el('code', 'webhook-url', url));
    var row = el('div', 'copy-row');
    var btn = el('button', 'ghost-btn', '주소 복사');
    btn.type = 'button';
    btn.addEventListener('click', function () {
      copyText(url).then(function (ok) { toast(ok ? '웹훅 주소를 복사했어요' : '복사가 안 돼요. 주소를 길게 눌러 복사해 주세요.'); });
    });
    row.appendChild(btn);
    card.appendChild(row);
    card.appendChild(el('p', '', '보내는 본문 예시 (JSON)'));
    card.appendChild(el('code', 'sample', 'POST ' + url + '\nContent-Type: application/json\n\n' + sampleJson));
    return card;
  }

  function toggleSetting(input) {
    var key = input.dataset.setting;
    var next = input.checked;
    if (state.settingsBusy) return;
    state.settingsBusy = true;
    input.disabled = true;
    var body = { tenant_id: TENANT };
    body[key] = next;
    api('/api/settings', { method: 'PATCH', body: body }).then(function (r) {
      state.settingsBusy = false;
      input.disabled = false;
      if (r.status === 401) { logout('로그인이 끝났어요. 다시 로그인해 주세요.'); return; }
      if (!r.ok || !r.data || !r.data.ok) {
        input.checked = !next;
        toast('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
        return;
      }
      state.settings = r.data.settings;
      state.webhooks = r.data.webhooks;
      renderSettings();
      render();
      toast(next ? '켰어요 — 타임라인에 반영했어요' : '껐어요 — 타임라인에서 숨겼어요');
    }).catch(function () {
      state.settingsBusy = false;
      input.disabled = false;
      input.checked = !next;
      toast('인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    });
  }

  /* ---------------------------------------------------------------
     초기화 · 이벤트 연결
     --------------------------------------------------------------- */
  function bind() {
    $('#login-form').addEventListener('submit', login);

    $('#toggle-token').addEventListener('click', function () {
      var input = $('#admin-token');
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      this.setAttribute('aria-pressed', show ? 'true' : 'false');
      this.textContent = show ? '숨기기' : '보기';
      this.setAttribute('aria-label', show ? '토큰 숨기기' : '토큰 보기');
    });

    $('#logout').addEventListener('click', function () { logout(''); });
    $('#open-settings').addEventListener('click', openSettings);
    $('#close-settings').addEventListener('click', closeSettings);
    $('#settings-backdrop').addEventListener('click', closeSettings);

    var searchTimer = null;
    $('#search').addEventListener('input', function () {
      var v = this.value.trim();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        if (v === state.q) return;
        state.q = v;
        loadTimeline();
      }, 280);
    });

    Array.prototype.forEach.call(document.querySelectorAll('.switch input[data-setting]'), function (box) {
      box.addEventListener('change', function () { toggleSetting(box); });
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('#settings-drawer').hidden) closeSettings();
    });
  }

  function init() {
    bind();
    var token = readToken();
    if (!token) { showLogin(''); return; }
    state.token = token;
    api('/api/settings?tenant_id=' + encodeURIComponent(TENANT)).then(function (r) {
      if (r.status === 200 && r.data && r.data.ok) {
        state.settings = r.data.settings;
        state.webhooks = r.data.webhooks;
        showApp();
        loadTimeline();
      } else if (r.status === 401) {
        clearToken();
        state.token = '';
        showLogin('저장된 로그인이 끝났어요. 다시 로그인해 주세요.');
      } else {
        showApp();
        loadTimeline();
      }
    }).catch(function () {
      showLogin('인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
