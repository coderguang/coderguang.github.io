/**
 * Admin Content Moderation Console (visible only to admins such as `coderguang`)
 * - Tabs: 待审 (0) · 已公开 (1) · 已隐藏 (2) · 已删除 (3) · 全部评论 · 世界聊天 · 封禁名单
 * - One-click 通过 / 隐藏 / 删除, World Chat delete, and Ban / Unban (`gh_*` & `guest_*`)
 * - All untrusted text rendered strictly via `textContent`
 */
import { FormatShortTime, FormatBeijingFull } from './ue5-blog-api.js?v=v38';
import { BuildAvatar } from './ue5-chat.js?v=v38';

const PAGE_SIZE = 20;

const STATUS_META = {
  0: { label: '待审', cls: 'is-pending' },
  1: { label: '已公开', cls: 'is-visible' },
  2: { label: '已隐藏', cls: 'is-hidden' },
  3: { label: '已删除', cls: 'is-deleted' },
};

function formatModReason(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s === 'local_rule') return '命中本地屏蔽词/外链规则';
  if (s.startsWith('openai:')) return `OpenAI 审核命中：${s.slice(7)}`;
  if (s === 'openai') return 'OpenAI 审核命中';
  return s;
}

export class AdminModerationConsole {
  constructor({ api, net = null, rpg = null, codex = null, notify = null, onGuestbookChanged = null }) {
    this.api = api;
    this.net = net;
    this.rpg = rpg;
    this.codex = codex;
    this.notify = notify;
    this.onGuestbookChanged = onGuestbookChanged;

    this.open = false;
    this.tab = '0'; // '0' | '1' | '2' | '3' | 'all' | 'chat' | 'bans'
    this.cursor = null;
    this.loading = false;
    this.pendingCount = 0;
    this.bannedSet = new Set();
    this._token = 0;

    this.elModal = document.getElementById('admin-mod-modal');
    this.elClose = document.getElementById('am-close');
    this.elRefresh = document.getElementById('am-refresh');
    this.elTabs = document.getElementById('am-tabs');
    this.elTabPendingBadge = document.getElementById('am-pending-badge');
    this.elBanBar = document.getElementById('am-ban-bar');
    this.elBanInput = document.getElementById('am-ban-input');
    this.elBanSubmit = document.getElementById('am-ban-submit');
    this.elList = document.getElementById('am-list');
    this.elState = document.getElementById('am-state');
    this.elMore = document.getElementById('am-more');

    this.elMenuBtn = document.getElementById('nav-admin-mod-btn');
    this.elMenuBadge = document.getElementById('nav-pending-badge');
    this.elNavAdminChip = document.getElementById('nav-user-admin');
    if (!this.elModal) return;

    this._bindEvents();
    this.api?.onMeChange(() => this._onIdentityChange());
    this._onIdentityChange();
  }

  setNet(net) {
    this.net = net;
  }

  setCodex(codex) {
    this.codex = codex;
  }

  // ---------------------------------------------------------------- lifecycle

  _onIdentityChange() {
    const isAdmin = Boolean(this.api?.isAdmin());
    if (this.elMenuBtn) this.elMenuBtn.hidden = !isAdmin;
    if (!isAdmin) {
      this._setPendingCount(0);
      if (this.open) this.setOpen(false);
      return;
    }
    this.refreshPendingBadge();
  }

  async refreshPendingBadge() {
    if (!this.api?.isAdmin() || this.api.available === false) return;
    const data = await this.api.AdminListComments('0', '', 1);
    if (data && Number.isFinite(Number(data.pending_count))) {
      this._setPendingCount(Number(data.pending_count));
    }
  }

  _setPendingCount(n) {
    this.pendingCount = Math.max(0, Number(n) || 0);
    const label = this.pendingCount > 99 ? '99+' : String(this.pendingCount);
    if (this.elMenuBadge) {
      this.elMenuBadge.hidden = this.pendingCount <= 0;
      this.elMenuBadge.textContent = label;
    }
    if (this.elTabPendingBadge) {
      this.elTabPendingBadge.hidden = this.pendingCount <= 0;
      this.elTabPendingBadge.textContent = label;
    }
    if (this.elNavAdminChip) {
      this.elNavAdminChip.textContent = this.pendingCount > 0 ? `管理员 · ${label}` : '管理员';
    }
  }

  setOpen(next) {
    if (!this.elModal) return;
    const flag = Boolean(next) && Boolean(this.api?.isAdmin());
    if (flag === this.open) return;
    this.open = flag;
    this.elModal.classList.toggle('open', flag);
    this.elModal.setAttribute('aria-hidden', String(!flag));
    document.body.classList.toggle('admin-mod-open', flag);
    if (flag) {
      this.rpg?.setPaused(true);
      this._loadTab(this.tab);
    } else if (!document.body.classList.contains('reader-open') && !document.body.classList.contains('cmd-open')) {
      this.rpg?.setPaused(false);
    }
  }

