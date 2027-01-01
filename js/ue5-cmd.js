/**
 * UE5 Quick Command Palette (Ctrl+K / Cmd+K)
 */
import { VIEW_MODES } from './ue5-engine.js';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export class CommandPalette {
  constructor({ hud, codex, sound }) {
    this.hud = hud;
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
      ...VIEW_MODES.map((m) => ({
        group: 'UE5 视口',
        title: `切换渲染模式：${m.label}`,
        sub: `快捷键 ${m.id + 1}`,
        run: () => this.hud.setViewMode(m.id),
      })),
      {
        group: 'UE5 视口',
        title: '进入 / 退出 3D 自由视角 (Free Cam)',
        sub: '拖拽旋转 · 滚轮缩放 · WASD 飞行',
        run: () => this.hud.toggleFreeCam(),
      },
      {
        group: '站内导航',
        title: '博主其人',
        sub: '#about',
        run: () => { this.codex.closePost(false); document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' }); },
      },
      {
        group: '站内导航',
        title: '个人项目',
        sub: '#projects',
        run: () => { this.codex.closePost(false); document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' }); },
      },
      {
        group: '站内导航',
        title: '所有文章',
        sub: '#codex',
        run: () => { this.codex.closePost(false); document.getElementById('codex')?.scrollIntoView({ behavior: 'smooth' }); },
      },
      {
        group: '站内导航',
        title: '留言板',
        sub: '#contact',
        run: () => { this.codex.closePost(false); document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' }); },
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
      .slice(0, q ? 12 : 6)
      .map((p) => ({
        group: '文章',
        title: p.title,
        sub: `${p.date} · ${p.categories[0] || '技术归档'} · ${p.words} 字`,
        run: () => this.codex.openPost(p.slug),
      }));

    this.items = [...statics.slice(0, 6), ...postMatches];
    this.selectedIdx = 0;

    if (!this.elList) return;
    if (this.items.length === 0) {
      this.elList.innerHTML = `<div class="cmd-empty">未找到匹配的文章或指令</div>`;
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
