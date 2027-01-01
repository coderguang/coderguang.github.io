#!/usr/bin/env python3
"""
Zero-dependency RFC 6455 AsyncIO WebSocket Open-World Presence & Sync Server (Hardened)
- Routes: /blog, /blog/, /ws (WebSocket) and /blog/health, /health (HTTP JSON)
- Production Hardening:
  * Slow-consumer write-buffer backpressure (drop non-critical snapshots > 64KB, evict stalled peers > 256KB)
  * Dirty-flag + idle throttle (skip broadcasts when <= 1 peer; throttle to 1 Hz when all peers idle)
  * Bounded per-snapshot peer broadcast cap (default 64 active peers while reporting exact total online count)
  * 8KB per-connection StreamReader cap + strict handshake/flag validation + self-healing broadcast loop
"""

import argparse
import asyncio
import base64
import hashlib
import json
import math
import secrets
import struct
import sys
import time

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_PAYLOAD = 512
IDLE_TIMEOUT = 28.0
IDLE_BROADCAST_INTERVAL = 1.0
STREAM_READER_LIMIT = 8192
WRITE_DROP_THRESHOLD = 65536     # 64 KB: drop stale full-state snapshot frame
WRITE_KILL_THRESHOLD = 262144    # 256 KB: disconnect stalled slow consumer


def clamp_val(v, lo, hi):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(f):
        return 0.0
    return round(max(lo, min(hi, f)), 2)


def clamp_flags(v) -> int:
    try:
        if isinstance(v, bool):
            return int(v)
        return int(v) & 0x3F
    except (TypeError, ValueError):
        return 1


def encode_ws_frame(opcode: int, payload: bytes) -> bytes:
    n = len(payload)
    first = 0x80 | (opcode & 0x0F)
    if n < 126:
        hdr = struct.pack("!BB", first, n)
    elif n < 65536:
        hdr = struct.pack("!BBH", first, 126, n)
    else:
        hdr = struct.pack("!BBQ", first, 127, n)
    return hdr + payload


async def read_ws_frame(reader: asyncio.StreamReader):
    hdr = await asyncio.wait_for(reader.readexactly(2), timeout=IDLE_TIMEOUT)
    opcode = hdr[0] & 0x0F
    masked = (hdr[1] & 0x80) != 0
    length = hdr[1] & 0x7F
    if length == 126:
        ext = await asyncio.wait_for(reader.readexactly(2), timeout=IDLE_TIMEOUT)
        length = struct.unpack("!H", ext)[0]
    elif length == 127:
        ext = await asyncio.wait_for(reader.readexactly(8), timeout=IDLE_TIMEOUT)
        length = struct.unpack("!Q", ext)[0]
    if length > MAX_PAYLOAD:
        raise ValueError("payload too large")
    mask = await asyncio.wait_for(reader.readexactly(4), timeout=IDLE_TIMEOUT) if masked else b""
    raw = await asyncio.wait_for(reader.readexactly(length), timeout=IDLE_TIMEOUT) if length else b""
    if masked and raw:
        data = bytes(b ^ mask[i & 3] for i, b in enumerate(raw))
    else:
        data = raw
    return opcode, data


