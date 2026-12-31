/**
 * Interactive UE5 Blueprint Game Server Topology Simulator
 * Showcases 4 authentic distributed game backend architectures with animated SVG RPC packet flows.
 */

const TOPOLOGIES = [
  {
    id: 'mmo',
    label: 'MMO DISTRIBUTED CLUSTER',
    tag: 'LARGE DAU · EC ARCHITECTURE',
    summary: '典型大型多人在线游戏分布式架构：无状态 Gate 承接百万长连接与加密解包，Center 协调跨服路由，Game 逻辑节点运行 Entity-Component 与 AOI 视野广播，DBProxy 异步合并脏数据批量落盘。',
    metrics: [
      { k: 'TICK RATE', v: '20 Hz' },
      { k: 'P99 RPC', v: '11.4 ms' },
      { k: 'CLUSTER CCU', v: '120,000+' },
      { k: 'PERSISTENCE', v: 'ASYNC WRITE-BACK' },
    ],
    nodes: [
      { id: 'cli', x: 75, y: 120, title: 'CLIENTS', sub: 'TCP / KCP', color: 'amber' },
      { id: 'gate', x: 250, y: 120, title: 'GATEWAY ×N', sub: 'Conn & Crypto', color: 'cyan' },
      { id: 'game', x: 455, y: 65, title: 'GAME / AOI', sub: 'Entity-Component', color: 'cyan' },
      { id: 'center', x: 455, y: 175, title: 'CENTER / MATCH', sub: 'Global Router', color: 'amber' },
      { id: 'db', x: 665, y: 120, title: 'DB PROXY', sub: 'Mongo / Redis', color: 'emerald' },
    ],
    edges: [
      ['cli', 'gate', 'cyan'],
      ['gate', 'game', 'cyan'],
      ['gate', 'center', 'amber'],
      ['game', 'center', 'amber'],
      ['game', 'db', 'emerald'],
      ['center', 'db', 'emerald'],
    ],
  },
  {
    id: 'raft',
    label: 'RAFT HA CONSENSUS',
    tag: 'PYSYNCOBJ · ZERO SPOF',
    summary: '基于 Raft 共识协议（PySyncObj）构建的高可用全局状态集群（公会、排行榜、全局锁与配额中心）：写操作经 Leader 日志复制至多数派 Follower 后提交，节点宕机秒级自动选主切换。',
    metrics: [
      { k: 'QUORUM', v: '3 / 5 NODES' },
      { k: 'COMMIT RTT', v: '4.8 ms' },
      { k: 'FAILOVER', v: '< 800 ms' },
      { k: 'CONSISTENCY', v: 'LINEARIZABLE' },
    ],
    nodes: [
      { id: 'rpc', x: 85, y: 120, title: 'GAME NODES', sub: 'State Mutate', color: 'amber' },
      { id: 'lead', x: 295, y: 120, title: 'RAFT LEADER', sub: 'Term #42 · Log', color: 'cyan' },
      { id: 'f1', x: 520, y: 50, title: 'FOLLOWER A', sub: 'AppendEntries', color: 'emerald' },
      { id: 'f2', x: 520, y: 190, title: 'FOLLOWER B', sub: 'AppendEntries', color: 'emerald' },
      { id: 'snap', x: 685, y: 120, title: 'SNAPSHOT', sub: 'Compacted WAL', color: 'amber' },
    ],
    edges: [
      ['rpc', 'lead', 'amber'],
      ['lead', 'f1', 'cyan'],
      ['lead', 'f2', 'cyan'],
      ['f1', 'snap', 'emerald'],
      ['f2', 'snap', 'emerald'],
    ],
  },
  {
    id: 'fps',
    label: 'REALTIME FPS SYNC',
    tag: 'SIMPLECS · UNITY + C++',
    summary: '对应开源项目 simplecs 的实时射击联机模型：Unity 客户端高频上报输入帧与本地预测，CentOS C++ 权威战斗服以固定物理帧率执行命中回溯判定（Lag Compensation），并下发增量状态快照。',
    metrics: [
      { k: 'SERVER TICK', v: '60 Hz' },
      { k: 'INPUT DELAY', v: '16.6 ms' },
      { k: 'PROTOCOL', v: 'UDP / RELIABLE' },
      { k: 'AUTHORITY', v: 'SERVER-SIDE' },
    ],
    nodes: [
      { id: 'u1', x: 80, y: 65, title: 'UNITY CLIENT A', sub: 'Client Predict', color: 'amber' },
      { id: 'u2', x: 80, y: 175, title: 'UNITY CLIENT B', sub: 'Interpolation', color: 'amber' },
      { id: 'room', x: 345, y: 120, title: 'C++ BATTLE CORE', sub: '60Hz Tick & Hitbox', color: 'cyan' },
      { id: 'hist', x: 560, y: 65, title: 'REWIND BUFFER', sub: 'Lag Comp 200ms', color: 'cyan' },
      { id: 'stat', x: 560, y: 175, title: 'MATCH TELEMETRY', sub: 'Anti-Cheat & Log', color: 'emerald' },
    ],
    edges: [
      ['u1', 'room', 'amber'],
      ['u2', 'room', 'amber'],
      ['room', 'hist', 'cyan'],
      ['room', 'stat', 'emerald'],
      ['room', 'u1', 'cyan'],
      ['room', 'u2', 'cyan'],
    ],
  },
  {
    id: 'voice',
    label: 'GAME VOICE MESH (YY_GO)',
    tag: 'GOLANG · LOW-JITTER AUDIO',
    summary: '对应开源项目 YY_go 的实时游戏语音服务端架构：采用轻量 Goroutine 模型管理语音频道与麦位权限，边缘接入层接收 Opus 音频帧并执行静音检测（VAD）与房间定向扇出转发，极低 GC 停顿。',
    metrics: [
      { k: 'AUDIO CODEC', v: 'OPUS 20ms' },
      { k: 'E2E LATENCY', v: '38 ms' },
      { k: 'GOROUTINES', v: '50K+ ACTIVE' },
      { k: 'JITTER BUF', v: 'ADAPTIVE' },
    ],
    nodes: [
      { id: 'mic', x: 85, y: 120, title: 'SQUAD VOICE IN', sub: 'Opus Frames', color: 'amber' },
      { id: 'ing', x: 270, y: 120, title: 'GO INGRESS', sub: 'VAD & Auth', color: 'cyan' },
      { id: 'hub', x: 465, y: 120, title: 'ROOM ROUTER', sub: 'Channel Fan-Out', color: 'cyan' },
      { id: 'sp1', x: 665, y: 65, title: 'TEAMMATE #1', sub: 'Jitter Buffer', color: 'emerald' },
      { id: 'sp2', x: 665, y: 175, title: 'TEAMMATE #2', sub: 'Jitter Buffer', color: 'emerald' },
    ],
    edges: [
      ['mic', 'ing', 'amber'],
      ['ing', 'hub', 'cyan'],
      ['hub', 'sp1', 'emerald'],
      ['hub', 'sp2', 'emerald'],
    ],
  },
];

