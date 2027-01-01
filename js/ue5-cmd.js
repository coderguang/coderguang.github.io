/**
 * Quick Command & Search Palette (Ctrl+K / Cmd+K)
 * Search all 537 posts, enter 3D RPG Mode, or fast-travel directly to any of the 6 districts
 */
import { RPG_ZONES } from './ue5-rpg.js';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export class CommandPalette {
  constructor({ hud, rpg, codex, sound }) {
    this.hud = hud;
    this.rpg = rpg;
    this.codex = codex;
    this.sound = sound;
    this.posts = [];
    this.open = false;
    this.items = [];
    this.selectedIdx = 0;

    this.elBackdrop = document.getElementById('cmd-palette');
    this.elInput = document.getElementById('cmd-input');
    this.elList = document.getElementById('cmd-list');
    this.elTrigger = document.getElementById('nav-cmd-btn');

    this._bindEvents();
  }

  setPosts(posts) { this.posts = posts || []; }

  toggle(force) {
    this.open = typeof force === 'boolean' ? force : !this.open;
    this.elBackdrop?.classList.toggle('open', this.open);
    this.elBackdrop?.setAttribute('aria-hidden', String(!this.open));
    this.rpg?.setPaused(this.open || document.body.classList.contains('reader-open'));
    if (this.open) {
      if (this.elInput) { this.elInput.value = ''; this.elInput.focus(); }
      this._render('');
      this.sound?.playSelect();
    } else {
      this.sound?.playTick();
    }
  }

  _buildStaticCommands() {
    return [
      {
        group: '3D 世界',
        title: this.rpg?.active ? '退出 3D 角色漫游，返回网页' : '进入 3D 第三人称角色漫游世界',
        sub: 'WASD 移动 · Shift 冲刺 · Space 跳跃 · E 阅读文章',
        run: () => this.hud.toggleRpgMode(),
      },
      ...RPG_ZONES.map((z) => ({
        group: '区域传送',
        title: `传送至：${z.name}`,
        sub: z.sub,
        run: () => {
          if (!this.rpg?.active) this.hud.toggleRpgMode(true);
          this.rpg?.teleportToZone(z.id);
        },
      })),
      {
        group: '站内导航',
        title: '博主其人',
        sub: '#about',
        run: () => { this.hud.toggleRpgMode(false); this.codex.closePost(false); document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' }); },
      },
      {
        group: '站内导航',
        title: '个人项目',
        sub: '#projects',
        run: () => { this.hud.toggleRpgMode(false); this.codex.closePost(false); document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' }); },
      },
      {
        group: '站内导航',
        title: '所有文章',
        sub: '#codex',
        run: () => { this.hud.toggleRpgMode(false); this.codex.closePost(false); document.getElementById('codex')?.scrollIntoView({ behavior: 'smooth' }); },
      },
      {
        group: '站内导航',
        title: '留言板',
        sub: '#contact',
        run: () => { this.hud.toggleRpgMode(false); this.codex.closePost(false); document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' }); },
      },
    ];
  }

  _render(query) {
    const q = query.trim().toLowerCase();
    const statics = this._buildStaticCommands().filter(
      (c) => !q || `${c.title} ${c.sub} ${c.group}`.toLowerCase().includes(q)
    );
    const postMatches = (q
      ? this.posts.filter((p) => `${p.title} ${p.categories.join(' ')} ${p.date}`.toLowerCase().includes(q))
      : this.posts
    )
      .slice(0, q ? 12 : 5)
      .map((p) => ({
        group: '文章',
        title: p.title,
        sub: `${p.date} · ${p.categories[0] || '技术归档'} · ${p.words} 字`,
        run: () => this.codex.openPost(p.slug),
      }));

    this.items = [...statics.slice(0, q ? 5 : 4), ...postMatches];
    this.selectedIdx = 0;

    if (!this.elList) return;
    if (this.items.length === 0) {
      this.elList.innerHTML = `<div class="cmd-empty">未找到匹配的文章或区域</div>`;
      return;
    }

    this.elList.innerHTML = this.items
      .map(
        (it, idx) => `
      <button type="button" class="cmd-item ${idx === 0 ? 'active' : ''}" data-cmd-idx="${idx}">
        <span class="cmd-badge">${escapeHtml(it.group)}</span>
        <span class="cmd-main">
          <strong>${escapeHtml(it.title)}</strong>
          <small>${escapeHtml(it.sub)}</small>
        </span>
      </button>`
      )
      .join('');
  }

  _execute(idx) {
    const item = this.items[idx];
    if (!item) return;
    this.toggle(false);
    item.run();
  }

  _bindEvents() {
    this.elTrigger?.addEventListener('click', () => this.toggle(true));
    this.elBackdrop?.addEventListener('click', (e) => { if (e.target === this.elBackdrop) this.toggle(false); });
    this.elInput?.addEventListener('input', (e) => this._render(e.target.value));
    this.elList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cmd-idx]');
      if (btn) this._execute(Number(btn.dataset.cmdIdx));
    });

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.toggle();
        return;
      }
      if (!this.open) return;
      if (e.key === 'Escape') { e.preventDefault(); this.toggle(false); }
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.selectedIdx = (this.selectedIdx + 1) % Math.max(this.items.length, 1);
        this._syncActive();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.selectedIdx = (this.selectedIdx - 1 + this.items.length) % Math.max(this.items.length, 1);
        this._syncActive();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this._execute(this.selectedIdx);
      }
    });
  }

  _syncActive() {
    this.elList?.querySelectorAll('.cmd-item').forEach((el, idx) => {
      const active = idx === this.selectedIdx;
      el.classList.toggle('active', active);
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  }
}
