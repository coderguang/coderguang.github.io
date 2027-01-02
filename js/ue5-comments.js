/**
 * Article Comment Section (GitHub login required to post; reading is public)
 * - Newest-first list with one-level inline replies, cursor "加载更多", composer with 2..1000 char counter
 * - Reply-to indicator, sending / failed / pending-review states, admin 隐藏 (2) / 删除 (3) actions
 * - All user content rendered via textContent; avatars restricted to https URLs
 */
import { FormatShortTime, FormatBeijingFull, FormatCount } from './ue5-blog-api.js?v=v38';
import { BuildAvatar, GH_MARK_SVG, ForceBlur } from './ue5-chat.js?v=v38';

const MIN_LEN = 2;
const MAX_LEN = 1000;
const NICK_MAX_LEN = 24;
const PAGE_SIZE = 20;
const GUEST_NICK_KEY = 'royalchen_guest_nick';

const POST_ERROR_TEXT = {
  login_required: '登录状态已失效，请重新登录后再评论',
  rate_limited: '评论太频繁了',
  invalid_content: `评论内容需为 ${MIN_LEN}～${MAX_LEN} 字`,
  payload_too_large: `评论内容过长（最多 ${MAX_LEN} 字）`,
  banned: '你已被禁止评论',
  forbidden: '没有权限执行该操作',
  duplicate: '请不要重复发表相同内容',
  not_found: '文章或回复的评论不存在',
  bad_request: '请求参数有误',
  offline: '网络异常，发送失败，请稍后重试',
  timeout: '请求超时，请稍后重试',
  service_initializing: '评论服务正在启动，请稍后重试',
};

function postErrorText(res) {
  if (res.code === 'rate_limited' && res.retryAfter) {
    return `评论太频繁了，请 ${Math.max(1, Math.ceil(res.retryAfter))} 秒后再试`;
  }
  return POST_ERROR_TEXT[res.code] || `发送失败（${res.code || '未知错误'}）`;
}

const SKELETON = `
  <div class="rc-head">
    <h3 class="rc-title"><span data-rc="title">评论</span> <span class="rc-count" data-rc="count"></span></h3>
    <span class="rc-sub" data-rc="sub">支持游客直接交流 · 也可使用 GitHub 登录显示头像</span>
  </div>
  <div class="rc-composer" data-rc="composer">
    <form class="rc-form" data-rc="form" hidden>
      <div class="rc-guest-bar" data-rc="guestBar" hidden>
        <input type="text" class="rc-nick-input" data-rc="nickname" maxlength="${NICK_MAX_LEN}" autocomplete="nickname"
          aria-label="游客昵称" placeholder="游客昵称（选填，留空显示为 旅人#XXXX）" />
        <button type="button" class="rc-gh-inline" data-rc="login"></button>
      </div>
      <div class="rc-reply-to" data-rc="replyTo" hidden>
        <span data-rc="replyLabel"></span>
        <button type="button" class="rc-link-btn" data-rc="replyCancel">取消回复</button>
      </div>
      <div class="rc-compose-row">
        <span class="rc-compose-avatar" data-rc="meAvatar"></span>
        <textarea class="rc-textarea" data-rc="textarea" rows="3" maxlength="${MAX_LEN}" aria-label="评论内容"
          placeholder="写下你的想法…（${MIN_LEN}～${MAX_LEN} 字，Ctrl + Enter 发送）"></textarea>
      </div>
      <div class="rc-compose-foot">
        <span class="rc-status" data-rc="status" role="status" aria-live="polite"></span>
        <span class="rc-counter" data-rc="counter">0/${MAX_LEN}</span>
        <button type="submit" class="ue-btn primary sm rc-submit" data-rc="submit" disabled>发表评论</button>
      </div>
    </form>
  </div>
  <div class="rc-list" data-rc="list"></div>
  <div class="rc-state" data-rc="state" hidden></div>
  <div class="rc-more-wrap"><button type="button" class="ue-btn ghost sm rc-more" data-rc="more" hidden>加载更多评论</button></div>
`;

