/**
 * Royalchen UE5 Full-Lit + Third-Person RPG Exploration Bootstrap
 */
import { UE5Engine } from './ue5-engine.js?v=v40';
import { UE5RpgWorld, MC_NPC_ID } from './ue5-rpg.js?v=v40';
import { UE5FishingSystem } from './ue5-fishing.js?v=v40';
import { RpgHud } from './ue5-rpg-hud.js?v=v40';
import { UE5WorldNet } from './ue5-net.js?v=v40';
import { SoundEngine } from './ue5-audio.js?v=v40';
import { ViewportHUD } from './ue5-hud.js?v=v40';
import { CodexReader } from './ue5-codex.js?v=v39';
import { CommandPalette } from './ue5-cmd.js?v=v40';
import { PROFILE, PROJECTS } from './ue5-profile.js';
import { BlogApi } from './ue5-blog-api.js?v=v39';
import { WorldChatPanel, BuildAvatar, GH_MARK_SVG } from './ue5-chat.js?v=v39';
import { CommentSection } from './ue5-comments.js?v=v39';
import { AdminModerationConsole } from './ue5-admin.js?v=v39';

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

/** Top-nav GitHub login button / avatar chip with a small 退出登录 menu */
function initNavAuth(api, { onLoggedOut } = {}) {
  const wrap = document.getElementById('nav-auth');
  const loginBtn = document.getElementById('nav-login-btn');
  const userBtn = document.getElementById('nav-user-btn');
  const menu = document.getElementById('nav-user-menu');
  const avatarSlot = document.getElementById('nav-user-avatar');
  const loginText = document.getElementById('nav-user-login');
  const adminBadge = document.getElementById('nav-user-admin');
  const profileLink = document.getElementById('nav-user-profile');
  const logoutBtn = document.getElementById('nav-logout-btn');
  if (!wrap || !loginBtn || !userBtn || !menu) return () => {};
  const mark = loginBtn.querySelector('.nav-gh-mark');
  if (mark) mark.innerHTML = GH_MARK_SVG;

  const setMenuOpen = (open) => {
    menu.hidden = !open;
    userBtn.setAttribute('aria-expanded', String(open));
  };

  const render = () => {
    const me = api.me;
    // Only surface login when the blog service is configured and reachable (no dead OAuth links offline)
    wrap.hidden = !api.enabled || (!me && api.available !== true);
    loginBtn.hidden = Boolean(me);
    userBtn.hidden = !me;
    if (!me) {
      setMenuOpen(false);
      return;
    }
    if (avatarSlot) {
      avatarSlot.textContent = '';
      avatarSlot.appendChild(BuildAvatar(me.avatar, me.login, 'nav-avatar-img'));
    }
    if (loginText) loginText.textContent = me.login || me.name || 'GitHub';
    if (adminBadge) adminBadge.hidden = me.role !== 'admin';
    if (profileLink && /^[A-Za-z0-9-]{1,39}$/.test(me.login || '')) {
      profileLink.href = `https://github.com/${encodeURIComponent(me.login)}`;
    }
    userBtn.title = `已登录：${me.login}${me.role === 'admin' ? '（管理员）' : ''}`;
  };

  const adminModBtn = document.getElementById('nav-admin-mod-btn');
  adminModBtn?.addEventListener('click', () => setMenuOpen(false));
  loginBtn.addEventListener('click', () => api.Login());
  userBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setMenuOpen(menu.hidden);
  });
  logoutBtn?.addEventListener('click', async () => {
    setMenuOpen(false);
    const res = await api.Logout();
    if (res.ok) {
      showToast('已退出 GitHub 登录');
      onLoggedOut?.();
    } else {
      showToast('退出登录失败，请稍后重试');
    }
  });
  document.addEventListener('click', (e) => {
    if (!menu.hidden && !e.target.closest('#nav-auth')) setMenuOpen(false);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) setMenuOpen(false);
  });

  api.onMeChange(render);
  render();
  return render;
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

