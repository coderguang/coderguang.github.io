/**
 * Real-Time Multiplayer Open-World Presence & State-Snapshot Interpolation Client
 * - Production: connects automatically to wss://game.royalchen.com/blog (override via ?ws=...)
 * - Localhost: connects to ws://127.0.0.1:8786/blog with zero-config BroadcastChannel same-device fallback
 * - Silent graceful degradation: if sync server is offline, runs cleanly in solo mode with 0 console errors
 * - 100ms snapshot interpolation + velocity lead for buttery-smooth remote running, jumping & 3D gliding
 */

import { SPAWN_POS, sampleWalkableHeight } from './ue5-geometry.js';

export const PEER_PALETTE = [
  '#38bdf8', // Sky Anemo
  '#f59e0b', // Liyue Gold
  '#34d399', // Emerald Wind
  '#f472b6', // Sakura Rose
  '#a78bfa', // Electro Violet
  '#fb923c', // Autumn Maple
  '#2dd4bf', // Jade Teal
  '#f87171', // Crimson Dawn
];

function shortestAngleDiff(from, to) {
  let d = (to - from + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

function makeLocalId() {
  const arr = new Uint8Array(2);
  try { crypto.getRandomValues(arr); } catch { arr[0] = (Math.random() * 255) | 0; arr[1] = (Math.random() * 255) | 0; }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export class UE5WorldNet {
  constructor({ onOnlineChange, onPeerJoin } = {}) {
    this.onOnlineChange = onOnlineChange;
    this.onPeerJoin = onPeerJoin;
    this.selfId = makeLocalId();
    this.selfName = `旅人#${this.selfId}`;
    this.selfColor = parseInt(this.selfId, 16) % PEER_PALETTE.length;
    this._greetedPeerIds = new Set();
    this._welcomeReceived = false;

    // Distinct gentle idle position near South Bridge Overlook for visitors browsing the webpage
    const idleAng = (this.selfColor / PEER_PALETTE.length) * Math.PI * 2 + 0.35;
    const idleRad = 2.6 + (this.selfColor % 3) * 0.9;
    this.idleSpot = {
      x: SPAWN_POS.x + Math.cos(idleAng) * idleRad,
      z: SPAWN_POS.z + 2.2 + Math.sin(idleAng) * (idleRad * 0.75),
      yaw: Math.PI + (Math.random() - 0.5) * 0.6,
    };
    this.idleSpot.y = sampleWalkableHeight(this.idleSpot.x, this.idleSpot.z);

    this.ws = null;
    this.wsConnected = false;
    this.reconnectDelay = 4000;
    this._reconnectTimer = null;
    this._destroyed = false;

    this.peers = new Map();
    this.onlineCount = 1;
    this._lastReportedOnline = 1;
    this._sendAcc = 0;
    this._hbAcc = 0;
    this._lastSentKey = '';
    this._bc = null;

    this.wsUrl = this._resolveWsUrl();
    this._initBroadcastChannel();
    if (this.wsUrl) {
      this._connectWs();
    }
  }

  _resolveWsUrl() {
    try {
      const qs = new URLSearchParams(window.location.search);
      const override = qs.get('ws');
      if (override === 'off' || override === '0') return null;
      if (override && /^wss?:\/\//i.test(override)) return override;
      const host = window.location.hostname;
      if (host === '127.0.0.1' || host === 'localhost') {
        return 'ws://127.0.0.1:8786/blog';
      }
      if (host.endsWith('royalchen.com')) {
        return 'wss://game.royalchen.com/blog';
      }
      return null;
    } catch {
      return null;
    }
  }

  _initBroadcastChannel() {
    // Local multi-tab sync fallback when testing locally without WS server
    if (typeof BroadcastChannel === 'undefined') return;
    const host = window.location.hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') return;
    try {
      this._bc = new BroadcastChannel('royalchen_world_sync_v1');
      this._bc.onmessage = (e) => {
        if (this.wsConnected) return; // Prefer authoritative WS server whenever connected
        const msg = e.data;
        if (!msg || msg.id === this.selfId) return;
        const now = performance.now();
        if (msg.t === 'l') {
          this.peers.delete(msg.id);
          this._greetedPeerIds.delete(String(msg.id));
          this._recomputeOnline();
        } else if (msg.t === 's') {
          const isNew = !this.peers.has(String(msg.id));
          const peer = this._upsertPeer(msg, now);
          this._recomputeOnline();
          if (isNew && peer) this._emitPeerJoin(peer);
        }
      };
      window.addEventListener('beforeunload', () => {
        try { this._bc?.postMessage({ t: 'l', id: this.selfId }); } catch {}
      });
    } catch {
      this._bc = null;
    }
  }

  _connectWs() {
    if (this._destroyed || !this.wsUrl) return;
    try {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.wsConnected = true;
        this.reconnectDelay = 4000;
        this._sendAcc = 1.0; // Push immediate state snapshot
        this._notifyOnline();
      };

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        const now = performance.now();
        if (msg.t === 'w') {
          if (msg.id) this.selfId = msg.id;
          if (msg.nm) this.selfName = msg.nm;
          if (typeof msg.c === 'number') this.selfColor = msg.c % PEER_PALETTE.length;
          this.peers.clear();
          this._greetedPeerIds.clear();
          if (Array.isArray(msg.p)) {
            for (const p of msg.p) {
              if (p.id && p.id !== this.selfId) {
                this._upsertPeer(p, now);
                this._greetedPeerIds.add(String(p.id));
              }
            }
          }
          this._welcomeReceived = true;
          this.onlineCount = Math.max(1, Number(msg.n) || this.peers.size + 1);
          this._notifyOnline();
        } else if (msg.t === 'j') {
          if (msg.id && msg.id !== this.selfId) {
            const peer = this._upsertPeer({
              id: msg.id,
              nm: msg.nm,
              c: msg.c,
              x: SPAWN_POS.x,
              y: sampleWalkableHeight(SPAWN_POS.x, SPAWN_POS.z),
              z: SPAWN_POS.z,
              yaw: Math.PI,
              f: 1,
            }, now);
            this.onlineCount = Math.max(1, Number(msg.n) || this.peers.size + 1);
            this._notifyOnline();
            if (peer) this._emitPeerJoin(peer);
          }
        } else if (msg.t === 'u') {
          const seen = new Set();
          if (Array.isArray(msg.p)) {
            for (const p of msg.p) {
              if (!p.id || p.id === this.selfId) continue;
              seen.add(p.id);
              const isNew = !this.peers.has(String(p.id));
              const peer = this._upsertPeer(p, now);
              if (this._welcomeReceived && isNew && peer) {
                this._emitPeerJoin(peer);
              }
            }
          }
          for (const id of [...this.peers.keys()]) {
            if (!seen.has(id)) {
              this.peers.delete(id);
              this._greetedPeerIds.delete(id);
            }
          }
          this.onlineCount = Math.max(1, Number(msg.n) || this.peers.size + 1);
          this._notifyOnline();
        } else if (msg.t === 'l') {
          if (msg.id) {
            this.peers.delete(msg.id);
            this._greetedPeerIds.delete(String(msg.id));
          }
          this.onlineCount = Math.max(1, Number(msg.n) || this.peers.size + 1);
          this._notifyOnline();
        }
      };

      ws.onerror = () => {
        // Silent graceful degradation: never throw or spam console errors when sync server is absent
      };

      ws.onclose = () => {
        const wasOpen = this.wsConnected;
        this.wsConnected = false;
        this.ws = null;
        if (wasOpen) {
          this.peers.clear();
          this._recomputeOnline();
        }
        if (!this._destroyed) {
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = setTimeout(() => this._connectWs(), this.reconnectDelay);
          this.reconnectDelay = Math.min(45000, Math.round(this.reconnectDelay * 1.7));
        }
      };
    } catch {
      this.wsConnected = false;
    }
  }

  _upsertPeer(raw, nowMs) {
    const id = String(raw.id);
    const flags = Number(raw.f) || 1;
    const grounded = Boolean(flags & 1);
    const gliding = Boolean(flags & 2);
    const sprinting = Boolean(flags & 4);
    const rpgActive = Boolean(flags & 8);
    const boosting = Boolean(flags & 16);
    const tx = Number(raw.x) || 0;
    const ty = Number(raw.y) || 0;
    const tz = Number(raw.z) || 0;
    const tyaw = Number(raw.yaw) || 0;
    const vx = Number(raw.vx) || 0;
    const vy = Number(raw.vy) || 0;
    const vz = Number(raw.vz) || 0;
    const speed = Number(raw.sp) || Math.hypot(vx, vz);

    let peer = this.peers.get(id);
    if (!peer) {
      const colIdx = (Number(raw.c) || 0) % PEER_PALETTE.length;
      peer = {
        id,
        name: raw.nm || `旅人#${id}`,
        colorIdx: colIdx,
        colorHex: PEER_PALETTE[colIdx],
        x: tx, y: ty, z: tz,
        yaw: tyaw,
        vx, vy, vz,
        speed,
        grounded,
        gliding,
        sprinting,
        rpgActive,
        boosting,
        gliderOpen: gliding ? 1.0 : 0.0,
        gaitPhase: Math.random() * Math.PI * 2,
        landSquash: 0,
        bankRoll: 0,
        sprintTilt: 0,
        target: { x: tx, y: ty, z: tz, yaw: tyaw, vx, vy, vz, speed },
        lastUpdateMs: nowMs,
      };
      this.peers.set(id, peer);
    } else {
      const jumpDist = Math.hypot(tx - peer.x, ty - peer.y, tz - peer.z);
      if (jumpDist > 26.0) {
        // Peer teleported across the 2600m world -> snap cleanly!
        peer.x = tx; peer.y = ty; peer.z = tz;
        peer.yaw = tyaw;
      }
      peer.target.x = tx;
      peer.target.y = ty;
      peer.target.z = tz;
      peer.target.yaw = tyaw;
      peer.target.vx = vx;
      peer.target.vy = vy;
      peer.target.vz = vz;
      peer.target.speed = speed;
      peer.grounded = grounded;
      peer.gliding = gliding;
      peer.sprinting = sprinting;
      peer.rpgActive = rpgActive;
      peer.boosting = boosting;
      peer.lastUpdateMs = nowMs;
    }
    return peer;
  }

  _emitPeerJoin(peer) {
    if (!peer || !peer.id || this._greetedPeerIds.has(peer.id)) return;
    this._greetedPeerIds.add(peer.id);
    this.onPeerJoin?.({
      id: peer.id,
      name: peer.name,
      colorHex: peer.colorHex,
      online: this.getOnlineCount(),
    });
  }

  _recomputeOnline() {
    this.onlineCount = Math.max(1, this.peers.size + 1);
    this._notifyOnline();
  }

  _notifyOnline() {
    if (this.onlineCount !== this._lastReportedOnline || true) {
      this._lastReportedOnline = this.onlineCount;
      this.onOnlineChange?.({
        online: this.onlineCount,
        connected: this.wsConnected || this.peers.size > 0,
        selfName: this.selfName,
      });
    }
  }

  _buildLocalPacket(rpg) {
    const active = Boolean(rpg?.active);
    const p = rpg?.player;
    const x = active && p ? p.x : this.idleSpot.x;
    const y = active && p ? p.y : this.idleSpot.y;
    const z = active && p ? p.z : this.idleSpot.z;
    const yaw = active && p ? p.yaw : this.idleSpot.yaw;
    const vx = active && p ? p.vx : 0;
    const vy = active && p ? p.vy : 0;
    const vz = active && p ? p.vz : 0;
    const sp = active && p ? p.speed : 0;
    const sprinting = active && p && p.grounded && p.speed > 9.5;
    let flags = 0;
    if (!active || !p || p.grounded) flags |= 1;
    if (active && p && p.gliding) flags |= 2;
    if (sprinting) flags |= 4;
    if (active) flags |= 8;
    if (active && p && p.boostTimer > 0) flags |= 16;

    return {
      t: 's',
      id: this.selfId,
      nm: this.selfName,
      c: this.selfColor,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: Math.round(yaw * 100) / 100,
      vx: Math.round(vx * 100) / 100,
      vy: Math.round(vy * 100) / 100,
      vz: Math.round(vz * 100) / 100,
      sp: Math.round(sp * 100) / 100,
      f: flags,
    };
  }

  update(dt, elapsed, rpg) {
    const nowMs = performance.now();

    // 1. Broadcast local visitor state at 10 Hz when moving/gliding, or 1 Hz heartbeat when idle
    this._sendAcc += dt;
    this._hbAcc += dt;
    if (this._sendAcc >= 0.10) {
      this._sendAcc = 0;
      const pkt = this._buildLocalPacket(rpg);
      const key = `${pkt.x},${pkt.y},${pkt.z},${pkt.yaw},${pkt.f}`;
      const changed = key !== this._lastSentKey;
      if (changed || this._hbAcc >= 1.5) {
        this._lastSentKey = key;
        this._hbAcc = 0;
        if (this.wsConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
          try {
            this.ws.send(JSON.stringify({
              t: 's', x: pkt.x, y: pkt.y, z: pkt.z, yaw: pkt.yaw,
              vx: pkt.vx, vy: pkt.vy, vz: pkt.vz, sp: pkt.sp, f: pkt.f,
            }));
          } catch {}
        } else if (this._bc) {
          try { this._bc.postMessage(pkt); } catch {}
        }
      }
    }

    // 2. Evict stale local BroadcastChannel peers after 6s silence
    if (!this.wsConnected && this.peers.size > 0) {
      let removed = false;
      for (const [id, peer] of this.peers) {
        if (nowMs - peer.lastUpdateMs > 6000) {
          this.peers.delete(id);
          removed = true;
        }
      }
      if (removed) this._recomputeOnline();
    }

    // 3. Smooth 100ms Snapshot Interpolation + Articulated Pose Drive for every remote visitor
    const posAlpha = Math.min(1, dt * 11.5);
    const yawAlpha = Math.min(1, dt * 12.0);
    for (const peer of this.peers.values()) {
      const t = peer.target;
      const lead = Math.min(0.12, (nowMs - peer.lastUpdateMs) * 0.001);
      const goalX = t.x + t.vx * lead;
      const goalY = t.y + t.vy * lead;
      const goalZ = t.z + t.vz * lead;

      peer.x += (goalX - peer.x) * posAlpha;
      peer.y += (goalY - peer.y) * posAlpha;
      peer.z += (goalZ - peer.z) * posAlpha;

      const dYaw = shortestAngleDiff(peer.yaw, t.yaw);
      peer.yaw += dYaw * yawAlpha;
      peer.speed += (t.speed - peer.speed) * posAlpha;

      if (peer.grounded && peer.speed > 0.65) {
        peer.gaitPhase += dt * (peer.speed * 1.48);
      } else {
        peer.gaitPhase += dt * 1.2;
      }
      const tgtTilt = peer.grounded ? Math.min(1, peer.speed / 13.5) * (peer.sprinting ? 0.22 : 0.10) : 0.05;
      peer.sprintTilt += (tgtTilt - peer.sprintTilt) * Math.min(1, dt * 8.0);
      peer.bankRoll += (Math.max(-0.24, Math.min(0.24, -dYaw * 0.35)) - peer.bankRoll) * Math.min(1, dt * 9.0);
      peer.gliderOpen += ((peer.gliding ? 1.0 : 0.0) - peer.gliderOpen) * Math.min(1, dt * 11.0);
    }
  }

  getOnlineCount() {
    return Math.max(1, this.onlineCount);
  }

  getRemotePeers(camPos = [0, 0, 0], maxRender = 48) {
    if (this.peers.size === 0) return [];
    const arr = [...this.peers.values()];
    if (arr.length <= maxRender) return arr;
    const cx = camPos[0] || 0, cy = camPos[1] || 0, cz = camPos[2] || 0;
    arr.sort((a, b) => {
      const da = (a.x - cx) ** 2 + (a.y - cy) ** 2 + (a.z - cz) ** 2;
      const db = (b.x - cx) ** 2 + (b.y - cy) ** 2 + (b.z - cz) ** 2;
      return da - db;
    });
    return arr.slice(0, maxRender);
  }

  getAllPeersForMap() {
    return [...this.peers.values()];
  }
}