  // ---------------------------------------------------------------- loading

  _setState(text) {
    if (!this.elState) return;
    this.elState.textContent = text || '';
    this.elState.hidden = !text;
  }

  async _loadTab(tab, append = false) {
    if (!this.api?.isAdmin()) return;
    this.tab = tab;
    if (!append) {
      this.cursor = null;
      this._token++;
      if (this.elList) this.elList.textContent = '';
      if (this.elMore) this.elMore.hidden = true;
    }
    const token = this._token;
    this._syncTabUi();
    this.loading = true;
    this._setState(append ? '' : '正在加载…');

    if (tab === 'bans') {
      const items = await this.api.AdminListBans();
      if (token !== this._token) return;
      this.loading = false;
      if (!items) {
        this._setState('封禁名单加载失败，请点击刷新重试');
        return;
      }
      this.bannedSet = new Set(items.map((x) => x.uid));
      this._renderBanList(items);
      return;
    }

    if (tab === 'chat') {
      const [msgs, bans] = await Promise.all([
        this.api.RecentChat(50),
        this.api.AdminListBans(),
      ]);
      if (token !== this._token) return;
      this.loading = false;
      if (bans) this.bannedSet = new Set(bans.map((x) => x.uid));
      if (!msgs) {
        this._setState('世界聊天加载失败，请点击刷新重试');
        return;
      }
      this._renderChatList([...msgs].reverse());
      return;
    }

    const data = await this.api.AdminListComments(tab, append ? this.cursor || '' : '', PAGE_SIZE);
    if (token !== this._token) return;
    this.loading = false;
    if (!data) {
      this._setState('审核队列加载失败（若刚部署后端，请确认已重启新版 blog 服务）');
      return;
    }
    if (Number.isFinite(Number(data.pending_count))) this._setPendingCount(Number(data.pending_count));
    for (const it of data.items) {
      if (it.banned) this.bannedSet.add(it.uid);
      else this.bannedSet.delete(it.uid);
      this.elList?.appendChild(this._buildCommentRow(it));
    }
    this.cursor = data.next_cursor || null;
    if (this.elMore) this.elMore.hidden = !this.cursor;
    const hasRows = this.elList && this.elList.children.length > 0;
    this._setState(hasRows ? '' : tab === '0' ? '当前没有待审评论，清爽无积压！' : '该分类下暂无记录');
  }

