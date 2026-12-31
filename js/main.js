/**
 * Royalchen UE5 Personal Website — Application Bootstrap
 */
import { UE5Engine } from './ue5-engine.js';
import { SoundEngine } from './ue5-audio.js';
import { ViewportHUD } from './ue5-hud.js';
import { CodexReader } from './ue5-codex.js';
import { CommandPalette } from './ue5-cmd.js';
import { ServerTopologySim } from './ue5-sim.js';
import { PROFILE, ARCHITECT_NODES, PROJECTS } from './ue5-profile.js';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderArchitectNodes() {
  const container = document.getElementById('architect-grid');
  if (!container) return;
  container.innerHTML = ARCHITECT_NODES.map(
    (node) => `
    <article class="ue-card blueprint-card accent-${node.accent}" data-tilt>
      <div class="bp-header">
        <span class="bp-pin left"></span>
        <span class="bp-code">${node.code}</span>
        <span class="bp-sub">${node.subtitle}</span>
        <span class="bp-pin right"></span>
      </div>
      <h3 class="bp-title">${escapeHtml(node.title)}</h3>
      <p class="bp-desc">${escapeHtml(node.summary)}</p>
      <div class="bp-specs">
        ${node.specs.map((sp) => `<span class="spec-chip">${escapeHtml(sp)}</span>`).join('')}
      </div>
      <div class="bp-foot">
        <span class="bp-metric-label">${node.metrics.label}</span>
        <span class="bp-metric-val">${node.metrics.value}</span>
      </div>
    </article>`
  ).join('');
}

function renderProjects(filter = 'all') {
  const container = document.getElementById('projects-grid');
  if (!container) return;
  const list = filter === 'all' ? PROJECTS : PROJECTS.filter((p) => p.stack === filter);
  container.innerHTML = list
    .map(
      (p, idx) => `
    <a class="ue-card project-card ${idx === 0 && filter === 'all' ? 'featured' : ''}" href="${p.url}" target="_blank" rel="noopener noreferrer" data-tilt>
      <div class="proj-top">
        <span class="proj-badge">${escapeHtml(p.badge)}</span>
        <span class="proj-lang">${escapeHtml(p.lang)}</span>
      </div>
      <div class="proj-head">
        <h3 class="proj-name">${escapeHtml(p.name)}</h3>
        <div class="proj-stats">
          ${p.stars > 0 ? `<span class="stat-pill">★ ${p.stars}</span>` : ''}
          ${p.forks > 0 ? `<span class="stat-pill">⑂ ${p.forks}</span>` : ''}
        </div>
      </div>
      <div class="proj-tagline">${escapeHtml(p.tagline)}</div>
      <p class="proj-desc">${escapeHtml(p.description)}</p>
      <div class="proj-tags">
        ${p.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}
      </div>
      <div class="proj-link-row">
        <span>INSPECT REPOSITORY</span>
        <span class="arrow">↗</span>
      </div>
    </a>`
    )
    .join('');

  bindCardTilt(container);
}

function bindCardTilt(scope = document) {
  scope.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      const rx = (0.5 - y) * 6;
      const ry = (x - 0.5) * 7;
      card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

function initScrollRevealAndNav(engine) {
  const sections = [...document.querySelectorAll('section[data-chapter]')];
  const navLinks = [...document.querySelectorAll('.nav-link[data-target]')];

  const onScroll = () => {
    const doc = document.documentElement;
    const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
    const progress = window.scrollY / maxScroll;
    engine?.setScrollProgress(progress);

    const bar = document.getElementById('scroll-telemetry-fill');
    if (bar) bar.style.height = `${Math.min(100, progress * 100)}%`;

    let currentId = sections[0]?.id || 'nexus';
    const probeY = window.scrollY + window.innerHeight * 0.36;
    for (const sec of sections) {
      if (sec.offsetTop <= probeY) currentId = sec.id;
    }
    navLinks.forEach((a) => a.classList.toggle('active', a.dataset.target === currentId));
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
  );
  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
}

function bindContactActions(sound, hud) {
  document.getElementById('hero-freecam-cta')?.addEventListener('click', () => hud.toggleFreeCam(true));

  document.getElementById('copy-email-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      const orig = btn.textContent;
      btn.textContent = '已复制邮箱 ✓';
      sound?.playSelect();
      setTimeout(() => (btn.textContent = orig), 2000);
    } catch {}
  });

  document.getElementById('copy-qq-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(PROFILE.qqGroup);
      const orig = btn.textContent;
      btn.textContent = '已复制群号 ✓';
      sound?.playSelect();
      setTimeout(() => (btn.textContent = orig), 2000);
    } catch {}
  });

  document.querySelectorAll('[data-proj-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-proj-filter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderProjects(btn.dataset.projFilter);
      sound?.playTick();
    });
  });

  const navToggle = document.getElementById('mobile-nav-toggle');
  const navLinksWrap = document.getElementById('top-nav-links');
  navToggle?.addEventListener('click', () => {
    navLinksWrap?.classList.toggle('mobile-open');
    sound?.playTick();
  });
  navLinksWrap?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => navLinksWrap.classList.remove('mobile-open'));
  });
}

function bootstrap() {
  const sound = new SoundEngine();

  let engine = null;
  let hud = null;
  const canvas = document.getElementById('ue5-viewport');
  try {
    engine = new UE5Engine(canvas, (tel) => hud?.updateTelemetry(tel));
    engine.start();
  } catch (err) {
    console.warn('[UE5Engine] WebGL2 fallback mode active:', err);
    document.body.classList.add('webgl-fallback');
  }

  hud = new ViewportHUD(engine, sound);

  renderArchitectNodes();
  new ServerTopologySim('server-sim-mount', sound);
  renderProjects('all');
  bindCardTilt(document);

  let palette = null;
  const codex = new CodexReader({
    engine,
    sound,
    onPostsLoaded: (posts) => palette?.setPosts(posts),
  });
  palette = new CommandPalette({ hud, codex, sound });
  codex.init();

  initScrollRevealAndNav(engine);
  bindContactActions(sound, hud);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.getElementById('ue5-boot')?.classList.add('done');
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
