#!/usr/bin/env python3
"""
Zero-dependency RFC 6455 AsyncIO WebSocket Open-World Presence & Sync Server
- Exact wire-protocol parity with main.go (/ws + /health)
- Runs out-of-the-box on Python 3.11+ with ZERO third-party packages
"""

import argparse
import asyncio
import base64
import hashlib
import json
import math
import secrets
import struct
import time

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_PAYLOAD = 512
MAX_PEERS = 500
IDLE_TIMEOUT = 28.0
TICK_INTERVAL = 0.10


def clamp_val(v, lo, hi):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(f):
        return 0.0
    return round(max(lo, min(hi, f)), 2)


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
    def __init__(self, origins: list[str]):
        self.origins = origins
        self.clients: dict[str, dict] = {}
        self.start_mono = time.monotonic()
        self.next_color = 0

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
        return [c["state"] for c in self.clients.values()]

    def _send_text(self, client: dict, obj: dict):
        writer: asyncio.StreamWriter = client["writer"]
        if writer.is_closing():
            return
        try:
            frame = encode_ws_frame(0x1, json.dumps(obj, separators=(",", ":")).encode("utf-8"))
            writer.write(frame)
        except Exception:
            pass

    async def broadcast_loop(self):
        while True:
            await asyncio.sleep(TICK_INTERVAL)
            now = time.monotonic()
            stale_ids = [cid for cid, c in self.clients.items() if now - c["last_seen"] > IDLE_TIMEOUT]
            for cid in stale_ids:
                c = self.clients.pop(cid, None)
                if c:
                    try:
                        c["writer"].close()
                    except Exception:
                        pass
            if not self.clients:
                continue
            peers = self._snapshot()
            payload = encode_ws_frame(0x1, json.dumps({"t": "u", "n": len(peers), "p": peers}, separators=(",", ":")).encode("utf-8"))
            for c in list(self.clients.values()):
                w = c["writer"]
                if not w.is_closing():
                    try:
                        w.write(payload)
                    except Exception:
                        pass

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

            if len(self.clients) >= MAX_PEERS:
                writer.write(b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                await writer.drain()
                return

            ws_key = headers.get("sec-websocket-key", "")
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
            snap = self._snapshot()
            self._send_text(client, {"t": "w", "id": cid, "nm": state["nm"], "c": col, "n": len(snap), "p": snap})
            await writer.drain()
            join_frame = encode_ws_frame(
                0x1,
                json.dumps({"t": "j", "id": cid, "nm": state["nm"], "c": col, "n": len(snap)}, separators=(",", ":")).encode("utf-8"),
            )
            for pid, peer in list(self.clients.items()):
                if pid != cid and not peer["writer"].is_closing():
                    try:
                        peer["writer"].write(join_frame)
                    except Exception:
                        pass

            while True:
                opcode, data = await read_ws_frame(reader)
                if opcode == 0x8:
                    break
                if opcode == 0x9:
                    writer.write(encode_ws_frame(0xA, data))
                    await writer.drain()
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
                mtype = msg.get("t")
                if mtype in ("s", "p"):
                    client["last_seen"] = now
                    if mtype == "s":
                        state["x"] = clamp_val(msg.get("x", state["x"]), -1160.0, 1160.0)
                        state["y"] = clamp_val(msg.get("y", state["y"]), -10.0, 720.0)
                        state["z"] = clamp_val(msg.get("z", state["z"]), -1160.0, 1160.0)
                        state["yaw"] = clamp_val(msg.get("yaw", state["yaw"]), -6.3, 6.3)
                        state["vx"] = clamp_val(msg.get("vx", 0.0), -60.0, 60.0)
                        state["vy"] = clamp_val(msg.get("vy", 0.0), -60.0, 60.0)
                        state["vz"] = clamp_val(msg.get("vz", 0.0), -60.0, 60.0)
                        state["sp"] = clamp_val(msg.get("sp", 0.0), 0.0, 60.0)
                        state["f"] = int(msg.get("f", 1)) & 0x3F
        except (asyncio.TimeoutError, asyncio.IncompleteReadError, ConnectionError, ValueError):
            pass
        finally:
            if cid and cid in self.clients:
                self.clients.pop(cid, None)
                rem = len(self.clients)
                leave = encode_ws_frame(0x1, json.dumps({"t": "l", "id": cid, "n": rem}, separators=(",", ":")).encode("utf-8"))
                for peer in list(self.clients.values()):
                    if not peer["writer"].is_closing():
                        try:
                            peer["writer"].write(leave)
                        except Exception:
                            pass
            try:
                writer.close()
            except Exception:
                pass


async def run_server(host: str, port: int, origins: list[str]):
    hub = WorldSyncServer(origins)
    srv = await asyncio.start_server(hub.handle_client, host, port)
    asyncio.create_task(hub.broadcast_loop())
    print(f"[world-sync-py] listening on ws://{host}:{port}/blog (also /ws; health: http://{host}:{port}/blog/health)", flush=True)
    async with srv:
        await srv.serve_forever()


def main():
    parser = argparse.ArgumentParser(description="Royalchen 3D World WebSocket Presence & Sync Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8786)
    parser.add_argument(
        "--origins",
        default="https://www.royalchen.com,https://royalchen.com,http://127.0.0.1:*,http://localhost:*",
    )
    args = parser.parse_args()
    origins = [s.strip() for s in args.origins.split(",") if s.strip()]
    try:
        asyncio.run(run_server(args.host, args.port, origins))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