  _syncTabUi() {
    this.elTabs?.querySelectorAll('[data-am-tab]').forEach((btn) => {
      const active = btn.dataset.amTab === this.tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (this.elBanBar) this.elBanBar.hidden = this.tab !== 'bans';
  }

  // ---------------------------------------------------------------- renderers

  _buildCommentRow(it) {
    const row = document.createElement('article');
    row.className = 'am-item';
    row.dataset.amId = String(it.id);
    row.dataset.amSlug = String(it.slug || '');
    row.dataset.amUid = String(it.uid || '');

    const head = document.createElement('div');
    head.className = 'am-item-head';
    head.appendChild(BuildAvatar(it.avatar, it.login, 'am-avatar'));

    const author = document.createElement('strong');
    author.className = 'am-login';
    author.textContent = String(it.login || '旅人');
    head.appendChild(author);

    if (it.role === 'admin') {
      const b = document.createElement('span');
      b.className = 'rc-admin-badge';
      b.textContent = '博主';
      head.appendChild(b);
    } else if (it.role === 'guest') {
      const b = document.createElement('span');
      b.className = 'rc-guest-badge';
      b.textContent = '游客';
      head.appendChild(b);
    }

    const uidEl = document.createElement('code');
    uidEl.className = 'am-uid';
    uidEl.textContent = String(it.uid || '');
    head.appendChild(uidEl);

    const stMeta = STATUS_META[it.status] || { label: `状态 ${it.status}`, cls: '' };
    const st = document.createElement('span');
    st.className = `am-status ${stMeta.cls}`;
    st.textContent = stMeta.label;
    head.appendChild(st);

    const time = document.createElement('time');
    time.className = 'am-time';
    time.textContent = FormatShortTime(it.ts, { yearAware: true }) || String(it.created_at || '').slice(0, 16);
    time.title = `${it.created_at || FormatBeijingFull(it.ts)}（北京时间）`;
    head.appendChild(time);
    row.appendChild(head);

    const sourceRow = document.createElement('div');
    sourceRow.className = 'am-source-row';
    const srcBtn = document.createElement('button');
    srcBtn.type = 'button';
    srcBtn.className = 'am-source-link';
    srcBtn.dataset.amGotoSlug = String(it.slug || '');
    srcBtn.textContent = it.slug === 'guestbook' ? '💬 首页留言板' : `📄 ${it.title || it.slug}`;
    sourceRow.appendChild(srcBtn);
    if (it.parent_id) {
      const rep = document.createElement('span');
      rep.className = 'am-reply-tag';
      rep.textContent = '楼中楼回复';
      sourceRow.appendChild(rep);
    }
    const reasonText = formatModReason(it.mod_reason);
    if (reasonText) {
      const reason = document.createElement('span');
      reason.className = 'am-reason';
      reason.textContent = reasonText;
      sourceRow.appendChild(reason);
    }
    row.appendChild(sourceRow);

    const content = document.createElement('div');
    content.className = 'am-content';
    content.textContent = String(it.content || '');
    row.appendChild(content);

    const actions = document.createElement('div');
    actions.className = 'am-actions';
    if (it.status !== 1) {
      actions.appendChild(this._makeActionBtn('通过 / 公开', 'am-act is-approve', { amStatus: '1', amTargetId: it.id, amSlug: it.slug }));
    }
    if (it.status !== 2) {
      actions.appendChild(this._makeActionBtn('隐藏', 'am-act', { amStatus: '2', amTargetId: it.id, amSlug: it.slug }));
    }
    if (it.status !== 3) {
      actions.appendChild(this._makeActionBtn('删除', 'am-act is-danger', { amStatus: '3', amTargetId: it.id, amSlug: it.slug }));
    }
    if (it.uid && it.uid !== this.api?.me?.uid) {
      const isBanned = Boolean(it.banned || this.bannedSet.has(it.uid));
      actions.appendChild(
        this._makeActionBtn(isBanned ? '解除封禁' : '封禁此人', isBanned ? 'am-act is-unban' : 'am-act is-ban', {
          amBanUid: it.uid,
          amBanNext: isBanned ? '0' : '1',
        })
      );
    }
    row.appendChild(actions);
    return row;
  }

  _renderChatList(items) {
    if (!this.elList) return;
    this.elList.textContent = '';
    for (const m of items) {
      const row = document.createElement('article');
      row.className = 'am-item';
      row.dataset.amChatId = String(m.id);
      row.dataset.amUid = String(m.uid || '');

      const head = document.createElement('div');
      head.className = 'am-item-head';
      head.appendChild(BuildAvatar(m.avatar, m.login, 'am-avatar'));
      const author = document.createElement('strong');
      author.className = 'am-login';
      author.textContent = String(m.login || '旅人');
      head.appendChild(author);
      if (m.role === 'admin') {
        const b = document.createElement('span');
        b.className = 'rc-admin-badge';
        b.textContent = '博主';
        head.appendChild(b);
      } else if (m.role === 'guest') {
        const b = document.createElement('span');
        b.className = 'rc-guest-badge';
        b.textContent = '游客';
        head.appendChild(b);
      }
      const uidEl = document.createElement('code');
      uidEl.className = 'am-uid';
      uidEl.textContent = String(m.uid || '');
      head.appendChild(uidEl);
      const time = document.createElement('time');
      time.className = 'am-time';
      time.textContent = FormatShortTime(m.ts, { yearAware: true });
      time.title = `${FormatBeijingFull(m.ts)}（北京时间）`;
      head.appendChild(time);
      row.appendChild(head);

      const content = document.createElement('div');
      content.className = 'am-content';
      content.textContent = String(m.text || '');
      row.appendChild(content);

      const actions = document.createElement('div');
      actions.className = 'am-actions';
      actions.appendChild(this._makeActionBtn('删除聊天', 'am-act is-danger', { amDelChat: m.id }));
      if (m.uid && m.uid !== this.api?.me?.uid) {
        const isBanned = this.bannedSet.has(m.uid);
        actions.appendChild(
          this._makeActionBtn(isBanned ? '解除封禁' : '封禁此人', isBanned ? 'am-act is-unban' : 'am-act is-ban', {
            amBanUid: m.uid,
            amBanNext: isBanned ? '0' : '1',
          })
        );
      }
      row.appendChild(actions);
      this.elList.appendChild(row);
    }
    this._setState(items.length > 0 ? '' : '暂无世界聊天记录');
  }

  _renderBanList(items) {
    if (!this.elList) return;
    this.elList.textContent = '';
    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'am-ban-row';
      row.dataset.amUid = it.uid;
      const code = document.createElement('code');
      code.className = 'am-uid';
      code.textContent = it.uid;
      const tag = document.createElement('span');
      tag.className = 'am-ban-kind';
      tag.textContent = it.uid.startsWith('guest_') ? '游客 IP 标识' : 'GitHub 账号';
      const btn = this._makeActionBtn('解除封禁', 'am-act is-unban', { amBanUid: it.uid, amBanNext: '0' });
      row.appendChild(code);
      row.appendChild(tag);
      row.appendChild(btn);
      this.elList.appendChild(row);
    }
    this._setState(items.length > 0 ? '' : '当前封禁名单为空');
  }

  _makeActionBtn(label, className, dataset) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    for (const [k, v] of Object.entries(dataset)) btn.dataset[k] = String(v);
    return btn;
  }