export class ServerTopologySim {
  constructor(mountId, sound) {
    this.el = document.getElementById(mountId);
    this.sound = sound;
    this.activeIdx = 0;
    if (this.el) this.render();
  }

  render() {
    const topo = TOPOLOGIES[this.activeIdx];
    const nodeMap = new Map(topo.nodes.map((n) => [n.id, n]));

    const edgesSvg = topo.edges
      .map(([fromId, toId, col], i) => {
        const a = nodeMap.get(fromId);
        const b = nodeMap.get(toId);
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5 + (i % 2 === 0 ? -18 : 18);
        const d = `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
        const stroke = col === 'amber' ? '#f59e0b' : col === 'emerald' ? '#34d399' : '#38bdf8';
        const dur = (1.45 + (i % 3) * 0.45).toFixed(2);
        return `
          <path d="${d}" fill="none" stroke="${stroke}" stroke-opacity="0.28" stroke-width="2" />
          <path d="${d}" fill="none" stroke="${stroke}" stroke-opacity="0.85" stroke-width="2" stroke-dasharray="10 180" class="sim-flow" style="animation-duration:${dur}s" />
          <circle r="3.4" fill="${stroke}">
            <animateMotion dur="${dur}s" repeatCount="indefinite" path="${d}" />
          </circle>`;
      })
      .join('');

    const nodesSvg = topo.nodes
      .map((n) => {
        const stroke = n.color === 'amber' ? '#f59e0b' : n.color === 'emerald' ? '#34d399' : '#38bdf8';
        return `
        <g transform="translate(${n.x}, ${n.y})">
          <rect x="-66" y="-26" width="132" height="52" rx="7" fill="rgba(9,14,24,0.92)" stroke="${stroke}" stroke-opacity="0.65" stroke-width="1.4" />
          <circle cx="-54" cy="-14" r="3" fill="${stroke}" />
          <text x="0" y="-3" text-anchor="middle" fill="#eef4fc" font-family="Consolas, monospace" font-size="11" font-weight="700">${n.title}</text>
          <text x="0" y="14" text-anchor="middle" fill="#94a3b8" font-family="Consolas, monospace" font-size="9.5">${n.sub}</text>
        </g>`;
      })
      .join('');

    this.el.innerHTML = `
      <div class="sim-head">
        <div>
          <span class="sim-kicker">LIVE UE5 BLUEPRINT // SERVER TOPOLOGY SIMULATOR</span>
          <div class="sim-tag">${topo.tag}</div>
        </div>
        <div class="sim-tabs" role="tablist">
          ${TOPOLOGIES.map(
            (t, idx) => `<button type="button" class="sim-tab ${idx === this.activeIdx ? 'active' : ''}" data-sim-idx="${idx}">${t.label}</button>`
          ).join('')}
        </div>
      </div>

      <div class="sim-stage">
        <svg viewBox="0 0 760 240" class="sim-svg" role="img" aria-label="${topo.label} architecture diagram">
          <defs>
            <pattern id="bp-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(56,189,248,0.07)" stroke-width="1" />
            </pattern>
          </defs>
          <rect width="760" height="240" fill="url(#bp-grid)" />
          ${edgesSvg}
          ${nodesSvg}
        </svg>
      </div>

      <div class="sim-foot">
        <p class="sim-summary">${topo.summary}</p>
        <div class="sim-metrics">
          ${topo.metrics.map((m) => `<div class="sim-metric"><span>${m.k}</span><strong>${m.v}</strong></div>`).join('')}
        </div>
      </div>
    `;

    this.el.querySelectorAll('[data-sim-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeIdx = Number(btn.dataset.simIdx);
        this.sound?.playSelect();
        this.render();
      });
    });
  }
}
