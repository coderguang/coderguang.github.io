/**
 * royalchen Blog Service REST Client (GitHub Login · Views · Comments · World Chat History)
 * - Base URL: prod https://game.royalchen.com/blog/api · local http://127.0.0.1:21100/blog/api
 *   · override ?api=<url> · ?api=off disables every request
 * - Every fetch uses credentials:'include' + 4s AbortController timeout; writes are POST + application/json
 * - Silent graceful degradation: never throws, never spams the console; reads return data|null,
 *   writes return { ok, data, code, msg, retryAfter } structured results
 * - One network failure puts the client into a short offline back-off so a dead backend costs one request
 */

const VISITOR_KEY = 'royalchen_visitor_id';
const LOGIN_PENDING_KEY = 'royalchen_login_pending';
const TIMEOUT_MS = 4000;
const OFFLINE_BACKOFF_MS = 60000;
const STATS_TTL_MS = 30000;
const VIEW_REPORT_TTL_MS = 10 * 60 * 1000;
const BEIJING_OFFSET_MS = 8 * 3600 * 1000;

const LOGIN_ERROR_TEXT = {
  access_denied: '已取消 GitHub 授权',
  state_invalid: '登录校验已过期，请重新登录',
  state_expired: '登录校验已过期，请重新登录',
  banned: '该账号已被禁止登录',
  oauth_not_configured: 'GitHub 登录暂未开放',
  github_error: 'GitHub 服务暂时不可用，请稍后重试',
};