export class CommentSection {
  constructor({ api, el, notify, onCountChange = null, labels = null }) {
    this.api = api;
    this.el = el;
    this.notify = notify;
    this.onCountChange = onCountChange;
    this.labels = {
      title: '评论',
      subtitle: '支持游客直接交流 · 也可使用 GitHub 登录显示头像',
      loginLabel: 'GitHub 登录',
      placeholder: `写下你的想法…（${MIN_LEN}～${MAX_LEN} 字，Ctrl + Enter 发送）`,
      submitLabel: '发表评论',
      moreLabel: '加载更多评论',
      emptyText: '还没有评论，来抢沙发吧～',
      loadingText: '正在加载评论…',
      offlineText: '评论服务暂时无法连接',
      okText: '评论发表成功',
      pendingText: '评论已提交，待博主审核后显示',
      ...(labels || {}),
    };
    this.slug = null;
    this.total = 0;
    this.cursor = null;
    this.loading = false;
    this.sending = false;
    this.replyTo = null; // { id, login }
    this._token = 0;
    this._itemEls = new Map();
    if (!this.el) return;

    this.el.innerHTML = SKELETON;
    const q = (k) => this.el.querySelector(`[data-rc="${k}"]`);
    this.elTitle = q('title');
    this.elSub = q('sub');
    this.elCount = q('count');
    this.elGuestBar = q('guestBar');
    this.elNickname = q('nickname');
    this.elLogin = q('login');
    this.elForm = q('form');
    this.elReplyTo = q('replyTo');
    this.elReplyLabel = q('replyLabel');
    this.elReplyCancel = q('replyCancel');
    this.elMeAvatar = q('meAvatar');
    this.elTextarea = q('textarea');
    this.elStatus = q('status');
    this.elCounter = q('counter');
    this.elSubmit = q('submit');
    this.elList = q('list');
    this.elState = q('state');
    this.elMore = q('more');
    if (this.elTitle) this.elTitle.textContent = this.labels.title;
    if (this.elSub) this.elSub.textContent = this.labels.subtitle;
    if (this.elTextarea) {
      this.elTextarea.placeholder = this.labels.placeholder;
      this.elTextarea.setAttribute('aria-label', `${this.labels.title}内容`);
    }
    if (this.elSubmit) this.elSubmit.textContent = this.labels.submitLabel;
    if (this.elMore) this.elMore.textContent = this.labels.moreLabel;
    if (this.elNickname) {
      try {
        this.elNickname.value = (localStorage.getItem(GUEST_NICK_KEY) || '').slice(0, NICK_MAX_LEN);
      } catch {}
    }
    this.elLogin.innerHTML = `${GH_MARK_SVG}<span></span>`;
    this.elLogin.querySelector('span').textContent = this.labels.loginLabel;

    this._bindEvents();
    this.api?.onMeChange(() => this._renderComposer());
  }

  // ---------------------------------------------------------------- lifecycle

  reset() {
    this._token++;
    this.slug = null;
    this.total = 0;
    this.cursor = null;
    this.loading = false;
    this.replyTo = null;
    this._itemEls.clear();
    if (this.elList) this.elList.textContent = '';
    if (this.el) this.el.hidden = true;
  }

  async load(slug) {
    if (!this.el) return;
    this.reset();
    if (!this.api?.enabled || !slug) return;
    this.slug = slug;
    const token = this._token;
    this.el.hidden = false;
    this._setStatus('');
    if (this.elTextarea) this.elTextarea.value = '';
    this._syncCounter();
    this._renderComposer();
    this._setCount(null);
    this._setState(this.labels.loadingText);
    const data = await this.api.ListComments(slug, '', PAGE_SIZE);
    if (token !== this._token) return;
    if (!data) {
      this._setState(this.labels.offlineText, true);
      this._renderComposer();
      return;
    }
    this._applyPage(data, false);
    this._renderComposer();
  }

  // ---------------------------------------------------------------- rendering

