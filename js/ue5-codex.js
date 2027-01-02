/**
 * All Articles Archive & Chunk-Cached Article Reader
 * - Uses real <a href="#/post/<slug>"> cards so normal click, middle-click, and right-click all work natively
 * - Full bidirectional hash routing (Back/Forward & anchor navigation cleanly close/open reader)
 */
import { PROFILE } from './ue5-profile.js';
import { FormatCount } from './ue5-blog-api.js?v=v38';
import { CommentSection } from './ue5-comments.js?v=v38';

const PAGE_SIZE = 12;

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export class CodexReader {
  constructor({ engine, sound, onPostsLoaded, onPostOpened, notify, api = null }) {
    this.engine = engine;
    this.sound = sound;
    this.onPostsLoaded = onPostsLoaded;
    this.onPostOpened = onPostOpened;
    this.notify = notify;
    this.api = api;

    this.posts = [];
    this.postMetaMap = new Map();
    this.chunkCache = new Map();
    this.stats = null;
    this.filtered = [];
    this.visibleCount = PAGE_SIZE;
    this.activeCategory = 'ALL';
    this.activeYear = 'ALL';
    this.searchQuery = '';
    this.currentSlug = null;
    this._returnHash = '#codex';
    this._prevFocusEl = null;

    this.elGrid = document.getElementById('codex-grid');
    this.elCats = document.getElementById('codex-categories');
    this.elYears = document.getElementById('codex-year-bars');
    this.elSearch = document.getElementById('codex-search');
    this.elSummary = document.getElementById('codex-result-count');
    this.elLoadMore = document.getElementById('codex-load-more');
    this.elAboutBars = document.getElementById('about-cat-bars');

    this.elModal = document.getElementById('reader-modal');
    this.elProgress = document.getElementById('reader-progress');
    this.elReaderTitle = document.getElementById('reader-title');
    this.elReaderMeta = document.getElementById('reader-meta');
    this.elReaderBody = document.getElementById('reader-body');
    this.elReaderToc = document.getElementById('reader-toc');
    this.elReaderNav = document.getElementById('reader-prev-next');
    this.elReaderScroll = document.getElementById('reader-scroll');
    this.elLightbox = document.getElementById('img-lightbox');
    this.elLightboxImg = document.getElementById('img-lightbox-src');

    // Live views / comments (blog service; silently absent when offline)
    this.comments = new CommentSection({
      api,
      el: document.getElementById('reader-comments'),
      notify,
      onCountChange: (slug) => {
        if (slug && slug === this.currentSlug) this._syncReaderStats(slug);
      },
    });
    this.api?.onStatsChange(() => {
      this._syncCardStats();
      if (this.currentSlug) this._syncReaderStats(this.currentSlug);
    });

    this._bindEvents();
  }

  _statsHtml(slug) {
    const st = this.api?.getPostStat(slug);
    if (!st) return '';
    return `👁 ${FormatCount(st.views)} · 💬 ${FormatCount(st.comments)}`;
  }

  _syncCardStats() {
    this.elGrid?.querySelectorAll('[data-card-stats]').forEach((el) => {
      const txt = this._statsHtml(el.dataset.cardStats);
      el.textContent = txt;
      el.hidden = !txt;
    });
  }

  _syncReaderStats(slug) {
    const st = this.api?.getPostStat(slug);
    const elViews = document.getElementById('reader-views');
    const elComments = document.getElementById('reader-comment-count');
    if (elViews) {
      elViews.hidden = !st;
      if (st) elViews.textContent = `👁 ${FormatCount(st.views)} 阅读`;
      if (st) elViews.title = `${st.views.toLocaleString()} 次阅读（含 CSDN 历史阅读）`;
    }
    if (elComments) {
      elComments.hidden = !st;
      if (st) elComments.textContent = `💬 ${FormatCount(st.comments)} 评论`;
    }
  }

  async init() {
    try {
      const [postsRes, statsRes] = await Promise.all([
        fetch('./data/posts-index.json'),
        fetch('./data/stats.json'),
      ]);
      if (!postsRes.ok || !statsRes.ok) throw new Error('Failed to load posts index');
      this.posts = await postsRes.json();
      this.stats = await statsRes.json();
      this.postMetaMap = new Map(this.posts.map((p) => [p.slug, p]));

      this._hydrateGlobalCounters();
      this._renderAboutCategoryBars();
      this._renderYearChart();
      this._renderCategories();
      this._applyFilters();
      this.onPostsLoaded?.(this.posts, this.stats);

      this._checkHashRoute();
    } catch (err) {
      if (this.elGrid) {
        this.elGrid.innerHTML = `<div class="codex-empty">无法加载文章索引，请刷新重试。</div>`;
      }
      console.error(err);
    }
  }

  _hydrateGlobalCounters() {
    if (!this.stats) return;
    document.querySelectorAll('[data-stat-posts]').forEach((el) => {
      el.textContent = String(this.stats.totalPosts);
    });
    document.querySelectorAll('[data-stat-words]').forEach((el) => {
      el.textContent = `${(this.stats.totalWords / 10000).toFixed(1)}W+`;
    });
    document.querySelectorAll('[data-stat-cats]').forEach((el) => {
      el.textContent = String(this.stats.categories.length);
    });
  }

  _renderAboutCategoryBars() {
    if (!this.elAboutBars || !this.stats) return;
    const top = this.stats.categories.slice(0, 10);
    const maxCnt = Math.max(...top.map((c) => c.count), 1);
    this.elAboutBars.innerHTML = top
      .map((c) => {
        const pct = Math.max(8, Math.round((c.count / maxCnt) * 100));
        return `
        <button type="button" class="cat-bar-row" data-jump-cat="${escapeHtml(c.name)}">
          <span class="cat-bar-name">${escapeHtml(c.name)}</span>
          <span class="cat-bar-track"><span class="cat-bar-fill" style="width:${pct}%"></span></span>
          <span class="cat-bar-cnt">${c.count} 篇</span>
        </button>`;
      })
      .join('');
  }

  _renderYearChart() {
    if (!this.elYears || !this.stats) return;
    const maxCount = Math.max(...this.stats.years.map((y) => y.count), 1);
    const items = [
      `<button type="button" class="year-chip ${this.activeYear === 'ALL' ? 'active' : ''}" data-year="ALL">
        <span class="year-bar-wrap"><span class="year-bar" style="height:100%"></span></span>
        <span class="year-label">全部</span>
        <span class="year-num">${this.stats.totalPosts}</span>
      </button>`,
      ...this.stats.years.map((y) => {
        const pct = Math.max(14, Math.round((Math.log1p(y.count) / Math.log1p(maxCount)) * 100));
        return `<button type="button" class="year-chip ${this.activeYear === y.year ? 'active' : ''}" data-year="${y.year}">
          <span class="year-bar-wrap"><span class="year-bar" style="height:${pct}%"></span></span>
          <span class="year-label">${y.year}</span>
          <span class="year-num">${y.count}</span>
        </button>`;
      }),
    ];
    this.elYears.innerHTML = items.join('');
  }

  _renderCategories() {
    if (!this.elCats || !this.stats) return;
    const topCats = this.stats.categories.slice(0, 16);
    const html = [
      `<button type="button" class="cat-pill ${this.activeCategory === 'ALL' ? 'active' : ''}" data-cat="ALL">全部 <span>${this.stats.totalPosts}</span></button>`,
      ...topCats.map(
        (c) => `<button type="button" class="cat-pill ${this.activeCategory === c.name ? 'active' : ''}" data-cat="${escapeHtml(c.name)}">${escapeHtml(c.name)} <span>${c.count}</span></button>`
      ),
    ];
    this.elCats.innerHTML = html.join('');
  }

  selectCategory(catName) {
    this.activeCategory = catName;
    this.activeYear = 'ALL';
    this.searchQuery = '';
    if (this.elSearch) this.elSearch.value = '';
    this.elYears?.querySelectorAll('.year-chip').forEach((b) => b.classList.toggle('active', b.dataset.year === 'ALL'));
    this.elCats?.querySelectorAll('.cat-pill').forEach((b) => b.classList.toggle('active', b.dataset.cat === catName));
    this._applyFilters();
    this.sound?.playSelect();
  }

  resetFilters({ keepCategory = false, keepYear = false } = {}) {
    if (!keepCategory) this.activeCategory = 'ALL';
    if (!keepYear) this.activeYear = 'ALL';
    this.searchQuery = '';
    if (this.elSearch) this.elSearch.value = '';
    this.elYears?.querySelectorAll('.year-chip').forEach((b) => b.classList.toggle('active', b.dataset.year === this.activeYear));
    this.elCats?.querySelectorAll('.cat-pill').forEach((b) => b.classList.toggle('active', b.dataset.cat === this.activeCategory));
    this._applyFilters();
    this.sound?.playSelect();
  }

  _syncFilterCounts() {
    const q = this.searchQuery.trim().toLowerCase();
    const matchesQuery = (p) => {
      if (!q) return true;
      return `${p.title} ${p.excerpt} ${p.categories.join(' ')} ${p.tags.join(' ')} ${p.date}`.toLowerCase().includes(q);
    };

    // Dynamic category counts under the currently active year (+ search query)
    if (this.elCats) {
      const yearScoped = this.posts.filter((p) => (this.activeYear === 'ALL' || p.year === this.activeYear) && matchesQuery(p));
      const catCounts = new Map();
      for (const p of yearScoped) {
        for (const c of p.categories) catCounts.set(c, (catCounts.get(c) || 0) + 1);
      }
      this.elCats.querySelectorAll('.cat-pill').forEach((btn) => {
        const cat = btn.dataset.cat;
        const cnt = cat === 'ALL' ? yearScoped.length : (catCounts.get(cat) || 0);
        const span = btn.querySelector('span');
        if (span) span.textContent = String(cnt);
        btn.classList.toggle('is-empty', cat !== 'ALL' && cnt === 0);
      });
    }

    // Dynamic year counts under the currently active category (+ search query)
    if (this.elYears) {
      const catScoped = this.posts.filter((p) => (this.activeCategory === 'ALL' || p.categories.includes(this.activeCategory)) && matchesQuery(p));
      const yearCounts = new Map();
      for (const p of catScoped) {
        yearCounts.set(p.year, (yearCounts.get(p.year) || 0) + 1);
      }
      this.elYears.querySelectorAll('.year-chip').forEach((btn) => {
        const yr = btn.dataset.year;
        const cnt = yr === 'ALL' ? catScoped.length : (yearCounts.get(yr) || 0);
        const num = btn.querySelector('.year-num');
        if (num) num.textContent = String(cnt);
        btn.classList.toggle('is-empty', yr !== 'ALL' && cnt === 0);
      });
    }
  }

  _applyFilters() {
    const q = this.searchQuery.trim().toLowerCase();
    this.filtered = this.posts.filter((p) => {
      if (this.activeYear !== 'ALL' && p.year !== this.activeYear) return false;
      if (this.activeCategory !== 'ALL' && !p.categories.includes(this.activeCategory)) return false;
      if (q) {
        const hay = `${p.title} ${p.excerpt} ${p.categories.join(' ')} ${p.tags.join(' ')} ${p.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    this.visibleCount = PAGE_SIZE;
    this._syncFilterCounts();
    this._renderGrid();
  }

  _renderGrid() {
    if (!this.elGrid) return;
    if (this.elSummary) {
      const tags = [];
      if (this.activeYear !== 'ALL') tags.push(`${this.activeYear} 年`);
      if (this.activeCategory !== 'ALL') tags.push(this.activeCategory);
      if (this.searchQuery.trim()) tags.push(`「${this.searchQuery.trim()}」`);
      const scope = tags.length > 0 ? ` · 当前筛选：${tags.join(' + ')}` : '';
      this.elSummary.textContent = `共 ${this.filtered.length} / ${this.posts.length} 篇文章${scope}`;
    }

    if (this.filtered.length === 0) {
      const activeLabels = [];
      if (this.activeYear !== 'ALL') activeLabels.push(`${this.activeYear} 年`);
      if (this.activeCategory !== 'ALL') activeLabels.push(`「${escapeHtml(this.activeCategory)}」`);
      if (this.searchQuery.trim()) activeLabels.push(`关键词「${escapeHtml(this.searchQuery.trim())}」`);

      const catTotal = this.activeCategory !== 'ALL'
        ? this.posts.filter((p) => p.categories.includes(this.activeCategory)).length
        : 0;
      const yearTotal = this.activeYear !== 'ALL'
        ? this.posts.filter((p) => p.year === this.activeYear).length
        : 0;

      const actions = [];
      if (this.activeYear !== 'ALL' && this.activeCategory !== 'ALL' && catTotal > 0) {
        actions.push(`<button type="button" class="ue-btn primary sm" data-reset-filter="keep-cat">查看全部年份的「${escapeHtml(this.activeCategory)}」(${catTotal} 篇)</button>`);
      }
      if (this.activeYear !== 'ALL' && this.activeCategory !== 'ALL' && yearTotal > 0) {
        actions.push(`<button type="button" class="ue-btn ghost sm" data-reset-filter="keep-year">仅看 ${this.activeYear} 年全部 (${yearTotal} 篇)</button>`);
      }
      actions.push(`<button type="button" class="ue-btn ghost sm" data-reset-filter="all">重置全部筛选</button>`);

      this.elGrid.innerHTML = `
        <div class="codex-empty">
          <div class="codex-empty-msg">在 ${activeLabels.join(' + ') || '当前条件'} 下没有匹配的文章</div>
          <div class="codex-empty-actions">${actions.join('')}</div>
        </div>`;
      if (this.elLoadMore) this.elLoadMore.style.display = 'none';
      return;
    }

    const slice = this.filtered.slice(0, this.visibleCount);
    this.elGrid.innerHTML = slice
      .map(
        (p) => `
      <a class="codex-card" href="#/post/${encodeURIComponent(p.slug)}" data-open-post="${escapeHtml(p.slug)}">
        <div class="codex-card-top">
          <span class="codex-cat">${escapeHtml(p.categories[0] || '技术归档')}</span>
          <span class="codex-date">${escapeHtml(p.date)}</span>
        </div>
        <h3 class="codex-card-title">${escapeHtml(p.title)}</h3>
        <p class="codex-card-excerpt">${escapeHtml(p.excerpt)}</p>
        <div class="codex-card-foot">
          <span class="codex-card-metrics">
            <span>${p.words.toLocaleString()} 字 · ${p.minutes} 分钟</span>
            <span class="codex-card-stats" data-card-stats="${escapeHtml(p.slug)}"${this._statsHtml(p.slug) ? '' : ' hidden'}>${escapeHtml(this._statsHtml(p.slug))}</span>
          </span>
          <span class="codex-open-hint">展开全文 →</span>
        </div>
      </a>`
      )
      .join('');

    if (this.elLoadMore) {
      const remaining = this.filtered.length - this.visibleCount;
      this.elLoadMore.style.display = remaining > 0 ? 'inline-flex' : 'none';
      this.elLoadMore.textContent = `加载更多文章（剩余 ${remaining} 篇）`;
    }
  }

  async _loadPostFromChunk(slug) {
    const meta = this.postMetaMap.get(slug);
    const chunkIdx = meta ? meta.chunk : 0;

    if (!this.chunkCache.has(chunkIdx)) {
      const res = await fetch(`./data/chunk-${chunkIdx}.json`);
      if (!res.ok) throw new Error(`Chunk ${chunkIdx} unavailable`);
      this.chunkCache.set(chunkIdx, await res.json());
    }
    const chunk = this.chunkCache.get(chunkIdx);
    if (chunk[slug]) return chunk[slug];

    const totalChunks = this.stats?.chunkCount || 8;
    for (let i = 0; i < totalChunks; i++) {
      if (!this.chunkCache.has(i)) {
        const res = await fetch(`./data/chunk-${i}.json`);
        if (res.ok) this.chunkCache.set(i, await res.json());
      }
      if (this.chunkCache.get(i)?.[slug]) return this.chunkCache.get(i)[slug];
    }
    throw new Error('Post not found');
  }

  async openPost(slug, pushHash = true) {
    if (!slug || !this.elModal) return;
    const wasOpen = this.elModal.classList.contains('open');
    if (!wasOpen) {
      this._prevFocusEl = document.activeElement;
      const inRpg = document.body.classList.contains('rpg-active');
      this._returnHash = location.hash && !location.hash.startsWith('#/post/') ? location.hash : (inRpg ? '' : '#codex');
    }
    const reqSlug = slug;
    this.currentSlug = reqSlug;
    this.comments?.reset();
    this.sound?.playSelect();

    if (pushHash) {
      const targetHash = `#/post/${encodeURIComponent(reqSlug)}`;
      if (location.hash !== targetHash) {
        history.pushState(null, '', targetHash);
      }
    }

    this.elModal.classList.add('open');
    this.elModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('reader-open');
    if (this.engine) this.engine.readerDim = 1.0;

    if (this.elReaderTitle) this.elReaderTitle.textContent = '加载中...';
    if (this.elReaderBody) this.elReaderBody.innerHTML = '<div class="reader-loading">正在加载文章内容...</div>';
    if (this.elReaderScroll) this.elReaderScroll.scrollTop = 0;
    if (this.elProgress) this.elProgress.style.width = '0%';
    if (!wasOpen) document.getElementById('reader-close')?.focus();

    try {
      const post = await this._loadPostFromChunk(reqSlug);
      if (this.currentSlug !== reqSlug || !this.elModal.classList.contains('open')) return;
      this._renderPostDetail(post);
      this.onPostOpened?.(post.slug || reqSlug);
      this._afterPostRendered(post.slug || reqSlug);
    } catch {
      if (this.currentSlug !== reqSlug || !this.elModal.classList.contains('open')) return;
      if (this.elReaderTitle) this.elReaderTitle.textContent = '文章未找到';
      if (this.elReaderBody) this.elReaderBody.innerHTML = '<p>未能加载该文章，请返回文章列表重试。</p>';
    }
  }

  _afterPostRendered(slug) {
    this._syncReaderStats(slug);
    this.comments?.load(slug);
    this.api?.ReportView(slug).then((res) => {
      if (res && this.currentSlug === slug) this._syncReaderStats(slug);
    });
  }

  _renderPostDetail(post) {
    if (this.elReaderTitle) this.elReaderTitle.textContent = post.title;
    if (this.elReaderMeta) {
      const cats = post.categories.map((c) => `<span class="meta-badge">${escapeHtml(c)}</span>`).join('');
      this.elReaderMeta.innerHTML = `
        ${cats}
        <span class="meta-item">${escapeHtml(post.date.slice(0, 10))}</span>
        <span class="meta-item">${post.words.toLocaleString()} 字 · 约 ${post.minutes} 分钟</span>
        <span class="meta-item meta-views" id="reader-views" hidden></span>
        <span class="meta-item meta-comments" id="reader-comment-count" hidden></span>
      `;
    }

    if (this.elReaderBody) {
      this.elReaderBody.innerHTML =
        post.html +
        `
        <div class="reader-reward">
          <div class="reward-copy">
            <strong>感谢支持</strong>
            <span>勿忘初心，just keep move .</span>
          </div>
          <div class="reward-actions">
            <button type="button" class="ue-btn ghost sm" data-copy-link>复制文章链接</button>
            <button type="button" class="ue-btn primary sm" data-toggle-qr aria-expanded="false" aria-controls="reader-reward-qrs">打赏支持</button>
          </div>
          <div class="reward-qrs" id="reader-reward-qrs">
            <div class="qr-card"><img src="${PROFILE.weixinQr}" alt="微信赞赏" loading="lazy" /><span>微信</span></div>
            <div class="qr-card"><img src="${PROFILE.alipayQr}" alt="支付宝赞赏" loading="lazy" /><span>支付宝</span></div>
          </div>
        </div>`;
    }

    if (this.elReaderToc) {
      if (post.toc && post.toc.length > 0) {
        this.elReaderToc.innerHTML =
          `<div class="toc-heading">文章目录</div>` +
          post.toc
            .map((h) => `<a href="#${h.id}" class="toc-link lvl-${h.level}" data-toc-target="${h.id}">${escapeHtml(h.text)}</a>`)
            .join('');
      } else {
        this.elReaderToc.innerHTML = `<div class="toc-heading">文章目录</div><div class="toc-empty">目录，不存在的…</div>`;
      }
    }

    if (this.elReaderNav) {
      this.elReaderNav.innerHTML = `
        <button type="button" class="nav-adj prev" ${post.prev ? `data-open-post="${escapeHtml(post.prev.slug)}"` : 'disabled'}>
          <span class="adj-label">← 上一篇</span>
          <span class="adj-title">${post.prev ? escapeHtml(post.prev.title) : '已是最新一篇'}</span>
        </button>
        <button type="button" class="nav-adj next" ${post.next ? `data-open-post="${escapeHtml(post.next.slug)}"` : 'disabled'}>
          <span class="adj-label">下一篇 →</span>
          <span class="adj-title">${post.next ? escapeHtml(post.next.title) : '已是最后一篇'}</span>
        </button>
      `;
    }
  }

  _closeLightbox() {
    if (!this.elLightbox?.classList.contains('open')) return;
    this.elLightbox.classList.remove('open');
    this.elLightbox.setAttribute('aria-hidden', 'true');
  }

  closePost(updateHash = true) {
    if (!this.elModal?.classList.contains('open')) return;
    this._closeLightbox();
    this.elModal.classList.remove('open');
    this.elModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('reader-open');
    if (this.engine) this.engine.readerDim = 0.0;
    this.currentSlug = null;
    this.comments?.reset();
    if (updateHash && location.hash.startsWith('#/post/')) {
      const inRpg = document.body.classList.contains('rpg-active');
      const fallbackUrl = inRpg
        ? (this._returnHash && !this._returnHash.startsWith('#/post/') ? this._returnHash : `${location.pathname}${location.search}`)
        : (this._returnHash && !this._returnHash.startsWith('#/post/') ? this._returnHash : '#codex');
      history.replaceState(null, '', fallbackUrl);
    }
    const prev = this._prevFocusEl;
    this._prevFocusEl = null;
    if (prev && prev.isConnected && !prev.closest('[aria-hidden="true"]') && typeof prev.focus === 'function') {
      prev.focus();
    }
    this.sound?.playTick();
  }

  _checkHashRoute() {
    const m = location.hash.match(/^#\/post\/(.+)$/);
    if (m) {
      let slug = m[1];
      try {
        slug = decodeURIComponent(m[1]);
      } catch {
        // Keep raw slug if malformed percent-encoding
      }
      if (slug !== this.currentSlug) {
        this.openPost(slug, false);
      }
    } else if (this.elModal?.classList.contains('open')) {
      // Browser Back button or anchor link navigated away from #/post/...
      this.closePost(false);
    }
  }

  _bindEvents() {
    this.elAboutBars?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump-cat]');
      if (!btn) return;
      this.selectCategory(btn.dataset.jumpCat);
      document.getElementById('codex')?.scrollIntoView({ behavior: 'smooth' });
    });

    this.elSearch?.addEventListener('input', (e) => {
      this.searchQuery = e.target.value;
      this._applyFilters();
    });

    this.elCats?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      this.activeCategory = btn.dataset.cat;
      this.elCats.querySelectorAll('.cat-pill').forEach((b) => b.classList.toggle('active', b === btn));
      this._applyFilters();
      this.sound?.playTick();
    });

    this.elYears?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-year]');
      if (!btn) return;
      this.activeYear = btn.dataset.year;
      this.elYears.querySelectorAll('.year-chip').forEach((b) => b.classList.toggle('active', b === btn));
      this._applyFilters();
      this.sound?.playTick();
    });

    this.elLoadMore?.addEventListener('click', () => {
      this.visibleCount += PAGE_SIZE;
      this._renderGrid();
      this.sound?.playTick();
    });

    // Real <a> card click: allow Ctrl/Meta/Shift/middle-click in new tab, intercept normal click to open modal
    this.elGrid?.addEventListener('click', (e) => {
      const resetBtn = e.target.closest('[data-reset-filter]');
      if (resetBtn) {
        const mode = resetBtn.dataset.resetFilter;
        if (mode === 'keep-cat') this.resetFilters({ keepCategory: true });
        else if (mode === 'keep-year') this.resetFilters({ keepYear: true });
        else this.resetFilters();
        return;
      }
      const card = e.target.closest('a[data-open-post]');
      if (!card) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      this.openPost(card.dataset.openPost);
    });

    document.getElementById('reader-close')?.addEventListener('click', () => this.closePost());
    this.elModal?.addEventListener('click', (e) => { if (e.target === this.elModal) this.closePost(); });

    this.elReaderNav?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-post]');
      if (btn && !btn.disabled) this.openPost(btn.dataset.openPost);
    });

    this.elReaderToc?.addEventListener('click', (e) => {
      const link = e.target.closest('[data-toc-target]');
      if (!link) return;
      e.preventDefault();
      this.elReaderBody?.querySelector(`#${CSS.escape(link.dataset.tocTarget)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    this.elReaderBody?.addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('[data-copy-code]');
      if (copyBtn) {
        const code = copyBtn.closest('.codex-codeblock')?.querySelector('pre')?.innerText || '';
        try {
          await navigator.clipboard.writeText(code);
          copyBtn.textContent = 'COPIED ✓';
          this.notify?.('代码已复制到剪贴板');
          setTimeout(() => (copyBtn.textContent = 'COPY'), 1600);
        } catch {}
        return;
      }
      const qrBtn = e.target.closest('[data-toggle-qr]');
      if (qrBtn) {
        const qrs = document.getElementById('reader-reward-qrs');
        const isOpen = qrs?.classList.toggle('open');
        qrBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
        this.sound?.playTick();
        return;
      }
      const linkBtn = e.target.closest('[data-copy-link]');
      if (linkBtn) {
        try {
          await navigator.clipboard.writeText(window.location.href);
          linkBtn.textContent = '链接已复制 ✓';
          this.notify?.('文章链接已复制');
          setTimeout(() => (linkBtn.textContent = '复制文章链接'), 1800);
        } catch {}
        return;
      }
      const img = e.target.closest('img[data-lightbox]');
      if (img && this.elLightbox && this.elLightboxImg) {
        this.elLightboxImg.src = img.src;
        this.elLightbox.classList.add('open');
        this.elLightbox.setAttribute('aria-hidden', 'false');
        this.elLightbox.focus();
      }
    });

    this.elReaderBody?.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement)) return;
        const src = img.getAttribute('src') || '';
        const step = Number(img.dataset.retry || '0');
        // Automatic jsDelivr CDN mirror fallback for raw.githubusercontent.com images in mainland China
        const ghMatch = src.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i);
        if (ghMatch && step === 0) {
          img.dataset.retry = '1';
          img.src = `https://fastly.jsdelivr.net/gh/${ghMatch[1]}/${ghMatch[2]}@${ghMatch[3]}/${ghMatch[4]}`;
          return;
        }
        const jsdMatch = src.match(/^https?:\/\/fastly\.jsdelivr\.net\/(.+)$/i);
        if (jsdMatch && step === 1) {
          img.dataset.retry = '2';
          img.src = `https://cdn.jsdelivr.net/${jsdMatch[1]}`;
          return;
        }
        img.closest('figure')?.classList.add('img-error');
      },
      true
    );

    this.elLightbox?.addEventListener('click', () => this._closeLightbox());

    this.elReaderScroll?.addEventListener('scroll', () => {
      if (!this.elProgress) return;
      const el = this.elReaderScroll;
      this.elProgress.style.width = `${Math.min(100, (el.scrollTop / Math.max(el.scrollHeight - el.clientHeight, 1)) * 100)}%`;
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('cmd-palette')?.classList.contains('open')) return;
        if (this.elLightbox?.classList.contains('open')) this._closeLightbox();
        else if (this.elModal?.classList.contains('open')) this.closePost();
      }
    });

    window.addEventListener('hashchange', () => this._checkHashRoute());
    window.addEventListener('popstate', () => this._checkHashRoute());
  }
}