class WorldSyncServer:
    def __init__(
        self,
        origins: list[str],
        *,
        max_peers: int = 500,
        tick_interval: float = 0.10,
        max_broadcast_peers: int = 64,
    ):
        self.origins = origins
        self.max_peers = max(10, int(max_peers))
        self.tick_interval = max(0.05, float(tick_interval))
        self.max_broadcast_peers = max(8, int(max_broadcast_peers))
        self.clients: dict[str, dict] = {}
        self.start_mono = time.monotonic()
        self.next_color = 0
        self.dirty = False
        self.last_broadcast_mono = 0.0
        self.dropped_frames = 0
        self.slow_kicks = 0

    def allow_origin(self, origin: str) -> bool:
        if not origin or not self.origins:
            return True
        low = origin.lower()
        for pat in self.origins:
            p = pat.lower()
            if p == "*" or low == p:
                return True
            if p.endswith("*") and low.startswith(p[:-1]):
                return True
        return False

    def _snapshot(self) -> list[dict]:
        vals = list(self.clients.values())
        if len(vals) > self.max_broadcast_peers:
            # Prioritize actively moving / RPG-exploring visitors first, then most recently active
            vals.sort(
                key=lambda c: (
                    1 if (c["state"]["f"] & 8) else 0,
                    c["state"]["sp"],
                    c["last_seen"],
                ),
                reverse=True,
            )
            vals = vals[: self.max_broadcast_peers]
        return [c["state"] for c in vals]

    def _safe_write(self, client: dict, frame: bytes, *, critical: bool = False) -> bool:
        writer: asyncio.StreamWriter = client["writer"]
        if writer.is_closing():
            return False
        transport = writer.transport
        if transport is None or transport.is_closing():
            return False
        buf_size = transport.get_write_buffer_size()
        if buf_size >= WRITE_KILL_THRESHOLD:
            self.slow_kicks += 1
            try:
                writer.close()
            except Exception:
                pass
            return False
        if not critical and buf_size >= WRITE_DROP_THRESHOLD:
            self.dropped_frames += 1
            return False
        try:
            writer.write(frame)
            return True
        except Exception:
            return False

    def _send_text(self, client: dict, obj: dict, *, critical: bool = True) -> bool:
        frame = encode_ws_frame(0x1, json.dumps(obj, separators=(",", ":")).encode("utf-8"))
        return self._safe_write(client, frame, critical=critical)

    def _broadcast_leave(self, left_id: str):
        rem = len(self.clients)
        if rem == 0:
            return
        leave = encode_ws_frame(
            0x1,
            json.dumps({"t": "l", "id": left_id, "n": rem}, separators=(",", ":")).encode("utf-8"),
        )
        for peer in list(self.clients.values()):
            self._safe_write(peer, leave, critical=True)

    async def broadcast_loop(self):
        while True:
            try:
                await asyncio.sleep(self.tick_interval)
                now = time.monotonic()

                # Evict idle/stalled clients cleanly and notify remaining peers
                stale_ids = [
                    cid
                    for cid, c in self.clients.items()
                    if (now - c["last_seen"] > IDLE_TIMEOUT) or c["writer"].is_closing()
                ]
                for cid in stale_ids:
                    c = self.clients.pop(cid, None)
                    if c:
                        try:
                            c["writer"].close()
                        except Exception:
                            pass
                        self.dirty = True
                        self._broadcast_leave(cid)

                total = len(self.clients)
                # Skip periodic snapshots when 0 or 1 client is connected (no remote peers to sync)
                if total <= 1:
                    self.dirty = False
                    continue

                # Dirty-driven high-rate sync when moving; throttle to 1 Hz when all visitors are idle
                if not self.dirty and (now - self.last_broadcast_mono) < IDLE_BROADCAST_INTERVAL:
                    continue

                peers = self._snapshot()
                payload = encode_ws_frame(
                    0x1,
                    json.dumps({"t": "u", "n": total, "p": peers}, separators=(",", ":")).encode("utf-8"),
                )
                for c in list(self.clients.values()):
                    self._safe_write(c, payload, critical=False)
                self.dirty = False
                self.last_broadcast_mono = now
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(f"[world-sync-py] broadcast_loop error: {exc}", file=sys.stderr, flush=True)

    async def handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        cid = None
        try:
            req_raw = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=5.0)
            lines = req_raw.decode("iso-8859-1", errors="ignore").split("\r\n")
            if not lines:
                return
            parts = lines[0].split(" ")
            path = parts[1].split("?")[0] if len(parts) >= 2 else "/"
            headers = {}
            for ln in lines[1:]:
                if ":" in ln:
                    k, v = ln.split(":", 1)
                    headers[k.strip().lower()] = v.strip()

            if path in ("/health", "/blog/health"):
                body = json.dumps({
                    "ok": True,
                    "online": len(self.clients),
                    "uptimeSec": int(time.monotonic() - self.start_mono),
                    "droppedFrames": self.dropped_frames,
                    "slowKicks": self.slow_kicks,
                }).encode("utf-8")
                resp = (
                    b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n"
                    b"Access-Control-Allow-Origin: *\r\n"
                    + f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode("ascii")
                    + body
                )
                writer.write(resp)
                await writer.drain()
                return

            if path not in ("/blog", "/blog/", "/ws") or headers.get("upgrade", "").lower() != "websocket":
                writer.write(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                await writer.drain()
                return

            if not self.allow_origin(headers.get("origin", "")):
                writer.write(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                await writer.drain()
                return

            if len(self.clients) >= self.max_peers:
                writer.write(b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                await writer.drain()
                return

            ws_key = headers.get("sec-websocket-key", "").strip()
            if not ws_key or len(ws_key) > 64:
                writer.write(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                await writer.drain()
                return

            accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("ascii")).digest()).decode("ascii")
            handshake = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            ).encode("ascii")
            writer.write(handshake)
            await writer.drain()

            cid = secrets.token_hex(2).upper()
            while cid in self.clients:
                cid = secrets.token_hex(2).upper()
            col = self.next_color % 8
            self.next_color += 1
            ang = col * 0.785
            now = time.monotonic()
            state = {
                "id": cid,
                "nm": f"旅人#{cid}",
                "c": col,
                "x": round(math.cos(ang) * 3.5, 2),
                "y": 2.5,
                "z": round(33.5 + math.sin(ang) * 2.5, 2),
                "yaw": 3.14,
                "vx": 0.0,
                "vy": 0.0,
                "vz": 0.0,
                "sp": 0.0,
                "f": 1,
            }
            client = {
                "id": cid,
                "writer": writer,
                "state": state,
                "last_seen": now,
                "win_t": now,
                "win_n": 0,
            }
            self.clients[cid] = client
            self.dirty = True
            total = len(self.clients)
            snap = self._snapshot()
            self._send_text(
                client,
                {"t": "w", "id": cid, "nm": state["nm"], "c": col, "n": total, "p": snap},
                critical=True,
            )
            await writer.drain()

            if total > 1:
                join_frame = encode_ws_frame(
                    0x1,
                    json.dumps(
                        {"t": "j", "id": cid, "nm": state["nm"], "c": col, "n": total},
                        separators=(",", ":"),
                    ).encode("utf-8"),
                )
                for pid, peer in list(self.clients.items()):
                    if pid != cid:
                        self._safe_write(peer, join_frame, critical=True)

            while True:
                opcode, data = await read_ws_frame(reader)
                if opcode == 0x8:
                    break
                if opcode == 0x9:
                    self._safe_write(client, encode_ws_frame(0xA, data), critical=True)
                    continue
                if opcode != 0x1:
                    continue
                now = time.monotonic()
                if now - client["win_t"] > 1.0:
                    client["win_t"] = now
                    client["win_n"] = 0
                client["win_n"] += 1
                if client["win_n"] > 25:
                    continue
                try:
                    msg = json.loads(data.decode("utf-8"))
                except Exception:
                    continue
                if not isinstance(msg, dict):
                    continue
                mtype = msg.get("t")
                if mtype in ("s", "p"):
                    client["last_seen"] = now
                    if mtype == "s":
                        nx = clamp_val(msg.get("x", state["x"]), -1160.0, 1160.0)
                        ny = clamp_val(msg.get("y", state["y"]), -10.0, 720.0)
                        nz = clamp_val(msg.get("z", state["z"]), -1160.0, 1160.0)
                        nyaw = clamp_val(msg.get("yaw", state["yaw"]), -6.3, 6.3)
                        nvx = clamp_val(msg.get("vx", 0.0), -60.0, 60.0)
                        nvy = clamp_val(msg.get("vy", 0.0), -60.0, 60.0)
                        nvz = clamp_val(msg.get("vz", 0.0), -60.0, 60.0)
                        nsp = clamp_val(msg.get("sp", 0.0), 0.0, 60.0)
                        nf = clamp_flags(msg.get("f", 1))
                        if (
                            nx != state["x"]
                            or ny != state["y"]
                            or nz != state["z"]
                            or nyaw != state["yaw"]
                            or nf != state["f"]
                            or nsp > 0.05
                        ):
                            self.dirty = True
                        state["x"] = nx
                        state["y"] = ny
                        state["z"] = nz
                        state["yaw"] = nyaw
                        state["vx"] = nvx
                        state["vy"] = nvy
                        state["vz"] = nvz
                        state["sp"] = nsp
                        state["f"] = nf
        except (
            asyncio.TimeoutError,
            asyncio.IncompleteReadError,
            asyncio.LimitOverrunError,
            ConnectionError,
            ValueError,
            OSError,
        ):
            pass
        finally:
            if cid and cid in self.clients:
                self.clients.pop(cid, None)
                self.dirty = True
                self._broadcast_leave(cid)
            try:
                writer.close()
            except Exception:
                pass


async def run_server(
    host: str,
    port: int,
    origins: list[str],
    *,
    max_peers: int = 500,
    tick_ms: int = 100,
    max_broadcast_peers: int = 64,
):
    hub = WorldSyncServer(
        origins,
        max_peers=max_peers,
        tick_interval=tick_ms / 1000.0,
        max_broadcast_peers=max_broadcast_peers,
    )
    srv = await asyncio.start_server(hub.handle_client, host, port, limit=STREAM_READER_LIMIT)
    bcast_task = asyncio.create_task(hub.broadcast_loop())
    print(
        f"[world-sync-py] listening on ws://{host}:{port}/blog "
        f"(also /ws; health: http://{host}:{port}/blog/health; "
        f"max_peers={hub.max_peers}, tick={tick_ms}ms, max_bcast={hub.max_broadcast_peers})",
        flush=True,
    )
    try:
        async with srv:
            await srv.serve_forever()
    finally:
        bcast_task.cancel()
        try:
            await bcast_task
        except asyncio.CancelledError:
            pass


def main():
    parser = argparse.ArgumentParser(description="Royalchen 3D World WebSocket Presence & Sync Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8786)
    parser.add_argument("--max-peers", type=int, default=500)
    parser.add_argument("--tick-ms", type=int, default=100, help="Active broadcast tick in ms (e.g. 100 or 150)")
    parser.add_argument("--max-broadcast-peers", type=int, default=64, help="Max peers included per snapshot packet")
    parser.add_argument(
        "--origins",
        default="https://www.royalchen.com,https://royalchen.com,http://127.0.0.1:*,http://localhost:*",
    )
    args = parser.parse_args()
    origins = [s.strip() for s in args.origins.split(",") if s.strip()]
    try:
        asyncio.run(
            run_server(
                args.host,
                args.port,
                origins,
                max_peers=args.max_peers,
                tick_ms=args.tick_ms,
                max_broadcast_peers=args.max_broadcast_peers,
            )
        )
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