  _setCount(n) {
    this.total = Number.isFinite(n) ? Math.max(0, n) : 0;
    if (this.elCount) this.elCount.textContent = Number.isFinite(n) ? FormatCount(this.total) : '';
    if (Number.isFinite(n)) this.onCountChange?.(this.slug, this.total);
  }

  _setState(text, retry = false) {
    if (!this.elState) return;
    this.elState.textContent = '';
    this.elState.hidden = !text;
    if (!text) return;
    const span = document.createElement('span');
    span.textContent = text;
    this.elState.appendChild(span);
    if (retry) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rc-link-btn';
      btn.dataset.rcRetry = '1';
      btn.textContent = '重试';
      this.elState.appendChild(btn);
    }
  }

  _applyPage(data, append) {
    if (!append) {
      this.elList.textContent = '';
      this._itemEls.clear();
    }
    for (const c of data.items) {
      if (!c || this._itemEls.has(String(c.id))) continue;
      this.elList.appendChild(this._buildItem(c, false));
    }
    this.cursor = data.next_cursor || null;
    if (!append || Number.isFinite(data.total)) this._setCount(data.total);
    if (this.elMore) this.elMore.hidden = !this.cursor;
    this._syncEmpty();
  }

  _syncEmpty() {
    const has = this.elList && this.elList.children.length > 0;
    this._setState(has ? '' : this.labels.emptyText);
  }

  _buildItem(c, isReply) {
    const id = String(c.id);
    const login = String(c.login || '旅人');
    const item = document.createElement('article');
    item.className = isReply ? 'rc-item is-reply' : 'rc-item';
    item.dataset.cid = id;
    if (c.role === 'admin') item.classList.add('is-admin');

    item.appendChild(BuildAvatar(c.avatar, login, 'rc-avatar'));
    const main = document.createElement('div');
    main.className = 'rc-main';

    const meta = document.createElement('div');
    meta.className = 'rc-meta';
    const isGithubUser = c.role !== 'guest' && String(c.uid || '').startsWith('gh_');
    let nameEl;
    if (isGithubUser && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login)) {
      nameEl = document.createElement('a');
      nameEl.href = `https://github.com/${encodeURIComponent(login)}`;
      nameEl.target = '_blank';
      nameEl.rel = 'noopener noreferrer nofollow';
    } else {
      nameEl = document.createElement('span');
    }
    nameEl.className = 'rc-login';
    nameEl.textContent = login;
    meta.appendChild(nameEl);
    if (c.role === 'admin') {
      const badge = document.createElement('span');
      badge.className = 'rc-admin-badge';
      badge.textContent = '博主';
      meta.appendChild(badge);
    } else if (c.role === 'guest') {
      const badge = document.createElement('span');
      badge.className = 'rc-guest-badge';
      badge.textContent = '游客';
      meta.appendChild(badge);
    }
    const time = document.createElement('time');
    time.className = 'rc-time';
    time.textContent = FormatShortTime(c.ts, { yearAware: true }) || String(c.created_at || '').slice(0, 16);
    time.title = `${c.created_at || FormatBeijingFull(c.ts)}（北京时间）`;
    meta.appendChild(time);
    main.appendChild(meta);

    const content = document.createElement('div');
    content.className = 'rc-content';
    content.textContent = String(c.content || '');
    main.appendChild(content);

    const actions = document.createElement('div');
    actions.className = 'rc-actions';
    const reply = document.createElement('button');
    reply.type = 'button';
    reply.className = 'rc-link-btn';
    reply.dataset.rcReply = isReply ? String(c.parent_id || '') : id;
    reply.dataset.rcReplyLogin = login;
    reply.dataset.rcMention = isReply ? '1' : '';
    reply.textContent = '回复';
    actions.appendChild(reply);
    const hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'rc-link-btn rc-admin-act';
    hide.dataset.rcStatus = '2';
    hide.dataset.rcId = id;
    hide.textContent = '隐藏';
    actions.appendChild(hide);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'rc-link-btn rc-admin-act is-danger';
    del.dataset.rcStatus = '3';
    del.dataset.rcId = id;
    del.textContent = '删除';
    actions.appendChild(del);
    main.appendChild(actions);

    if (!isReply) {
      const replies = document.createElement('div');
      replies.className = 'rc-replies';
      for (const r of Array.isArray(c.replies) ? c.replies : []) {
        if (r && !this._itemEls.has(String(r.id))) replies.appendChild(this._buildItem(r, true));
      }
      main.appendChild(replies);
    }
    item.appendChild(main);
    this._itemEls.set(id, item);
    return item;
  }

  _renderComposer() {
    if (!this.el) return;
    const loggedIn = Boolean(this.api?.me);
    const reachable = this.api?.available !== false;
    this.el.classList.toggle('is-admin', Boolean(this.api?.isAdmin()));
    if (this.elForm) this.elForm.hidden = !reachable;
    if (this.elGuestBar) this.elGuestBar.hidden = loggedIn || !reachable;
    if (this.elLogin) this.elLogin.hidden = loggedIn || !reachable;
    if (this.elMeAvatar) {
      this.elMeAvatar.textContent = '';
      if (loggedIn) {
        this.elMeAvatar.appendChild(BuildAvatar(this.api.me.avatar, this.api.me.login, 'rc-avatar'));
      } else {
        const nick = this.elNickname?.value.trim() || '游';
        this.elMeAvatar.appendChild(BuildAvatar('', nick, 'rc-avatar'));
      }
    }
    this._syncCounter();
  }

  _setReplyTo(target) {
    this.replyTo = target;
    if (!this.elReplyTo) return;
    this.elReplyTo.hidden = !target;
    if (target && this.elReplyLabel) this.elReplyLabel.textContent = `回复 @${target.login}`;
  }

  _setStatus(text, kind = '') {
    if (!this.elStatus) return;
    this.elStatus.textContent = text;
    this.elStatus.className = `rc-status${kind ? ` is-${kind}` : ''}`;
  }

  _syncCounter() {
    if (!this.elTextarea) return;
    const n = this.elTextarea.value.trim().length;
    if (this.elCounter) {
      this.elCounter.textContent = `${this.elTextarea.value.length}/${MAX_LEN}`;
      this.elCounter.classList.toggle('is-invalid', this.elTextarea.value.length > 0 && n < MIN_LEN);
    }
    if (this.elSubmit) this.elSubmit.disabled = this.sending || n < MIN_LEN || n > MAX_LEN;
  }

  // ---------------------------------------------------------------- actions

  async _loadMore() {
    if (!this.slug || !this.cursor || this.loading) return;
    this.loading = true;
    const token = this._token;
    if (this.elMore) {
      this.elMore.disabled = true;
      this.elMore.textContent = '加载中…';
    }
    const data = await this.api.ListComments(this.slug, this.cursor, PAGE_SIZE);
    if (token !== this._token) return;
    this.loading = false;
    if (this.elMore) {
      this.elMore.disabled = false;
      this.elMore.textContent = this.labels.moreLabel;
    }
    if (!data) {
      this.notify?.('评论加载失败，请稍后重试');
      return;
    }
    this._applyPage({ ...data, total: undefined }, true);
  }

  async _submit() {
    if (this.sending || !this.slug || !this.elTextarea) return;
    const content = this.elTextarea.value.trim();
    if (content.length < MIN_LEN || content.length > MAX_LEN) {
      this._setStatus(POST_ERROR_TEXT.invalid_content, 'error');
      return;
    }
    const slug = this.slug;
    const token = this._token;
    const parent = this.replyTo;
    const nickname = this.api?.me ? '' : (this.elNickname?.value || '').trim().slice(0, NICK_MAX_LEN);
    if (!this.api?.me && this.elNickname) {
      try { localStorage.setItem(GUEST_NICK_KEY, nickname); } catch {}
    }
    this.sending = true;
    this._setStatus('发送中…', 'busy');
    this._syncCounter();
    const res = await this.api.PostComment(slug, content, parent ? parent.id : '', nickname);
    this.sending = false;
    if (token !== this._token) return;
    if (!res.ok) {
      this._setStatus(postErrorText(res), 'error');
      this._syncCounter();
      if (res.code === 'login_required') this._renderComposer();
      return;
    }
    this.elTextarea.value = '';
    this._setReplyTo(null);
    this._syncCounter();
    if (res.data?.pending) {
      this._setStatus(this.labels.pendingText, 'pending');
      return;
    }
    this._setStatus(this.labels.okText, 'ok');
    const c = res.data?.comment;
    if (c) {
      if (parent) {
        const host = this._itemEls.get(String(parent.id))?.querySelector('.rc-replies');
        host?.appendChild(this._buildItem(c, true));
      } else {
        this.elList.prepend(this._buildItem(c, false));
      }
      this._setCount(this.total + 1);
      this._syncEmpty();
    }
  }

  async _setStatusFor(btn) {
    const id = btn.dataset.rcId;
    const status = Number(btn.dataset.rcStatus);
    if (!id || !this.api?.isAdmin()) return;
    if (btn.dataset.confirm !== '1') {
      btn.dataset.confirm = '1';
      const orig = btn.textContent;
      btn.textContent = status === 3 ? '确认删除？' : '确认隐藏？';
      setTimeout(() => {
        if (btn.isConnected) {
          btn.dataset.confirm = '';
          btn.textContent = orig;
        }
      }, 3000);
      return;
    }
    btn.disabled = true;
    const res = await this.api.SetCommentStatus(id, status, this.slug);
    btn.disabled = false;
    if (!res.ok) {
      this.notify?.(res.code === 'forbidden' ? '没有管理员权限' : `操作失败（${res.code}）`);
      return;
    }
    const el = this._itemEls.get(id);
    if (el) {
      for (const child of el.querySelectorAll('[data-cid]')) this._itemEls.delete(child.dataset.cid);
      el.remove();
      this._itemEls.delete(id);
    }
    if (Number.isFinite(Number(res.data?.comments))) this._setCount(Number(res.data.comments));
    this._syncEmpty();
    this.notify?.(status === 3 ? '评论已删除' : '评论已隐藏');
  }

  _bindEvents() {
    this.elLogin?.addEventListener('click', () => this.api?.Login());
    this.elReplyCancel?.addEventListener('click', () => this._setReplyTo(null));
    this.elMore?.addEventListener('click', () => this._loadMore());
    this.elForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this._submit();
    });
    this.elNickname?.addEventListener('input', () => {
      if (!this.api?.me) {
        try { localStorage.setItem(GUEST_NICK_KEY, this.elNickname.value.trim().slice(0, NICK_MAX_LEN)); } catch {}
        this._renderComposer();
      }
    });
    this.elTextarea?.addEventListener('input', () => {
      this._syncCounter();
      if (this.elStatus?.classList.contains('is-error') || this.elStatus?.classList.contains('is-ok')) this._setStatus('');
    });
    this.elTextarea?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        // Blur first instead of closing the reader (keeps a half-written comment safe)
        e.preventDefault();
        e.stopPropagation();
        ForceBlur(this.elTextarea);
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
        e.preventDefault();
        this._submit();
      }
    });
    this.el?.addEventListener('click', (e) => {
      if (e.target.closest('[data-rc-retry]')) {
        if (this.slug) this.load(this.slug);
        return;
      }
      const replyBtn = e.target.closest('[data-rc-reply]');
      if (replyBtn) {
        const login = replyBtn.dataset.rcReplyLogin || '';
        this._setReplyTo({ id: replyBtn.dataset.rcReply, login });
        if (replyBtn.dataset.rcMention === '1' && this.elTextarea && !this.elTextarea.value.startsWith(`@${login}`)) {
          this.elTextarea.value = `@${login} ${this.elTextarea.value}`;
          this._syncCounter();
        }
        this.elForm?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        this.elTextarea?.focus({ preventScroll: true });
        return;
      }
      const statusBtn = e.target.closest('[data-rc-status]');
      if (statusBtn) this._setStatusFor(statusBtn);
    });
  }
}
