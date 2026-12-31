# ROYALCHEN // UE5 Real-Time WebGL2 Personal Website (`www.royalchen.com`)

专为游戏服务端架构师 **royalchen (`coderguang`)** 打造的零外部 CDN 依赖、极致 **Unreal Engine 5 (UE5)** 视觉质感个人主页与全量技术档案库，直接托管于 GitHub Pages (`coderguang.github.io`) 并绑定自定义域名 [https://www.royalchen.com/](https://www.royalchen.com/)。

---

## 核心特性

### 1. 自定义多通道 WebGL2 UE5 实时渲染引擎 (`js/ue5-*.js`)
- **体积大气天空与丁达尔光束**：逆投影世界射线重建的黄昏黑曜石天空、动态云雾、高空星场与 Lumen 太阳散射光晕。
- **Nanite 风格玄武岩峡谷 + Lumen 反射黑曜石水镜祭坛**：高密度地形网格、14 座巨型工业方尖碑、中心实时水波倒影镜池与周期扩散的 Lumen 能量脉冲波。
- **分布式游戏服 3D 卫星节点与实时 RPC 能量导管**：动态形变服务器核心 + 三轴拉丝钛合金陀螺环 + 16 枚悬浮黑曜石护甲 + 5 颗分布式集群卫星节点（Gateway / World / Battle / Raft / DB）与双向高速 RPC 能量光束。
- **Niagara GPU 粒子与 HDR 电影级后期**：3,600 枚 GPU 顶点粒子 + 双轮可分离高斯 Bloom + 水平变形镜头光晕 + **ACES Filmic 色调映射** + 径向色散与防色带胶片颗粒。
- **5 种原生 UE5 编辑器视口模式（顶部栏或快捷键 `1`–`5`）**：`LIT · LUMEN PBR` / `NANITE · CLUSTERS` / `BRUSH · WIREFRAME` / `DETAIL LIGHTING` / `LUMEN · GI BUFFER`，并内置 `FX` 实时光照与后期面板、`FREE CAM` 自由漫游视角及 `SFX` 程序化环境音效。

### 2. 游戏服务端架构蓝图与实时拓扑模拟器 (`js/ue5-sim.js`)
- 交互式切换 **MMO 分布式集群**、**Raft 高可用共识（PySyncObj）**、**实时 FPS 权威帧同步（simplecs）**、**游戏语音服（YY_go）** 四大真实游戏服务端架构，实时展示动画 RPC 流向与延迟/并发指标。

### 3. 全量 537 篇历史技术文章排版修复与 8 分片极速阅读器 (`js/ue5-codex.js`)
- 完整清洗并整合原 Hexo + 线上 `2022` 共 **537 篇有效技术手记（36.1 万+字、1,230+ 规范化高亮代码块）**，修复了 WordPress 历史迁移遗留的异常反斜杠转义、未围栏代码块、缩进错乱、重复首行标题、混排图片与超长无分段正文。
- 采用 **8 分片懒加载 (`data/chunk-0..7.json`)**，配合 5 大精选专题、年份柱状图、分类筛选、`Ctrl + K` 命令面板、目录大纲、代码复制、图片灯箱与旧链接 `404.html` 智能重定向。

---

## 本地写作与编译发布

```powershell
# 1. 将新 Markdown 文章放入 content/posts/ 后执行编译（1 秒内重建 8 分片索引）
node scripts/build-posts.mjs

# 2. 本地静态预览
python -m http.server 8766 --bind 127.0.0.1
```