function initScrollRevealAndNav(engine, hud, codex) {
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

  // Top nav & anchor links exit RPG mode cleanly and reveal target section
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', () => {
      const id = a.getAttribute('href').slice(1);
      if (!id || id.startsWith('/post/')) return;
      hud?.toggleRpgMode(false);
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

  setTimeout(() => {
    document.querySelectorAll('.reveal:not(.in-view)').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 1.4) {
        el.classList.add('in-view');
      }
    });
  }, 500);
}

function bindActions(sound, hud) {
  document.getElementById('hero-rpg-cta')?.addEventListener('click', () => hud.toggleRpgMode(true));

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

  const contactQrBtn = document.getElementById('toggle-contact-qr');
  contactQrBtn?.addEventListener('click', () => {
    const isOpen = document.getElementById('contact-reward-qrs')?.classList.toggle('open');
    contactQrBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
    sound?.playTick();
  });

  document.querySelectorAll('[data-mailto]').forEach((link) => {
    link.addEventListener('click', async () => {
      const addr = link.dataset.mailto;
      try { await navigator.clipboard.writeText(addr); } catch {}
      showToast(`已复制 ${addr}，并尝试调用邮件客户端`);
    });
  });

  document.querySelectorAll('[data-proj-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-proj-filter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderProjects(btn.dataset.projFilter);
      sound?.playTick();
    });
  });

  const navToggle = document.getElementById('mobile-nav-toggle');
  const navLinksWrap = document.getElementById('top-nav-links');
  const closeMobileNav = () => {
    if (!navLinksWrap?.classList.contains('mobile-open')) return;
    navLinksWrap.classList.remove('mobile-open');
    navToggle?.setAttribute('aria-expanded', 'false');
  };
  navToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = navLinksWrap?.classList.toggle('mobile-open');
    navToggle.setAttribute('aria-expanded', String(Boolean(isOpen)));
    sound?.playTick();
  });
  navLinksWrap?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', closeMobileNav);
  });
  document.addEventListener('click', (e) => {
    if (navLinksWrap?.classList.contains('mobile-open') && !e.target.closest('#top-nav-links') && !e.target.closest('#mobile-nav-toggle')) {
      closeMobileNav();
    }
  });
}