  // ---------------------------------------------------------------- actions

  async _handleStatusChange(btn) {
    const id = btn.dataset.amTargetId;
    const status = Number(btn.dataset.amStatus);
    const slug = btn.dataset.amSlug || '';
    if (!id || !Number.isFinite(status)) return;
    btn.disabled = true;
    const res = await this.api.SetCommentStatus(id, status, slug);
    btn.disabled = false;
    if (!res.ok) {
      this.notify?.(`操作失败（${res.code || 'error'}）`);
      return;
    }
    const label = STATUS_META[status]?.label || '已更新';
    this.notify?.(`评论状态已更新为：${label}`);
    if (slug === 'guestbook') this.onGuestbookChanged?.();
    await this._loadTab(this.tab);
  }

  async _handleBanToggle(uid, nextBanned, btn = null) {
    if (!uid) return;
    if (btn) btn.disabled = true;
    const res = await this.api.AdminSetBan(uid, nextBanned);
    if (btn) btn.disabled = false;
    if (!res.ok) {
      const msg = res.code === 'cannot_ban_self' ? '不能封禁自己的管理员账号' : `操作失败（${res.code || 'error'}）`;
      this.notify?.(msg);
      return;
    }
    if (nextBanned) this.bannedSet.add(uid);
    else this.bannedSet.delete(uid);
    this.notify?.(nextBanned ? `已封禁 ${uid}` : `已解封 ${uid}`);
    if (this.tab === 'bans') {
      await this._loadTab('bans');
      return;
    }
    this.elList?.querySelectorAll(`[data-am-ban-uid="${CSS.escape(uid)}"]`).forEach((b) => {
      b.dataset.amBanNext = nextBanned ? '0' : '1';
      b.textContent = nextBanned ? '解除封禁' : '封禁此人';
      b.classList.toggle('is-unban', nextBanned);
      b.classList.toggle('is-ban', !nextBanned);
    });
  }

  _handleChatDelete(btn) {
    const id = btn.dataset.amDelChat;
    if (!id) return;
    if (!this.net?.DeleteChat(id)) {
      this.notify?.('世界聊天未连接，暂无法删除');
      return;
    }
    btn.closest('[data-am-chat-id]')?.remove();
    if (this.elList && this.elList.children.length === 0) this._setState('暂无世界聊天记录');
    this.notify?.('已删除该条世界聊天');
  }

  _bindEvents() {
    this.elMenuBtn?.addEventListener('click', () => this.setOpen(true));
    this.elClose?.addEventListener('click', () => this.setOpen(false));
    this.elRefresh?.addEventListener('click', () => this._loadTab(this.tab));
    this.elMore?.addEventListener('click', () => {
      if (!this.loading && this.cursor) this._loadTab(this.tab, true);
    });
    this.elModal?.addEventListener('click', (e) => {
      if (e.target === this.elModal) this.setOpen(false);
    });
    this.elTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-am-tab]');
      if (btn && btn.dataset.amTab !== this.tab) this._loadTab(btn.dataset.amTab);
    });
    this.elBanSubmit?.addEventListener('click', async () => {
      const uid = (this.elBanInput?.value || '').trim();
      if (!uid) return;
      await this._handleBanToggle(uid, true, this.elBanSubmit);
      if (this.elBanInput) this.elBanInput.value = '';
    });
    this.elList?.addEventListener('click', (e) => {
      const statusBtn = e.target.closest('[data-am-status]');
      if (statusBtn) {
        this._handleStatusChange(statusBtn);
        return;
      }
      const banBtn = e.target.closest('[data-am-ban-uid]');
      if (banBtn) {
        this._handleBanToggle(banBtn.dataset.amBanUid, banBtn.dataset.amBanNext === '1', banBtn);
        return;
      }
      const delChatBtn = e.target.closest('[data-am-del-chat]');
      if (delChatBtn) {
        this._handleChatDelete(delChatBtn);
        return;
      }
      const gotoBtn = e.target.closest('[data-am-goto-slug]');
      if (gotoBtn) {
        const slug = gotoBtn.dataset.amGotoSlug;
        this.setOpen(false);
        if (slug === 'guestbook') {
          document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
        } else if (slug) {
          this.codex?.openPost(slug);
        }
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.open) {
        e.preventDefault();
        e.stopPropagation();
        this.setOpen(false);
      }
    });
  }
}