export function ResolveApiBase() {
  try {
    const qs = new URLSearchParams(window.location.search);
    const override = qs.get('api');
    if (override === 'off' || override === '0') return null;
    if (override && /^https?:\/\//i.test(override)) return override.replace(/\/+$/, '');
    const host = window.location.hostname;
    if (host === '127.0.0.1' || host === 'localhost') return 'http://127.0.0.1:21100/blog/api';
    if (host === 'royalchen.com' || host.endsWith('.royalchen.com')) return 'https://game.royalchen.com/blog/api';
    return null;
  } catch {
    return null;
  }
}

/** 987 → "987" · 1234 → "1.2k" · 34567 → "3.5万" · 123456789 → "1.2亿" */
export function FormatCount(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  const trim = (x) => x.toFixed(1).replace(/\.0$/, '');
  if (v < 1000) return String(v);
  if (v < 10000) return `${trim(v / 1000)}k`;
  if (v < 100000000) return `${trim(v / 10000)}万`;
  return `${trim(v / 100000000)}亿`;
}

function beijingParts(ts) {
  const d = new Date(Number(ts) + BEIJING_OFFSET_MS);
  const p2 = (x) => String(x).padStart(2, '0');
  return {
    y: d.getUTCFullYear(),
    mo: p2(d.getUTCMonth() + 1),
    d: p2(d.getUTCDate()),
    h: p2(d.getUTCHours()),
    mi: p2(d.getUTCMinutes()),
    s: p2(d.getUTCSeconds()),
  };
}

/** Full Beijing datetime "YYYY-MM-DD HH:mm:ss" (tooltip) */
export function FormatBeijingFull(ts) {
  if (!Number.isFinite(Number(ts)) || !ts) return '';
  const p = beijingParts(ts);
  return `${p.y}-${p.mo}-${p.d} ${p.h}:${p.mi}:${p.s}`;
}

/** Compact Beijing time: today "HH:mm", same year "MM-DD HH:mm", older "YYYY-MM-DD" (or always MM-DD HH:mm) */
export function FormatShortTime(ts, { yearAware = false } = {}) {
  if (!Number.isFinite(Number(ts)) || !ts) return '';
  const p = beijingParts(ts);
  const now = beijingParts(Date.now());
  if (p.y === now.y && p.mo === now.mo && p.d === now.d) return `${p.h}:${p.mi}`;
  if (yearAware && p.y !== now.y) return `${p.y}-${p.mo}-${p.d}`;
  return `${p.mo}-${p.d} ${p.h}:${p.mi}`;
}

/**
 * Resolve current real-time FX cycle in Beijing time (UTC+8), matching blog backend rules:
 * - 05:00-08:59 -> dawn (晨曦)
 * - 09:00-16:59 -> noon (晴昼)
 * - 17:00-19:59 -> golden (落日)
 * - 20:00-04:59 -> starlight (星夜, 00:00-04:59 stays in previous day's starlight cycle!)
 */
export function GetBeijingTodCycle(nowMs = Date.now()) {
  const bjt = new Date(Number(nowMs) + BEIJING_OFFSET_MS);
  const hour = bjt.getUTCHours();
  const p2 = (x) => String(x).padStart(2, '0');
  const fmtDay = (dt) => `${dt.getUTCFullYear()}-${p2(dt.getUTCMonth() + 1)}-${p2(dt.getUTCDate())}`;

  if (hour >= 5 && hour < 9) {
    const day = fmtDay(bjt);
    return { preset: 'dawn', cycleId: `${day}:dawn`, label: '晨曦', rangeLabel: '05:00-09:00' };
  }
  if (hour >= 9 && hour < 17) {
    const day = fmtDay(bjt);
    return { preset: 'noon', cycleId: `${day}:noon`, label: '晴昼', rangeLabel: '09:00-17:00' };
  }
  if (hour >= 17 && hour < 20) {
    const day = fmtDay(bjt);
    return { preset: 'golden', cycleId: `${day}:golden`, label: '落日', rangeLabel: '17:00-20:00' };
  }
  const cycleDt = hour < 5 ? new Date(bjt.getTime() - 24 * 3600 * 1000) : bjt;
  const day = fmtDay(cycleDt);
  return { preset: 'starlight', cycleId: `${day}:starlight`, label: '星夜', rangeLabel: '20:00-05:00' };
}

function makeVisitorId() {
  const arr = new Uint8Array(16);
  try {
    crypto.getRandomValues(arr);
  } catch {
    for (let i = 0; i < arr.length; i++) arr[i] = (Math.random() * 256) | 0;
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class BlogApi {
  constructor({ notify } = {}) {
    this.notify = notify;
    this.base = ResolveApiBase();
    this.enabled = Boolean(this.base);
    this.available = null; // null = unknown, true = reachable, false = offline back-off
    this.me = null;
    this.meLoaded = false;

    this._offlineUntil = 0;
    this._mePromise = null;
    this._statsMap = null;
    this._statsVer = '';
    this._statsAt = -Infinity;
    this._statsPromise = null;
    this._viewReported = new Map();
    this._meListeners = new Set();
    this._statsListeners = new Set();

    this.visitorId = this._loadVisitorId();
    this.loginError = this._consumeLoginErrorHash();
    if (this.loginError) {
      try { sessionStorage.removeItem(LOGIN_PENDING_KEY); } catch {}
      const code = this.loginError;
      setTimeout(() => this.notify?.(LOGIN_ERROR_TEXT[code] || `GitHub 登录失败（${code}）`), 600);
    }
  }

  // ---------------------------------------------------------------- identity & lifecycle

  _loadVisitorId() {
    try {
      const cur = localStorage.getItem(VISITOR_KEY);
      if (cur && /^[0-9a-f]{32}$/.test(cur)) return cur;
      const fresh = makeVisitorId();
      localStorage.setItem(VISITOR_KEY, fresh);
      return fresh;
    } catch {
      return makeVisitorId();
    }
  }

  /** Strip "#login_error=<code>" (possibly appended after an existing hash) from the URL; returns the code */
  _consumeLoginErrorHash() {
    try {
      const hash = window.location.hash || '';
      const m = hash.match(/[#&?]login_error=([^&#]*)/);
      if (!m) return null;
      let code = 'unknown';
      try { code = decodeURIComponent(m[1]) || 'unknown'; } catch {}
      let rest = hash.replace(/[#&?]login_error=[^&#]*/, '');
      if (rest === '#') rest = '';
      if (rest && !rest.startsWith('#')) rest = `#${rest.replace(/^[&?]/, '')}`;
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}${rest}`);
      return code.replace(/[^\w.-]/g, '').slice(0, 48) || 'unknown';
    } catch {
      return null;
    }
  }

  isLoggedIn() {
    return Boolean(this.me);
  }

  isAdmin() {
    return this.me?.role === 'admin';
  }

  onMeChange(cb) {
    this._meListeners.add(cb);
    return () => this._meListeners.delete(cb);
  }

  onStatsChange(cb) {
    this._statsListeners.add(cb);
    return () => this._statsListeners.delete(cb);
  }

  _emit(set, payload) {
    for (const cb of set) {
      try { cb(payload); } catch (err) { console.warn('[BlogApi] listener failed:', err); }
    }
  }

  /** Update identity from any trusted source (REST /auth/me or WS welcome "me") */
  SetMe(user) {
    const next = user && typeof user === 'object' && user.uid ? user : null;
    const prevKey = this.me ? `${this.me.uid}:${this.me.role}:${this.me.avatar}` : '';
    const nextKey = next ? `${next.uid}:${next.role}:${next.avatar}` : '';
    this.me = next;
    this.meLoaded = true;
    if (prevKey !== nextKey) this._emit(this._meListeners, this.me);
  }

  /** Called when another channel (e.g. WS welcome) proves the backend is reachable again */
  MarkReachable() {
    if (!this.enabled) return;
    const wasOffline = this.available === false;
    this._offlineUntil = 0;
    if (wasOffline) this.available = null;
    return wasOffline;
  }

  // ---------------------------------------------------------------- transport

  async _request(method, path, { query = null, body = null, cache = 'default' } = {}) {
    if (!this.enabled) return { ok: false, code: 'disabled', msg: 'api disabled' };
    if (performance.now() < this._offlineUntil) return { ok: false, code: 'offline', msg: 'backend offline' };

    let url = `${this.base}${path}`;
    if (query) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      }
      const s = qs.toString();
      if (s) url += `?${s}`;
    }

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
    const init = { method, credentials: 'include', cache, signal: ctrl?.signal };
    if (body !== null) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(url, init);
    } catch (err) {
      clearTimeout(timer);
      const timeout = err?.name === 'AbortError';
      this.available = false;
      this._offlineUntil = performance.now() + (timeout ? OFFLINE_BACKOFF_MS / 3 : OFFLINE_BACKOFF_MS);
      return { ok: false, code: timeout ? 'timeout' : 'offline', msg: timeout ? 'request timeout' : 'network error' };
    }

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    } finally {
      clearTimeout(timer);
    }
    this.available = true;

    if (!payload || typeof payload !== 'object') {
      return { ok: false, status: res.status, code: res.ok ? 'bad_response' : `http_${res.status}`, msg: 'invalid response' };
    }
    if (res.ok && Number(payload.errcode) === 0) {
      return { ok: true, status: res.status, data: payload.data ?? null, etag: res.headers.get('ETag') || '' };
    }
    return {
      ok: false,
      status: res.status,
      errcode: Number(payload.errcode) || res.status,
      code: String(payload.msg || `http_${res.status}`),
      msg: String(payload.msg || ''),
      retryAfter: Number(payload.retry_after) || 0,
    };
  }

  // ---------------------------------------------------------------- auth

  /** GET /auth/me → User | null (null also when the service is unreachable; see this.available) */
  async GetMe() {
    if (!this.enabled) {
      this.meLoaded = true;
      return null;
    }
    if (this._mePromise) return this._mePromise;
    this._mePromise = (async () => {
      const res = await this._request('GET', '/auth/me', { cache: 'no-store' });
      if (res.ok) {
        this.SetMe(res.data);
        let pending = false;
        try {
          pending = sessionStorage.getItem(LOGIN_PENDING_KEY) === '1';
          sessionStorage.removeItem(LOGIN_PENDING_KEY);
        } catch {}
        if (pending && this.me) this.notify?.(`已通过 GitHub 登录：${this.me.login}`);
      } else {
        this.meLoaded = true;
      }
      return this.me;
    })();
    try {
      return await this._mePromise;
    } finally {
      this._mePromise = null;
    }
  }

  /** Redirect to GitHub OAuth; returns false when the service is disabled */
  Login() {
    if (!this.enabled) {
      this.notify?.('登录服务暂不可用');
      return false;
    }
    let ret = window.location.href;
    try {
      const u = new URL(ret);
      u.hash = (u.hash || '').replace(/[#&?]login_error=[^&#]*/, '');
      if (u.hash === '#') u.hash = '';
      ret = u.toString();
    } catch {}
    try { sessionStorage.setItem(LOGIN_PENDING_KEY, '1'); } catch {}
    window.location.href = `${this.base}/auth/github/login?return=${encodeURIComponent(ret)}`;
    return true;
  }

  /** POST /auth/logout → { ok } result; clears local identity on success */
  async Logout() {
    const res = await this._request('POST', '/auth/logout', { body: {} });
    if (res.ok) this.SetMe(null);
    return res;
  }

  // ---------------------------------------------------------------- views & stats

  getStatsMap() {
    return this._statsMap;
  }

  getPostStat(slug) {
    const v = this._statsMap?.get(slug);
    return v ? { views: Number(v[0]) || 0, comments: Number(v[1]) || 0 } : null;
  }

  /** GET /stats → Map<slug, [views, comments]> | null (30s memory cache + browser ETag revalidation) */
  async FetchStats({ force = false } = {}) {
    if (!this.enabled) return null;
    if (!force && this._statsMap && performance.now() - this._statsAt < STATS_TTL_MS) return this._statsMap;
    if (this._statsPromise) return this._statsPromise;
    this._statsPromise = (async () => {
      // cache:'no-cache' lets the browser send If-None-Match itself (no custom header → no extra CORS preflight)
      const res = await this._request('GET', '/stats', { cache: this._statsMap ? 'no-cache' : 'default' });
      if (!res.ok || !res.data || typeof res.data.posts !== 'object') return this._statsMap;
      this._statsAt = performance.now();
      const ver = String(res.data.ver || res.etag || '');
      if (this._statsMap && ver && ver === this._statsVer) return this._statsMap;
      const map = new Map();
      for (const [slug, pair] of Object.entries(res.data.posts)) {
        if (Array.isArray(pair)) map.set(slug, [Number(pair[0]) || 0, Number(pair[1]) || 0]);
      }
      this._statsMap = map;
      this._statsVer = ver;
      this._emit(this._statsListeners, map);
      return map;
    })();
    try {
      return await this._statsPromise;
    } finally {
      this._statsPromise = null;
    }
  }

  _patchStat(slug, { views, comments } = {}) {
    if (!slug) return;
    if (!this._statsMap) this._statsMap = new Map();
    const cur = this._statsMap.get(slug) || [0, 0];
    const next = [
      Number.isFinite(views) ? views : cur[0],
      Number.isFinite(comments) ? comments : cur[1],
    ];
    if (next[0] === cur[0] && next[1] === cur[1] && this._statsMap.has(slug)) return;
    this._statsMap.set(slug, next);
    this._emit(this._statsListeners, this._statsMap);
  }

  /** POST /view → { slug, views, counted } | null (client-side de-dup for 10 minutes per slug) */
  async ReportView(slug) {
    if (!this.enabled || !slug) return null;
    const prev = this._viewReported.get(slug);
    if (prev && performance.now() - prev.at < VIEW_REPORT_TTL_MS) {
      const stat = this.getPostStat(slug);
      return { slug, views: stat ? stat.views : prev.views, counted: false, cached: true };
    }
    const res = await this._request('POST', '/view', { body: { slug, visitor_id: this.visitorId } });
    if (!res.ok || !res.data) return null;
    const views = Number(res.data.views) || 0;
    this._viewReported.set(slug, { at: performance.now(), views });
    this._patchStat(slug, { views });
    return { slug, views, counted: Boolean(res.data.counted) };
  }

  // ---------------------------------------------------------------- comments

  /** GET /comments → { items, next_cursor, total } | null */
  async ListComments(slug, cursor = '', limit = 20) {
    if (!slug) return null;
    const res = await this._request('GET', '/comments', { query: { slug, cursor, limit }, cache: 'no-store' });
    if (!res.ok || !res.data) return null;
    const data = res.data;
    const total = Number(data.total);
    if (Number.isFinite(total) && !cursor) this._patchStat(slug, { comments: total });
    return {
      items: Array.isArray(data.items) ? data.items : [],
      next_cursor: data.next_cursor || null,
      total: Number.isFinite(total) ? total : 0,
    };
  }

  /** POST /comments → { ok, data: { comment, pending }, code, msg, retryAfter } */
  async PostComment(slug, content, parentId = '', nickname = '') {
    const body = { slug, content: String(content || ''), parent_id: parentId || '' };
    const cleanNick = String(nickname || '').trim();
    if (cleanNick) body.nickname = cleanNick;
    const res = await this._request('POST', '/comments', { body });
    if (res.ok && res.data && !res.data.pending) {
      const stat = this.getPostStat(slug);
      if (stat) this._patchStat(slug, { comments: stat.comments + 1 });
    }
    if (!res.ok && res.code === 'login_required') this.SetMe(null);
    return res;
  }

  /** Admin: POST /comments/status (0 pending · 1 visible · 2 hidden · 3 deleted) → { ok, data: { ok, comments } } */
  async SetCommentStatus(id, status, slug = '') {
    const res = await this._request('POST', '/comments/status', { body: { id, status: Number(status) } });
    if (res.ok && slug && Number.isFinite(Number(res.data?.comments))) {
      this._patchStat(slug, { comments: Number(res.data.comments) });
    }
    return res;
  }

  /** Admin: GET /admin/comments?status=&cursor=&limit= → { items, next_cursor, pending_count } | null */
  async AdminListComments(status = '0', cursor = '', limit = 20) {
    const res = await this._request('GET', '/admin/comments', {
      query: { status, cursor, limit },
      cache: 'no-store',
    });
    if (!res.ok || !res.data) return null;
    return {
      items: Array.isArray(res.data.items) ? res.data.items : [],
      next_cursor: res.data.next_cursor || null,
      pending_count: Number(res.data.pending_count) || 0,
    };
  }

  /** Admin: GET /admin/bans → { uid, banned }[] | null */
  async AdminListBans() {
    const res = await this._request('GET', '/admin/bans', { cache: 'no-store' });
    if (!res.ok || !res.data) return null;
    return Array.isArray(res.data.items) ? res.data.items : [];
  }

  /** Admin: POST /admin/ban { uid, banned } → { ok, data, code } */
  async AdminSetBan(uid, banned) {
    return this._request('POST', '/admin/ban', { body: { uid: String(uid || '').trim(), banned: Boolean(banned) } });
  }

  // ---------------------------------------------------------------- world chat

  /** GET /chat/recent → ChatMsg[] (old → new) | null */
  async RecentChat(limit = 10, before = '') {
    const res = await this._request('GET', '/chat/recent', { query: { limit, before }, cache: 'no-store' });
    if (!res.ok || !res.data) return null;
    return Array.isArray(res.data.items) ? res.data.items : [];
  }

  // ---------------------------------------------------------------- NPC likes & synced real-time FX

  /** GET /npc/likes?npc=<id> → { npc, likes } | null */
  async GetNpcLikes(npcId = 'everest_mc_kid') {
    const res = await this._request('GET', '/npc/likes', { query: { npc: npcId }, cache: 'no-store' });
    if (!res.ok || !res.data) return null;
    return {
      npc: String(res.data.npc || npcId),
      likes: Math.max(0, Math.floor(Number(res.data.likes) || 0)),
    };
  }

  /** POST /npc/like { npc, visitor_id } → { ok, data: { npc, likes }, code, retryAfter } */
  async LikeNpc(npcId = 'everest_mc_kid') {
    return this._request('POST', '/npc/like', {
      body: { npc: String(npcId || 'everest_mc_kid'), visitor_id: this.visitorId },
    });
  }

  /** GET /fx → { preset, mode, cycle_id, auto_preset, updated_by, updated_at } | null */
  async GetFxState() {
    const res = await this._request('GET', '/fx', { cache: 'no-store' });
    if (!res.ok || !res.data || typeof res.data.preset !== 'string') return null;
    return res.data;
  }

  /** POST /fx { preset, visitor_id } → { ok, data, code, retryAfter } */
  async SwitchFx(preset) {
    return this._request('POST', '/fx', {
      body: { preset: String(preset || ''), visitor_id: this.visitorId },
    });
  }
}