function bootstrap() {
  const sound = new SoundEngine();
  // Constructed first: also consumes any "#login_error=" OAuth hash before the Codex hash router runs
  const api = new BlogApi({ notify: showToast });

  let engine = null;
  let rpg = null;
  let rpgHud = null;
  let hud = null;
  let codex = null;
  let palette = null;
  let net = null;

  const chat = new WorldChatPanel({
    api,
    sound,
    notify: showToast,
    onEnterRpg: () => hud?.toggleRpgMode(true),
  });

  const MC_LIKE_STORAGE_KEY = 'royalchen_mc_npc_likes_v1';
  let mcLikeCdUntil = 0;
  let mcLikeBusy = false;

  const readLocalMcLikes = () => {
    try {
      return Math.max(0, Math.floor(Number(localStorage.getItem(MC_LIKE_STORAGE_KEY)) || 0));
    } catch {
      return 0;
    }
  };
  const saveLocalMcLikes = (n) => {
    try { localStorage.setItem(MC_LIKE_STORAGE_KEY, String(Math.max(0, Math.floor(Number(n) || 0)))); } catch {}
  };

  async function handleLikeMcNpc() {
    if (!rpg?.mcNpc) return;
    const now = performance.now();
    if (mcLikeBusy || now < mcLikeCdUntil) {
      sound?.playTick?.();
      showToast('点赞冷却中，单用户每秒限点 1 次');
      return;
    }
    mcLikeCdUntil = now + 1000;
    mcLikeBusy = true;
    const prevLikes = rpg.mcNpc.likes || 0;
    const nextLikes = prevLikes + 1;
    rpg.triggerMcNpcLikeCelebrate(nextLikes);
    rpgHud?.flashMcNpcLike?.();
    saveLocalMcLikes(nextLikes);

    try {
      if (api.enabled && api.available !== false) {
        const res = await api.LikeNpc(MC_NPC_ID);
        if (res.ok && res.data && Number.isFinite(Number(res.data.likes))) {
          const total = Math.max(0, Math.floor(Number(res.data.likes)));
          rpg.setMcNpcLikes(total);
          saveLocalMcLikes(total);
          showToast(`点赞成功！爱飞的小方块已收获 ${total} 个赞 👍`);
          return;
        }
        if (!res.ok && res.code === 'rate_limited') {
          rpg.setMcNpcLikes(prevLikes);
          saveLocalMcLikes(prevLikes);
          const waitMs = Math.max(1000, Math.ceil((res.retryAfter || 1) * 1000));
          mcLikeCdUntil = performance.now() + waitMs;
          showToast('点赞太快啦，单用户每秒限点 1 次');
          return;
        }
      }
      showToast(`点赞成功！爱飞的小方块已收获 ${nextLikes} 个赞 👍`);
    } finally {
      mcLikeBusy = false;
    }
  }

  const canvas = document.getElementById('ue5-viewport');
  try {
    engine = new UE5Engine(canvas, (tel) => hud?.updateTelemetry(tel));
    rpg = new UE5RpgWorld({
      sound,
      pylons: engine.pylons,
      onOpenPost: (slug) => codex?.openPost(slug),
      onNotify: showToast,
    });
    rpg.setMcNpcLikes(readLocalMcLikes());
    rpg.onLikeMcNpc = handleLikeMcNpc;
    rpg.fishing = new UE5FishingSystem({ rpg, sound, notify: showToast });
    chat.rpg = rpg;
    rpgHud = new RpgHud({
      rpg,
      sound,
      onExit: () => hud?.toggleRpgMode(false),
      onOpenPost: (slug) => codex?.openPost(slug),
      onCycleTod: () => hud?.cycleTimeOfDay(),
      onLikeMcNpc: handleLikeMcNpc,
    });
    rpgHud.setApi(api);
    engine.attachRpg(rpg, rpgHud);
    // Host NPC greetings (arrival / new visitor / [E] dialogue) -> local pinned gold system message in World Chat
    rpg.onHostGreet = (payload) => chat.showHostGreeting(payload);

    const elOnline = document.getElementById('tel-online');
    net = new UE5WorldNet({
      onOnlineChange: ({ online }) => {
        if (elOnline) elOnline.textContent = String(online);
      },
      onPeerJoin: (peer) => {
        const msg = `嗨，欢迎新朋友 ${peer.name} 来到 royalchen 的个人博客！这里是一个 3D 开放世界 Blog，可以阅读文章或飞跃珠峰，欢迎游玩~`;
        rpg?.triggerHostGreeting(msg, { duration: 7.5 });
      },
      onWelcome: ({ me, history, spawn }) => {
        // The WS handshake proves the blog service is up: recover REST if it was in offline back-off
        if (api.MarkReachable()) refreshBlogData();
        if (me !== undefined) api.SetMe(me);
        chat.setHistory(history);
        if (spawn && rpg?.setInitialSpawn(spawn.x, spawn.z)) net?.setIdleSpot(rpg.initialSpawn);
      },
      onConnectionChange: (connected) => chat.setConnected(connected),
      onChatMessage: (msg) => chat.addMessage(msg),
      onChatDelete: (id) => chat.removeMessage(id),
      onChatError: (err) => chat.showError(err),
      onNpcLikes: ({ npc, likes }) => {
        if (npc === MC_NPC_ID) {
          rpg?.setMcNpcLikes(likes);
          saveLocalMcLikes(likes);
        }
      },
      onFxChange: (fxState) => {
        hud?.applySyncedFx(fxState, { announce: true });
      },
    });
    net.setIdleSpot(rpg.initialSpawn);
    chat.setNet(net);
    engine.attachNet(net);
    engine.start();

    // Blogger NPC greets the arriving visitor right after entering the site
    setTimeout(() => {
      rpg?.triggerHostGreeting(
        '嗨，欢迎来到 royalchen 的个人博客！我是博主本人，这里是一个 3D 开放世界 Blog，收录了 537 篇技术文章与随笔，欢迎游玩~',
        { duration: 8.5 }
      );
    }, 1100);
  } catch (err) {
    console.warn('[UE5Engine] WebGL2 fallback mode active:', err);
    document.body.classList.add('webgl-fallback');
    setTimeout(() => {
      chat.showHostGreeting({
        text: '嗨，欢迎来到 royalchen 的个人博客！我是博主本人，这里是一个 3D 开放世界 Blog，收录了 537 篇技术文章与随笔，欢迎游玩~',
        duration: 8.5,
      });
    }, 1100);
  }

  hud = new ViewportHUD({
    engine,
    rpg,
    rpgHud,
    sound,
    api,
    notify: showToast,
    onRpgToggle: (active) => chat.setRpgActive(active),
  });
  renderProjects('all');

  // Blog service boot: identity -> (only when reachable) stats + guestbook + REST chat history fallback
  const renderNavAuth = initNavAuth(api, { onLoggedOut: () => net?.Reconnect() });
  const guestbookCard = document.getElementById('guestbook-card');
  const guestbook = new CommentSection({
    api,
    el: document.getElementById('guestbook-comments'),
    notify: showToast,
    labels: {
      title: '留言列表',
      subtitle: '支持游客直接留言 · 也可使用 GitHub 登录显示头像',
      loginLabel: 'GitHub 登录',
      placeholder: '在这里给博主留言…（2～1000 字，Ctrl + Enter 发送）',
      submitLabel: '发表留言',
      moreLabel: '加载更多留言',
      emptyText: '还没有留言，来写下第一条吧～',
      loadingText: '正在加载留言…',
      offlineText: '留言板服务暂时无法连接',
      okText: '留言发表成功',
      pendingText: '留言已提交，待博主审核后显示',
    },
  });
  let guestbookLoaded = false;
  let restChatTimer = null;
  const adminConsole = new AdminModerationConsole({
    api,
    net,
    rpg,
    notify: showToast,
    onGuestbookChanged: () => {
      if (guestbookLoaded) guestbook.load('guestbook');
    },
  });
  function refreshBlogData() {
    api.GetMe().then(() => {
      renderNavAuth();
      chat.setConnected(Boolean(net?.isConnected()));
      if (api.available !== true) return;
      api.FetchStats();
      api.GetFxState().then((fx) => {
        if (fx) hud?.applySyncedFx(fx);
      });
      api.GetNpcLikes(MC_NPC_ID).then((res) => {
        if (res && res.npc === MC_NPC_ID) {
          rpg?.setMcNpcLikes(res.likes);
          saveLocalMcLikes(res.likes);
        }
      });
      if (api.isAdmin()) adminConsole.refreshPendingBadge();
      if (!guestbookLoaded && guestbookCard) {
        guestbookLoaded = true;
        guestbookCard.hidden = false;
        guestbook.load('guestbook');
      }
      clearTimeout(restChatTimer);
      restChatTimer = setTimeout(() => {
        if (!net?.isConnected()) chat.loadRecentViaRest();
      }, 1500);
    });
  }
  refreshBlogData();
  setInterval(() => {
    if (document.visibilityState === 'visible' && api.available === true) api.FetchStats();
  }, 90000);

  codex = new CodexReader({
    engine,
    sound,
    api,
    notify: showToast,
    onPostsLoaded: (posts) => {
      palette?.setPosts(posts);
      rpg?.setPosts(posts);
    },
    onPostOpened: (slug) => {
      rpg?.markExplored(slug);
      if (rpg && rpgHud) rpgHud._syncExploreProgress(rpg);
    },
  });

  // Pause RPG character movement whenever Codex Reader opens, and resume smoothly when closed
  const origOpen = codex.openPost.bind(codex);
  codex.openPost = async (slug, pushHash = true) => {
    rpg?.setPaused(true);
    rpgHud?.resetTouch();
    return origOpen(slug, pushHash);
  };
  const origClose = codex.closePost.bind(codex);
  codex.closePost = (updateHash = true) => {
    origClose(updateHash);
    if (!document.getElementById('cmd-palette')?.classList.contains('open')) {
      rpg?.setPaused(false);
    }
  };

  palette = new CommandPalette({ hud, rpg, codex, sound });
  adminConsole.setCodex(codex);
  codex.init();

  initScrollRevealAndNav(engine, hud, codex);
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
