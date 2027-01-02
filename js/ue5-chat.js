/**
 * Bottom-Left World Chat Panel (homepage + 3D RPG mode) with merged Blogger Host NPC greetings
 * - Anonymous: latest 10 messages (live, trimmed to 10) + "GitHub 登录后发言" button
 * - Logged in: 1..200 char input (Enter to send), scroll-up history paging via REST (cap 100), admin delete (×)
 * - Host NPC arrival / new-visitor / [E] dialogue lines render as a local-only pinned gold system message
 * - 3D mode: Enter focuses the input, Esc blurs it; movement keys never leak into the player while typing
 * - All user text is rendered through textContent only
 */
import { FormatShortTime, FormatBeijingFull } from './ue5-blog-api.js?v=v38';

const ANON_LIMIT = 10;
const USER_LIMIT = 100;
const PAGE_LIMIT = 50;
const MAX_LEN = 200;
const SEND_COOLDOWN_MS = 2000;
const COLLAPSE_KEY = 'royalchen_chat_collapsed';

const GH_MARK_SVG =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';

const CHAT_ERROR_TEXT = {
  login_required: '需要先使用 GitHub 登录才能发言',
  too_long: `消息过长（最多 ${MAX_LEN} 字）`,
  empty: '消息不能为空',
  banned: '你已被禁言，暂时无法发言',
  blocked: '消息包含不当内容，未发送',
  duplicate: '请不要重复发送相同内容',
  forbidden: '没有权限执行该操作',
  not_found: '该消息已不存在',
  offline: '聊天服务未连接，请稍后再试',
};

export { GH_MARK_SVG };

/** Reliably drop focus from a text field (blur + disabled-toggle fallback + deferred re-check) */
export function ForceBlur(el) {
  if (!el) return;
  el.blur();
  if (document.activeElement === el) {
    const wasDisabled = el.disabled;
    el.disabled = true;
    el.disabled = wasDisabled;
  }
  setTimeout(() => {
    if (document.activeElement === el) el.blur();
  }, 0);
}

export function SafeAvatarUrl(url) {
  return typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(url) ? url : '';
}

/** Build an avatar <img> (https only) that degrades to an initial-letter badge on error */
export function BuildAvatar(url, login, className) {
  const wrap = document.createElement('span');
  wrap.className = `${className} ue-avatar`;
  const initial = document.createElement('span');
  initial.className = 'ue-avatar-initial';
  initial.textContent = String(login || '?').trim().charAt(0).toUpperCase() || '?';
  wrap.appendChild(initial);
  const safe = SafeAvatarUrl(url);
  if (safe) {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = safe;
    img.addEventListener('error', () => img.remove(), { once: true });
    wrap.appendChild(img);
  }
  return wrap;
}

function chatErrorText(code, retryAfter) {
  if (code === 'rate_limited') {
    const s = Math.max(1, Math.ceil(Number(retryAfter) || 2));
    return `发送太快了，请 ${s} 秒后再试`;
  }
  return CHAT_ERROR_TEXT[code] || `发送失败（${code || '未知错误'}）`;
}

function compareMsg(a, b) {
  const ta = Number(a.ts) || 0;
  const tb = Number(b.ts) || 0;
  if (ta !== tb) return ta - tb;
  return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;
}

