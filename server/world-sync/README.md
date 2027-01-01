# Royalchen 3D World Real-Time Presence & Sync Server (`world-sync`)

零第三方依赖的极简 RFC 6455 WebSocket 实时状态同步服务，为 `https://www.royalchen.com/` 的 3D 开放世界提供在线人数统计与全姿态多人同屏同步（位置、朝向、奔跑、跳跃、展开 3D 风之翼滑翔、登顶 630m 珠峰、站立屋顶等）。

提供两份协议 100% 一致的单文件实现，按服务器环境任选其一即可：
- **`main.go`**：纯 Go 标准库实现，无任何第三方依赖，内存占用 < 15 MB，轻松支撑 500 人同时在线。
- **`world_sync_server.py`**：纯 Python 3.11+ `asyncio` 标准库实现，无需 `pip install`，开箱即跑。

---

## 1. 快速启动（任选 Go 或 Python）

### Go 版（推荐生产部署）
```bash
cd server/world-sync
go build -o world-sync main.go
./world-sync -addr 127.0.0.1:8786
```

### Python 版（本地调试或无 Go 环境）
```bash
python3 server/world-sync/world_sync_server.py --host 127.0.0.1 --port 8786
```

验证健康检查：
```bash
curl http://127.0.0.1:8786/blog/health
# {"ok":true,"online":0,"uptimeSec":12}
```

---

## 2. Nginx WSS 反向代理配置（`wss://game.royalchen.com/blog`）

将 DNS 解析 `game.royalchen.com` 指向你的服务器并配置 SSL 证书后，添加以下 Nginx `location` 配置：

```nginx
server {
    listen 443 ssl http2;
    server_name game.royalchen.com;

    ssl_certificate     /etc/letsencrypt/live/game.royalchen.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/game.royalchen.com/privkey.pem;

    location = /blog {
        proxy_pass http://127.0.0.1:8786/blog;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    location = /blog/health {
        proxy_pass http://127.0.0.1:8786/blog/health;
    }
}
```

---

## 3. systemd 守护进程（`/etc/systemd/system/world-sync.service`）

```ini
[Unit]
Description=Royalchen 3D World WebSocket Sync Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/world-sync
ExecStart=/opt/world-sync/world-sync -addr 127.0.0.1:8786
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now world-sync
```

---

## 4. 协议与安全策略
- **前端默认地址**：生产环境自动连接 `wss://game.royalchen.com/blog`（也支持 URL 参数 `?ws=wss://...` 临时指定）；本地预览 `127.0.0.1` 自动连接 `ws://127.0.0.1:8786/blog` 并附带同机多标签页 `BroadcastChannel` 兜底。
- **降级机制**：若后端服务尚未部署或暂不可达，前端静默退回单机模式，零控制台报错。
- **服务端安全**：默认校验 `Origin` 白名单、单包上限 `512` 字节、单连接速率限制 `25 msg/s`、2600m 世界坐标范围裁剪（`|x|,|z|<=1160, -10<=y<=720`）、`28s` 超时自动踢出。
