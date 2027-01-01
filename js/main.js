/**
 * Royalchen UE5 Theme — Application Bootstrap
 */
import { UE5Engine } from './ue5-engine.js';
import { SoundEngine } from './ue5-audio.js';
import { ViewportHUD } from './ue5-hud.js';
import { CodexReader } from './ue5-codex.js';
import { CommandPalette } from './ue5-cmd.js';
import { PROFILE, PROJECTS } from './ue5-profile.js';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('ue-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function renderProjects(filter = 'all') {
  const container = document.getElementById('projects-grid');
  if (!container) return;
  const list = filter === 'all' ? PROJECTS : PROJECTS.filter((p) => p.stack === filter);
  container.innerHTML = list
    .map(
      (p) => `
    <a class="ue-card project-card" href="${p.url}" target="_blank" rel="noopener noreferrer" data-sheen>
      <div class="proj-top">
        <span class="proj-lang">${escapeHtml(p.lang)}</span>
        <div class="proj-stats">
          ${p.stars > 0 ? `<span class="stat-pill">★ ${p.stars}</span>` : ''}
          ${p.forks > 0 ? `<span class="stat-pill">⑂ ${p.forks}</span>` : ''}
        </div>
      </div>
      <h3 class="proj-name">${escapeHtml(p.name)}</h3>
      <p class="proj-desc">${escapeHtml(p.description)}</p>
      <div class="proj-link-row">
        <span>GitHub</span>
        <span class="arrow">↗</span>
      </div>
    </a>`
    )
    .join('');

  bindSpecularSheen(container);
}

// Pure CSS custom property specular tracking (never mutates transform on pointermove, so clicks never miss!)
function bindSpecularSheen(scope = document) {
  scope.querySelectorAll('[data-sheen]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
      const y = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
      card.style.setProperty('--mx', `${x.toFixed(1)}%`);
      card.style.setProperty('--my', `${y.toFixed(1)}%`);
    });
  });
}

function initScrollRevealAndNav(engine, codex) {
  const sections = [...document.querySelectorAll('section[data-chapter]')];
  const navLinks = [...document.querySelectorAll('.nav-link[data-target]')];

  const onScroll = () => {
    const doc = document.documentElement;
    const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
    const progress = window.scrollY / maxScroll;
    engine?.setScrollProgress(progress);

    const bar = document.getElementById('scroll-telemetry-fill');
    if (bar) bar.style.height = `${Math.min(100, progress * 100)}%`;

    let currentId = sections[0]?.id || 'home';
    const probeY = window.scrollY + window.innerHeight * 0.36;
    for (const sec of sections) {
      if (sec.offsetTop <= probeY) currentId = sec.id;
    }
    navLinks.forEach((a) => a.classList.toggle('active', a.dataset.target === currentId));
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const revealAllInSection = (id) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    sec.querySelectorAll('.reveal').forEach((el) => el.classList.add('in-view'));
  };

  // Ensure clicking any internal anchor closes reader (if open) and immediately reveals target section
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', () => {
      const id = a.getAttribute('href').slice(1);
      if (!id || id.startsWith('/post/')) return;
      codex?.closePost(false);
      revealAllInSection(id);
    });
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.01 }
  );
  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

  // Safety guarantee: never allow any section to stay hidden
  setTimeout(() => {
    document.querySelectorAll('.reveal:not(.in-view)').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 1.4) {
        el.classList.add('in-view');
      }
    });
  }, 500);
}

function bindActions(sound, hud) {
  document.getElementById('hero-freecam-cta')?.addEventListener('click', () => hud.toggleFreeCam(true));

  document.getElementById('copy-email-btn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      showToast(`已复制邮箱：${PROFILE.email}`);
      sound?.playSelect();
    } catch {
      showToast(`邮箱：${PROFILE.email}`);
    }
  });

  document.getElementById('copy-qq-btn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.qqGroup);
      showToast(`已复制学习交流群：${PROFILE.qqGroup}`);
      sound?.playSelect();
    } catch {
      showToast(`学习交流群：${PROFILE.qqGroup}`);
    }
  });

  document.getElementById('toggle-contact-qr')?.addEventListener('click', () => {
    document.getElementById('contact-reward-qrs')?.classList.toggle('open');
    sound?.playTick();
  });

  // Always give immediate visible feedback on mailto: links (even when OS has no default mail app)
  document.querySelectorAll('[data-mailto]').forEach((link) => {
    link.addEventListener('click', async () => {
      const addr = link.dataset.mailto;
      try { await navigator.clipboard.writeText(addr); } catch {}
      showToast(`已复制 ${addr}，并尝试调用邮件客户端`);
    });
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
  renderProjects('all');

  let palette = null;
  const codex = new CodexReader({
    engine,
    sound,
    notify: showToast,
    onPostsLoaded: (posts) => palette?.setPosts(posts),
  });
  palette = new CommandPalette({ hud, codex, sound });
  codex.init();

  initScrollRevealAndNav(engine, codex);
  bindActions(sound, hud);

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