export class WorldChatPanel {
  constructor({ api, rpg = null, sound = null, notify = null, onEnterRpg = null }) {
    this.api = api;
    this.rpg = rpg;
    this.sound = sound;
    this.notify = notify;
    this.onEnterRpg = onEnterRpg;
    this.net = null;
    this.connected = false;

    this.messages = [];
    this.msgEls = new Map();
    this.hasMoreHistory = true;
    this.loadingOlder = false;
    this.unread = 0;
    this.newBelow = 0;
    this._lastSendAt = -Infinity;
    this._lastSentText = '';
    this._hintTimer = null;
    this._pinFreshTimer = null;
    this._restLoaded = false;

    this.elRoot = document.getElementById('world-chat');
    this.elToggle = document.getElementById('wc-toggle');
    this.elPreview = document.getElementById('wc-preview');
    this.elUnread = document.getElementById('wc-unread');
    this.elBody = document.getElementById('wc-body');
    this.elPinned = document.getElementById('wc-pinned');
    this.elPinnedText = document.getElementById('wc-pinned-text');
    this.elPinnedClose = document.getElementById('wc-pinned-close');
    this.elRpgCta = document.getElementById('wc-rpg-cta');
    this.elList = document.getElementById('wc-list');
    this.elHistoryHint = document.getElementById('wc-history-hint');
    this.elEmpty = document.getElementById('wc-empty');
    this.elNewBelow = document.getElementById('wc-new-below');
    this.elHint = document.getElementById('wc-hint');
    this.elLoginBtn = document.getElementById('wc-login-btn');
    this.elForm = document.getElementById('wc-form');
    this.elInput = document.getElementById('wc-input');
    this.elCounter = document.getElementById('wc-counter');
    this.elSend = document.getElementById('wc-send');
    this.elOffline = document.getElementById('wc-offline');
    if (!this.elRoot) return;

    let collapsed = null;
    this._hasUserPref = false;
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      if (saved === '1' || saved === '0') {
        collapsed = saved === '1';
        this._hasUserPref = true;
      }
    } catch {}
    if (collapsed === null) {
      // Keep compact bottom-left bar on homepage so Hero CTAs & metrics stay unobstructed;
      // auto-expands on desktop when entering 3D RPG mode (unless user manually toggled).
      collapsed = true;
    }
    this._setCollapsed(collapsed, false);

    if (this.elLoginBtn) {
      this.elLoginBtn.innerHTML = `${GH_MARK_SVG}<span>GitHub 登录（显示头像 · 查看更多历史）</span>`;
    }
    if (this.elInput) this.elInput.maxLength = MAX_LEN;

