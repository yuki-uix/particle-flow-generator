# Particle Flow Generator

[English](#english) | [中文](#中文)

---

## English

A browser-based particle flow simulation playground built with React, TypeScript, and Canvas 2D. Particles spawn from entry portals, wander through a bounded space with optional internal walls, and exit through exit portals — all rendered in real time on an HTML canvas.

### Features

- **Interactive playground** — adjust every parameter (space dimensions, particle count, speed, wander behavior, trail settings, colors) via sliders and editors in real time
- **Portals & walls** — define entry/exit portals on any boundary edge and add internal wall segments as obstacles via JSON editors
- **Particle state machine** — four-phase lifecycle: enter → wander → exit → done (then respawn)
- **Trail rendering** — particles leave fading trails with configurable length and opacity
- **Flow bias** — adjustable bias that guides particles toward exits during the wander phase
- **GIF export** — capture the simulation as an animated GIF directly in the browser (powered by gif.js with Web Workers)
- **Live JSON preview** — see the full `FlowConfig` JSON update in real time with one-click copy
- **HiDPI support** — canvas automatically scales by device pixel ratio for sharp rendering on Retina displays

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Language | TypeScript (strict, ES2023) |
| UI Framework | React 19 |
| Bundler | Vite 8 |
| Styling | Tailwind CSS v4 |
| Rendering | Canvas 2D API |
| Animation | `requestAnimationFrame` |
| GIF Export | gif.js + Web Workers |
| Package Manager | pnpm |

### Getting Started

```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm preview

# Lint
pnpm lint
```

### Project Structure

```
src/
├── main.tsx                  # App entry point
├── components/
│   ├── ParticleFlow.tsx      # Core canvas component (embeddable)
│   └── Playground.tsx        # Full playground UI with controls
├── core/
│   ├── types.ts              # FlowConfig, Particle, Portal, Wall types
│   ├── config.ts             # Default config & merge helper
│   ├── engine.ts             # RAF simulation loop & particle pool
│   ├── particle.ts           # Particle spawn, phase transitions, motion
│   ├── space.ts              # Geometry, collision detection, portals
│   └── utils.ts              # Random helpers, deep merge
├── renderer/
│   └── canvas.ts             # Canvas 2D drawing (space, particles, trails)
└── export/
    └── gifExporter.ts        # Client-side GIF encoding
```

### Deployment

This is a **purely static application** — no backend, no API keys, no environment variables required. Deploy to any static hosting:

**Vercel** (recommended)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel
```

Or connect your GitHub repo in the [Vercel dashboard](https://vercel.com/new) — it auto-detects Vite and works out of the box.

**Netlify**

```bash
# Install Netlify CLI
npm i -g netlify-cli

# Build and deploy
pnpm build && netlify deploy --prod --dir=dist
```

**GitHub Pages**

Add a `base` option to `vite.config.ts` if deploying to a subpath:

```typescript
export default defineConfig({
  base: '/particle-flow-generator/',
  plugins: [tailwindcss(), react()],
})
```

Then build and deploy the `dist/` folder.

**Cloudflare Pages**

Connect your repo on the [Cloudflare Pages dashboard](https://dash.cloudflare.com/) with build command `pnpm build` and output directory `dist`.

### Embeddable Component

The `ParticleFlow` component can be used independently in any React project:

```tsx
import { ParticleFlow } from './components/ParticleFlow';

<ParticleFlow
  width={380}
  height={280}
  config={{
    spaceWidth: 300,
    spaceHeight: 200,
    numParticles: 12,
    // ... other FlowConfig options
  }}
  onReady={(controls) => {
    // controls.pause(), .resume(), .reset(), .exportGif()
  }}
/>
```

### License

MIT

---

## 中文

一个基于 React、TypeScript 和 Canvas 2D 的浏览器端粒子流模拟实验场。粒子从入口传送门生成，在有边界的空间中随机漫步（可设置内部墙壁障碍），最终从出口传送门离开——全部在 HTML Canvas 上实时渲染。

### 功能特性

- **交互式实验场** —— 通过滑块和编辑器实时调节所有参数（空间尺寸、粒子数量、速度、漫步行为、轨迹设置、颜色等）
- **传送门 & 墙壁** —— 在任意边界上定义入口/出口传送门，通过 JSON 编辑器添加内部墙壁线段作为障碍物
- **粒子状态机** —— 四阶段生命周期：进入 → 漫步 → 退出 → 完成（随后重生）
- **轨迹渲染** —— 粒子留下渐隐轨迹，可配置长度和透明度
- **流动偏向** —— 可调节的偏向参数，引导粒子在漫步阶段趋向出口
- **GIF 导出** —— 在浏览器中直接将模拟录制为 GIF 动画（基于 gif.js + Web Workers）
- **实时 JSON 预览** —— 实时查看完整的 `FlowConfig` JSON 配置，支持一键复制
- **高清屏支持** —— Canvas 自动按设备像素比缩放，在 Retina 屏幕上呈现清晰画面

### 技术栈

| 层级 | 技术 |
|------|------|
| 语言 | TypeScript（严格模式，ES2023） |
| UI 框架 | React 19 |
| 构建工具 | Vite 8 |
| 样式 | Tailwind CSS v4 |
| 渲染 | Canvas 2D API |
| 动画 | `requestAnimationFrame` |
| GIF 导出 | gif.js + Web Workers |
| 包管理器 | pnpm |

### 快速开始

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm dev

# 生产构建
pnpm build

# 预览生产构建
pnpm preview

# 代码检查
pnpm lint
```

### 项目结构

```
src/
├── main.tsx                  # 应用入口
├── components/
│   ├── ParticleFlow.tsx      # 核心 Canvas 组件（可嵌入使用）
│   └── Playground.tsx        # 完整实验场 UI 及控制面板
├── core/
│   ├── types.ts              # FlowConfig、Particle、Portal、Wall 类型定义
│   ├── config.ts             # 默认配置 & 合并工具
│   ├── engine.ts             # RAF 模拟循环 & 粒子池
│   ├── particle.ts           # 粒子生成、阶段转换、运动逻辑
│   ├── space.ts              # 几何计算、碰撞检测、传送门
│   └── utils.ts              # 随机数工具、深合并
├── renderer/
│   └── canvas.ts             # Canvas 2D 绘制（空间、粒子、轨迹）
└── export/
    └── gifExporter.ts        # 客户端 GIF 编码
```

### 部署

这是一个**纯静态应用** —— 无后端、无 API 密钥、**无需任何环境变量**。可部署到任何静态托管平台：

**Vercel**（推荐）

```bash
# 安装 Vercel CLI
npm i -g vercel

# 部署
vercel
```

或在 [Vercel 控制台](https://vercel.com/new) 中关联你的 GitHub 仓库 —— 它会自动检测 Vite 项目并开箱即用。

**Netlify**

```bash
# 安装 Netlify CLI
npm i -g netlify-cli

# 构建并部署
pnpm build && netlify deploy --prod --dir=dist
```

**GitHub Pages**

如果部署到子路径，需在 `vite.config.ts` 中添加 `base` 选项：

```typescript
export default defineConfig({
  base: '/particle-flow-generator/',
  plugins: [tailwindcss(), react()],
})
```

然后构建并部署 `dist/` 目录。

**Cloudflare Pages**

在 [Cloudflare Pages 控制台](https://dash.cloudflare.com/) 关联仓库，构建命令设为 `pnpm build`，输出目录设为 `dist`。

### 可嵌入组件

`ParticleFlow` 组件可以在任何 React 项目中独立使用：

```tsx
import { ParticleFlow } from './components/ParticleFlow';

<ParticleFlow
  width={380}
  height={280}
  config={{
    spaceWidth: 300,
    spaceHeight: 200,
    numParticles: 12,
    // ... 其他 FlowConfig 选项
  }}
  onReady={(controls) => {
    // controls.pause(), .resume(), .reset(), .exportGif()
  }}
/>
```

### 开源协议

MIT
