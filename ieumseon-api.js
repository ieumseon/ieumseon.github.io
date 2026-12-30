/*!
 * 이음선 (ieumseon) — 프론트엔드 API 어댑터 (window.IeumseonAPI) v1.0.0
 * ---------------------------------------------------------------------
 * · v7 배포가 끝난 뒤 site/ 에 이 파일을 넣고 <script src="ieumseon-api.js" defer></script>
 *   한 줄만 추가하면 돼요. (기존 app.js · studio.js 는 그대로 둬도 깨지지 않아요)
 * · SUPABASE_URL · SUPABASE_ANON_KEY · WORKER_BASE_URL 이 비어 있으면
 *   자동으로 "로컬 베타 모드(local-beta)"로 폴백 → 지금 사이트 그대로 동작 (깨짐 0%)
 * · 값이 채워지면 Supabase Auth(매직링크·비밀번호 가입) · Storage 업로드 ·
 *   DB 랭킹 · 좋아요 · 070 적용 신청이 실제 클라우드로 전환돼요.
 *
 * 설정 방법 (둘 중 하나)
 *   1) <script>window.IEUMSEON_CONFIG = { SUPABASE_URL: '...', SUPABASE_ANON_KEY: '...', WORKER_BASE_URL: '...' };</script>
 *   2) <meta name="ieumseon-supabase-url" content="..."> 등 meta 태그 3개
 *   ※ ieumseon-config.example.js 파일을 참고하세요.
 *
 * 주의: 여기에는 비밀값(서비스 롤 키 · API 키)을 절대 넣지 않아요.
 *       anon key 는 공개용 키이고, 실제 보호는 Supabase RLS + Cloudflare Worker 가 맡아요.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
  var AUTH_STORAGE_KEY = 'ieumseon.auth.v1';
  var LOCAL_LIKES_KEY = 'ieumseon.likes.local.v1';
  var TRIAL_STORAGE_KEY = 'ieumseon.trial.v1';
  var TRIAL_DAYS_DEFAULT = 5;
  var DAY_MS = 24 * 60 * 60 * 1000;
  var DEFAULT_DEMO_NUMBER = '070-5278-0328';

  var loadedAt = Date.now();

  /* -----------------------------------------------------------------
   * 1. 설정 읽기 · 모드 판정
   * ----------------------------------------------------------------- */
  function trimSlash(s) {
    return typeof s === 'string' ? s.replace(/\/+$/, '') : '';
  }

  function readMeta(name) {
    try {
      if (typeof document === 'undefined') return '';
      var el = document.querySelector('meta[name="' + name + '"]');
      return el && el.getAttribute ? String(el.getAttribute('content') || '').trim() : '';
    } catch (e) { return ''; }
  }

  function isHttpUrl(u) {
    return typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u);
  }

  function normalizeConfig(src) {
    src = src || {};
    var out = {
      SUPABASE_URL: trimSlash(src.SUPABASE_URL || src.supabaseUrl || ''),
      SUPABASE_ANON_KEY: String(src.SUPABASE_ANON_KEY || src.supabaseAnonKey || '').trim(),
      WORKER_BASE_URL: trimSlash(src.WORKER_BASE_URL || src.workerBaseUrl || '')
    };
    if (out.SUPABASE_URL && !isHttpUrl(out.SUPABASE_URL)) out.SUPABASE_URL = '';
    if (out.WORKER_BASE_URL && !isHttpUrl(out.WORKER_BASE_URL)) out.WORKER_BASE_URL = '';
    return out;
  }

  function readInitialConfig() {
    var fromGlobal = global.IEUMSEON_CONFIG && typeof global.IEUMSEON_CONFIG === 'object'
      ? global.IEUMSEON_CONFIG : {};
    var merged = {
      SUPABASE_URL: fromGlobal.SUPABASE_URL || readMeta('ieumseon-supabase-url'),
      SUPABASE_ANON_KEY: fromGlobal.SUPABASE_ANON_KEY || readMeta('ieumseon-supabase-anon-key'),
      WORKER_BASE_URL: fromGlobal.WORKER_BASE_URL || readMeta('ieumseon-worker-base-url')
    };
    return normalizeConfig(merged);
  }

  var config = readInitialConfig();

  function isEnabled() {
    return Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && config.WORKER_BASE_URL);
  }

  function mode() {
    return isEnabled() ? 'cloud' : 'local-beta';
  }

  function configure(next) {
    config = normalizeConfig({
      SUPABASE_URL: next && next.SUPABASE_URL !== undefined ? next.SUPABASE_URL : config.SUPABASE_URL,
      SUPABASE_ANON_KEY: next && next.SUPABASE_ANON_KEY !== undefined ? next.SUPABASE_ANON_KEY : config.SUPABASE_ANON_KEY,
      WORKER_BASE_URL: next && next.WORKER_BASE_URL !== undefined ? next.WORKER_BASE_URL : config.WORKER_BASE_URL
    });
    return state();
  }

  function state() {
    return {
      version: VERSION,
      mode: mode(),
      enabled: isEnabled(),
      supabaseUrl: config.SUPABASE_URL,
      workerBaseUrl: config.WORKER_BASE_URL,
      hasAnonKey: Boolean(config.SUPABASE_ANON_KEY)
    };
  }

  /* -----------------------------------------------------------------
   * 2. 작은 도우미
   * ----------------------------------------------------------------- */
  function isEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(String(v || '').trim());
  }

  function rawFetch(url, options) {
    if (typeof fetch !== 'function') {
      return Promise.resolve({ ok: false, status: 0, data: { error: 'fetch_unavailable' } });
    }
    var opts = options || {};
    return fetch(url, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
        return { ok: res.ok, status: res.status, data: data };
      });
    }).catch(function () {
      return { ok: false, status: 0, data: { error: 'network_error' } };
    });
  }

  function pickError(r, fallback) {
    var d = (r && r.data) || {};
    return d.error_description || d.msg || d.message || d.error || fallback || 'request_failed';
  }

  /* -----------------------------------------------------------------
   * 3. 세션 (Supabase 로그인 토큰) — 내 브라우저 localStorage 에만 저장
   * ----------------------------------------------------------------- */
  var sessionCache;
  var refreshing = null;
  var authListeners = [];

  function storageGet(key) {
    try { return global.localStorage ? global.localStorage.getItem(key) : null; } catch (e) { return null; }
  }
  function storageSet(key, val) {
    try {
      if (!global.localStorage) return;
      if (val === null) global.localStorage.removeItem(key);
      else global.localStorage.setItem(key, val);
    } catch (e) { /* 저장 공간이 막혀 있으면 조용히 무시 */ }
  }

  /* -----------------------------------------------------------------
   * 2-1. 신청 건 이용 기간 (내부 계산용 · 화면 문구 없음)
   *   · 신청 접수 시각(trial_started_at) 기준 5일
   *   · active_until = trial_started_at + trial_days
   * ----------------------------------------------------------------- */
  function addDaysIso(iso, days) {
    var t = Date.parse(iso);
    if (!isFinite(t)) t = Date.now();
    return new Date(t + days * DAY_MS).toISOString();
  }

  function normalizeTrial(src) {
    src = src || {};
    var days = Number(src.trialDays || src.trial_days);
    if (!isFinite(days) || days < 1) days = TRIAL_DAYS_DEFAULT;
    var startedAt = src.trialStartedAt || src.trial_started_at || src.startedAt || '';
    if (!startedAt || !isFinite(Date.parse(startedAt))) startedAt = new Date().toISOString();
    var activeUntil = src.activeUntil || src.active_until || src.expiresAt || src.expires_at || '';
    if (!activeUntil || !isFinite(Date.parse(activeUntil))) activeUntil = addDaysIso(startedAt, days);
    return { trialDays: days, trialStartedAt: startedAt, activeUntil: activeUntil };
  }

  /** 신청 접수 직후 이 브라우저에 이용 기간을 기억한다 (내부 값 · 화면에 쓰지 않아도 됨) */
  function rememberTrial(info) {
    info = info || {};
    var t = normalizeTrial(info);
    var rec = {
      applicationId: info.applicationId || info.id || null,
      trialDays: t.trialDays,
      trialStartedAt: t.trialStartedAt,
      activeUntil: t.activeUntil,
      source: info.source || 'cloud',
      savedAt: new Date().toISOString()
    };
    storageSet(TRIAL_STORAGE_KEY, JSON.stringify(rec));
    return rec;
  }

  /** 이 브라우저에 기억된 이용 기간의 현재 상태 (없으면 null) */
  function getTrialStatus(now) {
    var raw = storageGet(TRIAL_STORAGE_KEY);
    if (!raw) return null;
    var rec;
    try { rec = JSON.parse(raw); } catch (e) { return null; }
    if (!rec || typeof rec !== 'object' || !rec.activeUntil) return null;
    var t = normalizeTrial(rec);
    var nowMs = now === undefined ? Date.now() : Number(now);
    var leftMs = Date.parse(t.activeUntil) - nowMs;
    return {
      applicationId: rec.applicationId || null,
      trialDays: t.trialDays,
      trialStartedAt: t.trialStartedAt,
      activeUntil: t.activeUntil,
      active: leftMs > 0,
      daysLeft: Math.max(0, Math.ceil(leftMs / DAY_MS)),
      source: rec.source || null
    };
  }

  function clearTrial() {
    storageSet(TRIAL_STORAGE_KEY, null);
  }

  /** 신청 행(created_at)에서 이용 만료 시각을 계산하는 도우미 */
  function computeActiveUntil(startedAt, trialDays) {
    var days = Number(trialDays);
    if (!isFinite(days) || days < 1) days = TRIAL_DAYS_DEFAULT;
    return addDaysIso(startedAt || new Date().toISOString(), days);
  }

  function loadSessionFromStorage() {
    var raw = storageGet(AUTH_STORAGE_KEY);
    if (!raw) return null;
    try {
      var s = JSON.parse(raw);
      if (!s || typeof s.access_token !== 'string' || !s.access_token) return null;
      return s;
    } catch (e) { return null; }
  }

  function getSession() {
    if (sessionCache === undefined) sessionCache = loadSessionFromStorage();
    return sessionCache;
  }

  function emitAuth(event, session) {
    for (var i = 0; i < authListeners.length; i++) {
      try { authListeners[i](event || 'AUTH_CHANGE', session || null); } catch (e) { /* listener 오류는 무시 */ }
    }
  }

  function setSession(session, event) {
    sessionCache = session || null;
    storageSet(AUTH_STORAGE_KEY, session ? JSON.stringify(session) : null);
    if (event !== null && event !== undefined) emitAuth(event, sessionCache);
  }

  function onAuthChange(fn) {
    if (typeof fn !== 'function') return function () {};
    authListeners.push(fn);
    return function () {
      var idx = authListeners.indexOf(fn);
      if (idx !== -1) authListeners.splice(idx, 1);
    };
  }

  try {
    if (global.addEventListener) {
      global.addEventListener('storage', function (ev) {
        if (ev && ev.key === AUTH_STORAGE_KEY) {
          sessionCache = loadSessionFromStorage();
          emitAuth(sessionCache ? 'SIGNED_IN' : 'SIGNED_OUT', sessionCache);
        }
      });
    }
  } catch (e) { /* 무시 */ }

  function sessionFromAuthResponse(data) {
    if (!data || typeof data.access_token !== 'string' || !data.access_token) return null;
    var nowSec = Math.floor(Date.now() / 1000);
    var expiresAt = Number(data.expires_at);
    if (!isFinite(expiresAt) || expiresAt <= 0) {
      var expiresIn = Number(data.expires_in);
      expiresAt = nowSec + (isFinite(expiresIn) ? expiresIn : 3600);
    }
    var user = null;
    if (data.user && typeof data.user === 'object' && data.user.id) {
      user = { id: String(data.user.id) };
      if (typeof data.user.email === 'string') user.email = data.user.email;
    }
    return {
      access_token: data.access_token,
      refresh_token: typeof data.refresh_token === 'string' ? data.refresh_token : null,
      expires_at: expiresAt,
      user: user
    };
  }

  function isExpired(session) {
    if (!session || !session.access_token) return true;
    if (!session.expires_at) return false;
    return Number(session.expires_at) * 1000 <= Date.now() + 30000;
  }

  function authRequest(path, options) {
    options = options || {};
    var headers = { apikey: config.SUPABASE_ANON_KEY };
    if (options.token) headers.Authorization = 'Bearer ' + options.token;
    var init = { method: options.method || 'GET', headers: headers };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    return rawFetch(config.SUPABASE_URL + path, init);
  }

  function refreshSession() {
    var s = getSession();
    if (!isEnabled() || !s || !s.refresh_token) return Promise.resolve(null);
    if (refreshing) return refreshing;
    refreshing = authRequest('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: s.refresh_token }
    }).then(function (r) {
      refreshing = null;
      if (!r.ok || !r.data || !r.data.access_token) {
        setSession(null, 'SIGNED_OUT');
        return null;
      }
      var next = sessionFromAuthResponse(r.data);
      if (s.user && next && !next.user) next.user = s.user;
      setSession(next, 'TOKEN_REFRESHED');
      return next;
    });
    return refreshing;
  }

  function ensureValidSession() {
    var s = getSession();
    if (!s) return Promise.resolve(null);
    if (!isExpired(s)) return Promise.resolve(s);
    if (!s.refresh_token) { setSession(null, 'SIGNED_OUT'); return Promise.resolve(null); }
    return refreshSession().then(function (ns) { return ns && !isExpired(ns) ? ns : null; });
  }

  function getAccessToken() {
    if (!isEnabled()) return Promise.resolve(null);
    return ensureValidSession().then(function (s) { return s ? s.access_token : null; });
  }

  function fetchUserWithToken(token) {
    return authRequest('/auth/v1/user', { token: token }).then(function (r) {
      if (!r.ok || !r.data || !r.data.id) return null;
      var u = { id: String(r.data.id) };
      if (typeof r.data.email === 'string') u.email = r.data.email;
      return u;
    });
  }

  /* -----------------------------------------------------------------
   * 4. 인증 (이메일 매직링크 · 비밀번호 가입/로그인 · 로그아웃)
   * ----------------------------------------------------------------- */
  function signInWithMagicLink(email, options) {
    options = options || {};
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', error: 'cloud_not_configured' });
    var addr = String(email || '').trim();
    if (!isEmail(addr)) return Promise.resolve({ ok: false, mode: 'cloud', error: 'invalid_email' });
    var redirectTo = options.redirectTo || ((global.location && global.location.origin + global.location.pathname) || '');
    var path = '/auth/v1/otp' + (redirectTo ? '?redirect_to=' + encodeURIComponent(redirectTo) : '');
    return authRequest(path, {
      method: 'POST',
      body: { email: addr, create_user: true }
    }).then(function (r) {
      return { ok: r.ok, mode: 'cloud', sent: r.ok, status: r.status, error: r.ok ? null : pickError(r, 'magic_link_failed') };
    });
  }

  function signUpWithPassword(email, password, profile) {
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', error: 'cloud_not_configured' });
    var addr = String(email || '').trim();
    if (!isEmail(addr)) return Promise.resolve({ ok: false, mode: 'cloud', error: 'invalid_email' });
    if (typeof password !== 'string' || password.length < 6) {
      return Promise.resolve({ ok: false, mode: 'cloud', error: 'weak_password' });
    }
    profile = profile || {};
    return authRequest('/auth/v1/signup', {
      method: 'POST',
      body: {
        email: addr,
        password: password,
        data: {
          display_name: String(profile.displayName || ''),
          business_type: String(profile.businessType || '')
        }
      }
    }).then(function (r) {
      if (!r.ok) return { ok: false, mode: 'cloud', status: r.status, error: pickError(r, 'sign_up_failed') };
      var session = sessionFromAuthResponse(r.data);
      if (session) {
        setSession(session, 'SIGNED_IN');
        return { ok: true, mode: 'cloud', needsEmailConfirm: false, session: session };
      }
      return { ok: true, mode: 'cloud', needsEmailConfirm: true, session: null };
    });
  }

  function signInWithPassword(email, password) {
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', error: 'cloud_not_configured' });
    var addr = String(email || '').trim();
    if (!isEmail(addr) || typeof password !== 'string' || !password) {
      return Promise.resolve({ ok: false, mode: 'cloud', error: 'invalid_credentials' });
    }
    return authRequest('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: addr, password: password }
    }).then(function (r) {
      if (!r.ok) return { ok: false, mode: 'cloud', status: r.status, error: pickError(r, 'sign_in_failed') };
      var session = sessionFromAuthResponse(r.data);
      if (!session) return { ok: false, mode: 'cloud', error: 'sign_in_failed' };
      setSession(session, 'SIGNED_IN');
      return { ok: true, mode: 'cloud', session: session };
    });
  }

  function signOut() {
    if (!isEnabled()) return Promise.resolve({ ok: true, mode: 'local-beta' });
    var s = getSession();
    var done = function () {
      setSession(null, 'SIGNED_OUT');
      return { ok: true, mode: 'cloud' };
    };
    if (!s || !s.access_token) { return Promise.resolve(done()); }
    return authRequest('/auth/v1/logout', { method: 'POST', token: s.access_token }).then(done);
  }

  function parseAuthParams(str) {
    if (!str) return null;
    var out = {};
    var parts = str.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var kv = parts[i].split('=');
      var k = decodeURIComponent(kv[0].replace(/\+/g, ' '));
      var v = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
      out[k] = v;
    }
    return out;
  }

  function stripAuthParams() {
    try {
      if (!global.history || !global.history.replaceState || !global.location) return;
      var loc = global.location;
      var search = loc.search || '';
      if (search) {
        var q = search.replace(/^\?/, '').split('&').filter(function (p) {
          return p && !/^(access_token|refresh_token|expires_in|expires_at|token_type|type|provider_token|error|error_code|error_description)=/.test(p);
        });
        search = q.length ? '?' + q.join('&') : '';
      }
      var hash = loc.hash || '';
      if (/access_token|refresh_token|error_description/.test(hash)) hash = '';
      if (search !== loc.search || hash !== loc.hash) {
        global.history.replaceState(null, '', loc.pathname + search + hash);
      }
    } catch (e) { /* 무시 */ }
  }

  /** 매직링크로 돌아왔을 때 URL(#access_token=...)을 읽어 세션을 저장한다 */
  function handleAuthCallback() {
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', error: 'cloud_not_configured' });
    var loc = global.location || {};
    var hashStr = (loc.hash || '').replace(/^#/, '');
    var queryStr = (loc.search || '').replace(/^\?/, '');
    var params = null;
    if (/access_token=|error_description=|error=/.test(hashStr)) params = parseAuthParams(hashStr);
    else if (/access_token=|error_description=/.test(queryStr)) params = parseAuthParams(queryStr);

    if (!params) return Promise.resolve({ ok: true, mode: 'cloud', handled: false, session: getSession() });

    if (params.error_description || params.error) {
      stripAuthParams();
      return Promise.resolve({ ok: false, mode: 'cloud', handled: true, error: params.error_description || params.error });
    }

    if (!params.access_token) return Promise.resolve({ ok: true, mode: 'cloud', handled: false, session: getSession() });

    var session = sessionFromAuthResponse({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
      expires_in: params.expires_in
    });
    if (!session) {
      stripAuthParams();
      return Promise.resolve({ ok: false, mode: 'cloud', handled: true, error: 'invalid_session' });
    }
    setSession(session, 'SIGNED_IN');
    stripAuthParams();
    return fetchUserWithToken(session.access_token).then(function (u) {
      if (u) { session.user = u; setSession(session, null); }
      return { ok: true, mode: 'cloud', handled: true, session: session };
    });
  }

  function getUser() {
    if (!isEnabled()) return Promise.resolve(null);
    return ensureValidSession().then(function (s) {
      if (!s) return null;
      if (s.user && s.user.id) return s.user;
      return fetchUserWithToken(s.access_token).then(function (u) {
        if (u) { s.user = u; setSession(s, null); }
        return u;
      });
    });
  }

  /* -----------------------------------------------------------------
   * 5. 프로필 · 3단계 분리 동의 저장
   *    patch: { displayName, businessType, phone070,
   *             agreedService:bool, agreedAiTraining:bool, agreedRevenueShare:bool }
   * ----------------------------------------------------------------- */
  function restRequest(path, options) {
    options = options || {};
    var headers = { apikey: config.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + options.token };
    if (options.prefer) headers.Prefer = options.prefer;
    var init = { method: options.method || 'GET', headers: headers };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    return rawFetch(config.SUPABASE_URL + path, init);
  }

  function getProfile() {
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', profile: null });
    return ensureValidSession().then(function (s) {
      if (!s) return { ok: false, mode: 'cloud', error: 'auth_required', profile: null };
      var select = 'user_id,display_name,business_type,agreed_service_at,agreed_ai_training_at,agreed_revenue_share_at,phone_070,updated_at';
      return restRequest('/rest/v1/profiles?user_id=eq.' + encodeURIComponent(s.user.id) + '&select=' + select, { token: s.access_token })
        .then(function (r) {
          if (!r.ok) return { ok: false, mode: 'cloud', error: pickError(r, 'profile_load_failed'), profile: null };
          return { ok: true, mode: 'cloud', profile: Array.isArray(r.data) ? (r.data[0] || null) : null };
        });
    });
  }

  function updateProfile(patch) {
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', profile: null });
    patch = patch || {};
    return ensureValidSession().then(function (s) {
      if (!s) return { ok: false, mode: 'cloud', error: 'auth_required', profile: null };
      var body = {};
      if (typeof patch.displayName === 'string') body.display_name = patch.displayName.slice(0, 40);
      if (typeof patch.businessType === 'string') body.business_type = patch.businessType.slice(0, 40);
      if (typeof patch.phone070 === 'string') body.phone_070 = patch.phone070.trim() || null;
      var nowIso = new Date().toISOString();
      if (patch.agreedService === true) body.agreed_service_at = nowIso;
      if (patch.agreedAiTraining === true) body.agreed_ai_training_at = nowIso;
      if (patch.agreedRevenueShare === true) body.agreed_revenue_share_at = nowIso;
      if (patch.agreedService === false) body.agreed_service_at = null;
      if (patch.agreedAiTraining === false) body.agreed_ai_training_at = null;
      if (patch.agreedRevenueShare === false) body.agreed_revenue_share_at = null;
      if (!Object.keys(body).length) return getProfile();
      return restRequest('/rest/v1/profiles?user_id=eq.' + encodeURIComponent(s.user.id), {
        method: 'PATCH',
        token: s.access_token,
        prefer: 'return=representation',
        body: body
      }).then(function (r) {
        if (!r.ok) return { ok: false, mode: 'cloud', error: pickError(r, 'profile_update_failed'), profile: null };
        return { ok: true, mode: 'cloud', profile: Array.isArray(r.data) ? (r.data[0] || null) : null };
      });
    });
  }

  /* -----------------------------------------------------------------
   * 6. 클라우드 API (Cloudflare Worker)
   * ----------------------------------------------------------------- */
  function workerFetch(path, options) {
    options = options || {};
    var headers = {};
    if (options.token) headers.Authorization = 'Bearer ' + options.token;
    if (options.json !== undefined) headers['Content-Type'] = 'application/json';
    var init = { method: options.method || 'GET', headers: headers };
    if (options.json !== undefined) init.body = JSON.stringify(options.json);
    if (options.body !== undefined) init.body = options.body;
    return rawFetch(config.WORKER_BASE_URL + path, init);
  }

  function health() {
    if (!isEnabled()) {
      return Promise.resolve({ ok: true, mode: 'local-beta', service: 'ieumseon-api', version: VERSION });
    }
    return workerFetch('/api/health').then(function (r) {
      var d = r.data || {};
      return { ok: Boolean(r.ok && d.ok), mode: 'cloud', status: r.status, service: d.service, version: d.version, features: d.features || null, limits: d.limits || null, error: d.error || null };
    });
  }

  /** 공개 랭킹 조회 → { ok, mode, items: [{ rank, id, name, species, recStyle, recEffect, score, likesCount, audioSec, audioUrl, createdAt }] } */
  function getRanking(options) {
    options = options || {};
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', items: [], fallback: true });
    var limit = Number(options.limit);
    var query = (isFinite(limit) && limit > 0) ? '?limit=' + Math.min(100, Math.floor(limit)) : '';
    return workerFetch('/api/ranking' + query).then(function (r) {
      var d = r.data || {};
      if (!r.ok || !d.ok) return { ok: false, mode: 'cloud', items: [], status: r.status, error: d.error || 'ranking_failed' };
      return { ok: true, mode: 'cloud', items: Array.isArray(d.items) ? d.items : [], audioSignedTtl: d.audioSignedTtl || null };
    });
  }

  /* 소리 녹음 Blob 형식 정리 (audio/x-wav 등 브라우저별 이름을 Worker 표준 MIME 으로) */
  function normalizeAudioBlob(blob) {
    if (!blob || typeof blob.size !== 'number') return null;
    var raw = String(blob.type || '').split(';')[0].trim().toLowerCase();
    var table = {
      'audio/wav': { mime: 'audio/wav', ext: 'wav' },
      'audio/x-wav': { mime: 'audio/wav', ext: 'wav' },
      'audio/wave': { mime: 'audio/wav', ext: 'wav' },
      'audio/webm': { mime: 'audio/webm', ext: 'webm' },
      'audio/ogg': { mime: 'audio/ogg', ext: 'ogg' },
      'audio/mp4': { mime: 'audio/mp4', ext: 'mp4' },
      'audio/x-m4a': { mime: 'audio/mp4', ext: 'mp4' },
      'audio/m4a': { mime: 'audio/mp4', ext: 'mp4' }
    };
    var m = table[raw] || { mime: '', ext: '' };
    if (!m.mime) {
      // 브라우저가 type 을 비워 보낸 경우 파일 앞 4바이트로 추정
      return { blob: blob, mime: raw, ext: '' };
    }
    var normalized = blob.type === m.mime ? blob : new Blob([blob], { type: m.mime });
    return { blob: normalized, mime: m.mime, ext: m.ext };
  }

  function numOrNull() {
    for (var i = 0; i < arguments.length; i++) {
      var n = Number(arguments[i]);
      if (arguments[i] !== null && arguments[i] !== undefined && arguments[i] !== '' && isFinite(n)) return n;
    }
    return null;
  }

  /**
   * 2.5초 녹음 업로드 (로그인 필요)
   * input: { audioBlob, audioSec, species, name, isFirstGoose, x, y, isPublic, analysis, recStyle, recEffect,
   *          f0Hz, rmsDb, snrDb, density, brightness, score }
   */
  function uploadCreature(input) {
    input = input || {};
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', skipped: true, reason: 'cloud_not_configured' });
    var norm = normalizeAudioBlob(input.audioBlob);
    if (!norm) return Promise.resolve({ ok: false, mode: 'cloud', error: 'audio_required' });
    if (!norm.ext) return Promise.resolve({ ok: false, mode: 'cloud', error: 'unsupported_audio_type' });

    return getAccessToken().then(function (token) {
      if (!token) return { ok: false, mode: 'cloud', error: 'auth_required' };
      var analysis = input.analysis || {};
      var fd = new FormData();
      fd.append('audio', norm.blob, 'clip.' + norm.ext);
      fd.append('species', String(input.species || 'goose'));
      fd.append('name', String(input.name || '내 거위'));
      fd.append('is_first_goose', input.isFirstGoose ? 'true' : 'false');
      if (typeof input.x === 'number' && isFinite(input.x)) fd.append('x', String(input.x));
      if (typeof input.y === 'number' && isFinite(input.y)) fd.append('y', String(input.y));

      var sec = numOrNull(input.audioSec);
      fd.append('audio_sec', String(sec !== null ? sec : 2.5));

      var f0 = numOrNull(input.f0Hz, analysis.f0 && analysis.f0.hz);
      var rms = numOrNull(input.rmsDb, analysis.volume && analysis.volume.rmsDb);
      var snr = numOrNull(input.snrDb, analysis.volume && analysis.volume.snrDb);
      var density = numOrNull(input.density, analysis.density && analysis.density.pct);
      var brightness = numOrNull(input.brightness, analysis.timbre && analysis.timbre.brightness);
      var score = numOrNull(input.score, analysis.score);
      if (f0 !== null) fd.append('f0_hz', String(f0));
      if (rms !== null) fd.append('rms_db', String(rms));
      if (snr !== null) fd.append('snr_db', String(snr));
      if (density !== null) fd.append('density', String(density));
      if (brightness !== null) fd.append('brightness', String(brightness));
      if (score !== null) fd.append('score', String(score));

      var recStyle = input.recStyle || (analysis.style && analysis.style.name) || '';
      var recEffect = input.recEffect || analysis.zoneName || (analysis.style && (analysis.style.zoneName || analysis.style.zone)) || '';
      if (recStyle) fd.append('rec_style', String(recStyle));
      if (recEffect) fd.append('rec_effect', String(recEffect));
      fd.append('is_public', input.isPublic ? 'true' : 'false');

      return workerFetch('/api/creatures/upload', {
        method: 'POST',
        token: token,
        body: fd
      }).then(function (r) {
        var d = r.data || {};
        return {
          ok: Boolean(r.ok && d.ok),
          mode: 'cloud',
          status: r.status,
          creature: d.creature || null,
          audioUrl: d.audioUrl || null,
          audioExpiresIn: d.audioExpiresIn || null,
          error: d.error || (r.ok ? null : 'upload_failed')
        };
      });
    });
  }

  function readLocalLikes() {
    try {
      var raw = storageGet(LOCAL_LIKES_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch (e) { return {}; }
  }

  /** 좋아요 토글 → { ok, mode, liked, likesCount } */
  function toggleLike(creatureId) {
    var id = String(creatureId || '');
    if (!id) return Promise.resolve({ ok: false, error: 'invalid_creature_id' });
    if (!isEnabled()) {
      // 로컬 베타 모드: 이 브라우저에만 좋아요를 기억해 둔다
      var map = readLocalLikes();
      var next = !map[id];
      if (next) map[id] = true; else delete map[id];
      storageSet(LOCAL_LIKES_KEY, JSON.stringify(map));
      return Promise.resolve({ ok: true, mode: 'local-beta', local: true, liked: next, likesCount: null, creatureId: id });
    }
    return getAccessToken().then(function (token) {
      if (!token) return { ok: false, mode: 'cloud', error: 'auth_required' };
      return workerFetch('/api/creatures/' + encodeURIComponent(id) + '/like', {
        method: 'POST',
        token: token
      }).then(function (r) {
        var d = r.data || {};
        return {
          ok: Boolean(r.ok && d.ok),
          mode: 'cloud',
          status: r.status,
          liked: Boolean(d.liked),
          likesCount: d.likesCount === undefined ? null : d.likesCount,
          creatureId: id,
          error: d.error || (r.ok ? null : 'like_failed')
        };
      });
    });
  }

  /**
   * 070 AI 상담원 적용 신청 저장
   * payload: { businessName, phone, industry, desiredVoice, existing070, audioSummary,
   *            consented10pct, consentVersion, website(허니팟·비워 둠), elapsedMs }
   */
  function applyVoiceApplication(payload) {
    payload = payload || {};
    if (!isEnabled()) return Promise.resolve({ ok: false, mode: 'local-beta', skipped: true, reason: 'cloud_not_configured' });

    var body = {
      business_name: String(payload.businessName || payload.business_name || ''),
      phone: String(payload.phone || ''),
      industry: String(payload.industry || ''),
      desired_voice: String(payload.desiredVoice || payload.desired_voice || ''),
      existing_070: String(payload.existing070 || payload.existing_070 || ''),
      audio_summary: String(payload.audioSummary || payload.audio_summary || ''),
      consented_10pct: (payload.consented10pct === true || payload.consented_10pct === true),
      consent_version: String(payload.consentVersion || payload.consent_version || 'v1'),
      trial_days: TRIAL_DAYS_DEFAULT,
      website: String(payload.website || ''), // 허니팟 — 사람은 항상 빈 값
      elapsed_ms: typeof payload.elapsedMs === 'number' ? payload.elapsedMs : Math.max(0, Date.now() - loadedAt)
    };

    return ensureValidSession().then(function (s) {
      return workerFetch('/api/applications', {
        method: 'POST',
        token: s ? s.access_token : '',
        json: body
      }).then(function (r) {
        var d = r.data || {};
        var ok = Boolean(r.ok && d.ok);
        var t = normalizeTrial({
          trialDays: d.trial_days,
          trialStartedAt: d.trial_started_at,
          activeUntil: d.active_until || d.expires_at
        });
        var rec = null;
        if (ok) {
          rec = rememberTrial({
            applicationId: d.id || null,
            trialDays: t.trialDays,
            trialStartedAt: t.trialStartedAt,
            activeUntil: t.activeUntil,
            source: 'cloud'
          });
        }
        return {
          ok: ok,
          mode: 'cloud',
          status: r.status,
          id: d.id || null,
          applicationStatus: d.status || null,
          trialDays: t.trialDays,
          trialStartedAt: t.trialStartedAt,
          activeUntil: t.activeUntil,
          expiresAt: t.activeUntil,
          trialReceipt: rec,
          trial: ok ? getTrialStatus() : null,
          error: d.error || (r.ok ? null : 'application_failed')
        };
      });
    });
  }

  /** 공개 라이브 체험 번호 안내 (API 키는 절대 내려오지 않음) */
  function getDemoCallInfo() {
    if (!isEnabled()) {
      return Promise.resolve({
        ok: true,
        mode: 'local-beta',
        number: DEFAULT_DEMO_NUMBER,
        tel: 'tel:' + DEFAULT_DEMO_NUMBER.replace(/[^\d]/g, ''),
        label: '이음선 라이브 체험 번호',
        hours: '24시간'
      });
    }
    return workerFetch('/api/demo/call-info', { method: 'POST' }).then(function (r) {
      var d = r.data || {};
      if (!r.ok || !d.ok) {
        return {
          ok: false,
          mode: 'cloud',
          number: DEFAULT_DEMO_NUMBER,
          tel: 'tel:' + DEFAULT_DEMO_NUMBER.replace(/[^\d]/g, ''),
          error: d.error || 'demo_call_failed'
        };
      }
      return {
        ok: true,
        mode: 'cloud',
        number: d.number || DEFAULT_DEMO_NUMBER,
        tel: d.tel || ('tel:' + (d.number || DEFAULT_DEMO_NUMBER).replace(/[^\d]/g, '')),
        label: d.label || '이음선 라이브 체험 번호',
        hours: d.hours || '24시간',
        note: d.note || null
      };
    });
  }

  /* -----------------------------------------------------------------
   * 7. 공개 전역 객체
   * ----------------------------------------------------------------- */
  var IeumseonAPI = {
    version: VERSION,
    configure: configure,
    state: state,
    mode: mode,
    isEnabled: isEnabled,
    onAuthChange: onAuthChange,
    getSession: getSession,
    getUser: getUser,
    getAccessToken: getAccessToken,
    handleAuthCallback: handleAuthCallback,
    signInWithMagicLink: signInWithMagicLink,
    signUpWithPassword: signUpWithPassword,
    signInWithPassword: signInWithPassword,
    signOut: signOut,
    getProfile: getProfile,
    updateProfile: updateProfile,
    health: health,
    getRanking: getRanking,
    uploadCreature: uploadCreature,
    toggleLike: toggleLike,
    applyVoiceApplication: applyVoiceApplication,
    submitApplication: applyVoiceApplication,
    trialDays: TRIAL_DAYS_DEFAULT,
    rememberTrial: rememberTrial,
    getTrialStatus: getTrialStatus,
    clearTrial: clearTrial,
    computeActiveUntil: computeActiveUntil,
    getDemoCallInfo: getDemoCallInfo
  };

  global.IeumseonAPI = IeumseonAPI;

  // 매직링크로 돌아오면 자동으로 세션을 저장해 둔다 (실패해도 사이트는 그대로)
  if (isEnabled() && global.location && /access_token=|error_description=/.test((global.location.hash || '') + (global.location.search || ''))) {
    try { handleAuthCallback(); } catch (e) { /* 무시 */ }
  }
})(typeof window !== 'undefined' ? window : globalThis);