    this._bindEvents();
    this.api?.onMeChange(() => this._onIdentityChange());
    this._renderCompose();
    this._renderEmpty();
  }

  // ---------------------------------------------------------------- wiring

  setNet(net) {
    this.net = net;
    this.connected = Boolean(net?.isConnected?.());
    this._renderCompose();
  }

  setConnected(connected) {
    this.connected = Boolean(connected);
    this._renderCompose();
  }

  /** Initial history from WS welcome "h" (old → new) */
  setHistory(items) {
    if (!Array.isArray(items)) return;
    const keep = this.messages.filter((m) => !items.some((it) => String(it.id) === String(m.id)));
    this.messages = [];
    for (const el of this.msgEls.values()) el.remove();
    this.msgEls.clear();
    this.hasMoreHistory = true;
    if (this.elHistoryHint) this.elHistoryHint.hidden = true;
    for (const m of [...keep, ...items]) this._insertMessage(m, { silent: true });
    this._trim();
    this._renderEmpty();
    if (this._collapsed && !this.elPreview?.textContent && this.messages.length > 0) {
      const last = this.messages[this.messages.length - 1];
      this._setPreview(`${last.login || '旅人'}：${last.text}`, false);
    }
    this._scrollToBottom();
  }

  /** Auto-expand on desktop in 3D RPG mode and compact on homepage unless user manually toggled */
  setRpgActive(active) {
    if (this._hasUserPref) return;
    const isMobile = window.matchMedia?.('(max-width: 640px), (hover: none) and (pointer: coarse)')?.matches || false;
    this._setCollapsed(isMobile || !active, false);
  }

  /** REST fallback for history when the WebSocket is not connected yet */
  async loadRecentViaRest() {
    if (this._restLoaded || this.connected || !this.api?.enabled) return;
    this._restLoaded = true;
    const items = await this.api.RecentChat(ANON_LIMIT);
    if (items && !this.connected) this.setHistory(items);
  }

  addMessage(msg) {
    if (!msg || !msg.id || this.msgEls.has(String(msg.id))) return;
    const nearBottom = this._isNearBottom();
    this._insertMessage(msg);
    this._trim();
    this._renderEmpty();
    const mine =
      (this.api?.me && msg.uid === this.api.me.uid) ||
      (!this.api?.me && this.net?.myName && msg.login === this.net.myName);
    if (this._collapsed) {
      this.unread++;
      this._renderUnread();
      this._setPreview(`${msg.login || '旅人'}：${msg.text}`, false);
    } else if (nearBottom || mine) {
      this._scrollToBottom();
    } else {
      this.newBelow++;
      this._renderNewBelow();
    }
  }

  removeMessage(id) {
    const key = String(id);
    const el = this.msgEls.get(key);
    if (el) el.remove();
    this.msgEls.delete(key);
    this.messages = this.messages.filter((m) => String(m.id) !== key);
    this._renderEmpty();
  }

  showError({ code, retryAfter } = {}) {
    this._showHint(chatErrorText(code, retryAfter), 'error');
    if (code === 'login_required') {
      this.api?.SetMe(null);
    }
  }

  /** Local-only pinned gold system message from the Blogger Host NPC (never sent to the server) */
  showHostGreeting({ text, duration = 7.5 } = {}) {
    if (!this.elPinned || !this.elPinnedText || !text) return;
    this.elPinnedText.textContent = text;
    this.elPinned.hidden = false;
    this.elPinned.classList.remove('is-fresh');
    void this.elPinned.offsetWidth;
    this.elPinned.classList.add('is-fresh');
    clearTimeout(this._pinFreshTimer);
    this._pinFreshTimer = setTimeout(() => this.elPinned?.classList.remove('is-fresh'), Math.max(3000, duration * 1000));
    if (this._collapsed) this._setPreview(`博主 · royalchen：${text}`, true);
  }

  // ---------------------------------------------------------------- rendering

  _limit() {
    return this.api?.me ? USER_LIMIT : ANON_LIMIT;
  }

  _insertMessage(msg, { silent = false } = {}) {
    const m = {
      id: String(msg.id),
      uid: String(msg.uid || ''),
      login: String(msg.login || '旅人'),
      avatar: msg.avatar,
      role: msg.role === 'admin' ? 'admin' : msg.role === 'guest' ? 'guest' : 'user',
      text: String(msg.text || ''),
      ts: Number(msg.ts) || Date.now(),
    };
    if (this.msgEls.has(m.id)) return;
    let idx = this.messages.length;
    while (idx > 0 && compareMsg(this.messages[idx - 1], m) > 0) idx--;
    this.messages.splice(idx, 0, m);
    const el = this._buildMessageEl(m);
    this.msgEls.set(m.id, el);
    const nextMsg = this.messages[idx + 1];
    const anchor = nextMsg ? this.msgEls.get(nextMsg.id) : null;
    this.elList?.insertBefore(el, anchor && anchor.parentNode === this.elList ? anchor : null);
    if (!silent) this.sound?.playTick?.();
  }

  _buildMessageEl(m) {
    const row = document.createElement('div');
    row.className = 'wc-msg';
    row.dataset.id = m.id;
    if (m.role === 'admin') row.classList.add('is-admin');
    if (m.role === 'guest') row.classList.add('is-guest');
    if (
      (this.api?.me && m.uid === this.api.me.uid) ||
      (!this.api?.me && this.net?.myName && m.login === this.net.myName)
    ) {
      row.classList.add('is-self');
    }

    row.appendChild(BuildAvatar(m.avatar, m.login, 'wc-avatar'));
    const main = document.createElement('div');
    main.className = 'wc-msg-main';
    const head = document.createElement('div');
    head.className = 'wc-msg-head';
    const name = document.createElement('span');
    name.className = 'wc-login';
    name.textContent = m.login;
    head.appendChild(name);
    if (m.role === 'admin') {
      const badge = document.createElement('span');
      badge.className = 'wc-admin-badge';
      badge.textContent = '博主';
      head.appendChild(badge);
    }
    const time = document.createElement('time');
    time.className = 'wc-time';
    time.textContent = FormatShortTime(m.ts);
    time.title = `${FormatBeijingFull(m.ts)}（北京时间）`;
    time.dateTime = new Date(m.ts).toISOString();
    head.appendChild(time);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'wc-del';
    del.dataset.delId = m.id;
    del.title = '删除该消息（管理员）';
    del.setAttribute('aria-label', '删除该消息');
    del.textContent = '×';
    head.appendChild(del);
    main.appendChild(head);
    const text = document.createElement('div');
    text.className = 'wc-text';
    text.textContent = m.text;
    main.appendChild(text);
    row.appendChild(main);
    return row;
  }

  _trim() {
    const limit = this._limit();
    while (this.messages.length > limit) {
      const old = this.messages.shift();
      this.msgEls.get(old.id)?.remove();
      this.msgEls.delete(old.id);
      this.hasMoreHistory = true;
    }
  }

  _renderEmpty() {
    if (this.elEmpty) this.elEmpty.hidden = this.messages.length > 0;
  }

  _renderUnread() {
    if (!this.elUnread) return;
    this.elUnread.hidden = this.unread <= 0;
    this.elUnread.textContent = this.unread > 99 ? '99+' : String(this.unread);
  }

  _renderNewBelow() {
    if (!this.elNewBelow) return;
    this.elNewBelow.hidden = this.newBelow <= 0;
    this.elNewBelow.textContent = `↓ ${this.newBelow} 条新消息`;
  }

  _setPreview(text, isHost) {
    if (!this.elPreview) return;
    this.elPreview.textContent = text;
    this.elPreview.classList.toggle('is-host', Boolean(isHost));
  }

  _renderCompose() {
    if (!this.elRoot) return;
    const enabled = Boolean(this.api?.enabled);
    const loggedIn = Boolean(this.api?.me);
    const online = this.connected;
    this.elRoot.classList.toggle('is-logged-in', loggedIn);
    this.elRoot.classList.toggle('is-admin', Boolean(this.api?.isAdmin()));
    this.elRoot.classList.toggle('is-online', online);
    if (this.elForm) this.elForm.hidden = !online;
    if (this.elLoginBtn) this.elLoginBtn.hidden = !enabled || loggedIn || this.api?.available !== true;
    if (this.elInput) {
      this.elInput.disabled = !online;
      this.elInput.placeholder = online
        ? loggedIn
          ? '说点什么…（Enter 发送）'
          : '以游客身份说点什么…（Enter 发送）'
        : '聊天服务连接中…';
    }
    if (this.elSend) this.elSend.disabled = !online || !this.elInput?.value.trim();
    if (this.elOffline) {
      const showOffline = !online;
      this.elOffline.hidden = !showOffline;
      this.elOffline.textContent = enabled ? '聊天服务连接中，稍后自动重连' : '聊天服务未开启';
    }
  }

  _onIdentityChange() {
    for (const [id, el] of this.msgEls) {
      const m = this.messages.find((x) => x.id === id);
      el.classList.toggle('is-self', Boolean(this.api?.me && m && m.uid === this.api.me.uid));
    }
    if (!this.api?.me) {
      this._trim();
      this._renderEmpty();
    }
    this._renderCompose();
  }

  _showHint(text, kind = 'info') {
    if (!this.elHint) return;
    this.elHint.textContent = text;
    this.elHint.hidden = false;
    this.elHint.classList.toggle('is-error', kind === 'error');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => {
      if (this.elHint) this.elHint.hidden = true;
    }, 3600);
  }

  _isNearBottom() {
    const el = this.elList;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  }

  _scrollToBottom() {
    const el = this.elList;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    this.newBelow = 0;
    this._renderNewBelow();
  }

  _setCollapsed(collapsed, persist = true) {
    this._collapsed = Boolean(collapsed);
    this.elRoot?.classList.toggle('is-collapsed', this._collapsed);
    this.elToggle?.setAttribute('aria-expanded', String(!this._collapsed));
    if (this.elBody) this.elBody.hidden = this._collapsed;
    if (!this._collapsed) {
      this.unread = 0;
      this._renderUnread();
      this._scrollToBottom();
    }
    if (persist) {
      try { localStorage.setItem(COLLAPSE_KEY, this._collapsed ? '1' : '0'); } catch {}
    }
  }

  // ---------------------------------------------------------------- actions

  async _loadOlder() {
    if (!this.api?.me || this.loadingOlder || !this.hasMoreHistory) return;
    if (this.messages.length >= USER_LIMIT || this.messages.length === 0) {
      this.hasMoreHistory = this.messages.length === 0;
      return;
    }
    this.loadingOlder = true;
    if (this.elHistoryHint) {
      this.elHistoryHint.hidden = false;
      this.elHistoryHint.textContent = '正在加载更早的消息…';
    }
    const oldest = this.messages[0];
    const items = await this.api.RecentChat(PAGE_LIMIT, oldest.id);
    this.loadingOlder = false;
    if (!items) {
      if (this.elHistoryHint) this.elHistoryHint.textContent = '加载失败，继续上滑重试';
      return;
    }
    const el = this.elList;
    const prevHeight = el ? el.scrollHeight : 0;
    const prevTop = el ? el.scrollTop : 0;
    let added = 0;
    for (const m of items) {
      if (this.messages.length >= USER_LIMIT) break;
      if (!this.msgEls.has(String(m.id))) {
        this._insertMessage(m, { silent: true });
        added++;
      }
    }
    if (el) el.scrollTop = prevTop + (el.scrollHeight - prevHeight);
    if (added === 0 || items.length < PAGE_LIMIT || this.messages.length >= USER_LIMIT) {
      this.hasMoreHistory = false;
      if (this.elHistoryHint) {
        this.elHistoryHint.textContent = this.messages.length >= USER_LIMIT ? '仅保留最近 100 条消息' : '没有更早的消息了';
      }
    } else if (this.elHistoryHint) {
      this.elHistoryHint.hidden = true;
    }
    this._renderEmpty();
  }

  _send() {
    if (!this.elInput) return;
    const text = this.elInput.value.replace(/[\r\n\t]+/g, ' ').trim();
    const now = performance.now();
    if (!text) {
      if (now - this._lastSendAt >= 400) this._showHint(CHAT_ERROR_TEXT.empty, 'error');
      return;
    }
    if (now - this._lastSendAt < SEND_COOLDOWN_MS) {
      this._showHint(chatErrorText('rate_limited', (SEND_COOLDOWN_MS - (now - this._lastSendAt)) / 1000), 'error');
      return;
    }
    if (text === this._lastSentText && now - this._lastSendAt < 60000) {
      this._showHint(CHAT_ERROR_TEXT.duplicate, 'error');
      return;
    }
    if (!this.net?.SendChat(text)) {
      this._showHint(CHAT_ERROR_TEXT.offline, 'error');
      return;
    }
    this._lastSendAt = now;
    this._lastSentText = text;
    this.elInput.value = '';
    this._syncCounter();
    this.sound?.playSelect?.();
  }

  _syncCounter() {
    if (!this.elInput) return;
    const n = this.elInput.value.length;
    if (this.elCounter) {
      this.elCounter.textContent = `${n}/${MAX_LEN}`;
      this.elCounter.classList.toggle('is-near', n >= MAX_LEN - 20);
    }
    if (this.elSend) this.elSend.disabled = !this.connected || !this.elInput.value.trim();
  }

  focusInput() {
    if (this._collapsed) this._setCollapsed(false);
    if (this.elInput && !this.elInput.disabled && !this.elForm?.hidden) {
      this.elInput.focus();
      return true;
    }
    return false;
  }

  _releaseMovementKeys() {
    if (!this.rpg) return;
    this.rpg.keys?.clear?.();
    if (this.rpg.touchMove) {
      this.rpg.touchMove.x = 0;
      this.rpg.touchMove.y = 0;
    }
  }

  _bindEvents() {
    this.elToggle?.addEventListener('click', () => {
      this._hasUserPref = true;
      this._setCollapsed(!this._collapsed);
      this.sound?.playTick?.();
    });

    this.elPinnedClose?.addEventListener('click', () => {
      if (this.elPinned) this.elPinned.hidden = true;
    });
    this.elRpgCta?.addEventListener('click', () => this.onEnterRpg?.());
    this.elLoginBtn?.addEventListener('click', () => this.api?.Login());

    this.elNewBelow?.addEventListener('click', () => this._scrollToBottom());

    this.elList?.addEventListener('scroll', () => {
      if (this.elList.scrollTop < 24) this._loadOlder();
      if (this._isNearBottom() && this.newBelow > 0) {
        this.newBelow = 0;
        this._renderNewBelow();
      }
    }, { passive: true });

    this.elList?.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-id]');
      if (!del || !this.api?.isAdmin()) return;
      if (!this.net?.DeleteChat(del.dataset.delId)) {
        this._showHint(CHAT_ERROR_TEXT.offline, 'error');
      }
    });

    this.elForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this._send();
    });

    this.elInput?.addEventListener('input', () => this._syncCounter());
    this.elInput?.addEventListener('focus', () => {
      this._releaseMovementKeys();
      this.elRoot?.classList.add('is-typing');
    });
    this.elInput?.addEventListener('blur', () => this.elRoot?.classList.remove('is-typing'));
    this.elInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        ForceBlur(this.elInput);
      } else if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        e.stopPropagation();
        this._send();
      }
    });

    // 3D mode: Enter focuses the chat input (ignored while typing elsewhere, reading, or in overlays)
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.repeat) return;
      if (!this.rpg?.active || this.rpg.paused) return;
      if (e.target?.closest?.('input, textarea, select, button, a, [contenteditable]')) return;
      if (document.body.classList.contains('reader-open') || document.body.classList.contains('cmd-open')) return;
      if (document.body.classList.contains('photo-mode')) return;
      e.preventDefault();
      this.focusInput();
    });
  }
}
