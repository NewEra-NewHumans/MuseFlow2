# MuseFlow · 无限画布 AI 视频创作台

MuseFlow 是一款本地运行的无限画布 AI 视频与图像创作工作台，支持从剧本、分镜、提示词、生图、生视频、配音转写到 FFmpeg 成片合成及多平台发布的全流程自动化编排。

## 核心功能

- **无限画布编排**：支持剧本、分镜、提示词、图片、视频、配音、生成配置、组、合成 9 类节点与连线，支持本地素材拖放、从链接导入、Undo/Redo 与节点定位。
- **许愿池 AI Agent**：支持 OpenAI 兼容格式、Anthropic / Claude、Codex 及本地智能编排引擎，支持一句话拆解分镜、10 路并行扇出批量生成与 `@节点` 上下文引用。
- **FFmpeg 视频工作流**：内置视频裁切、多段拼接合成、尾帧提取续接与视频换配音（保留环境音）。
- **生成流量池 & 工作台**：多账号轮询调度、独立生图工作台、提示词库、配音转写与多平台发布队列。
- **独立桌面端**：基于 Electron 打包，支持 Windows 安装版 / 免安装版（无黑框独立窗口）与 macOS `.app` 发行包。

## 本地开发与打包

```bash
npm install
npm run dev          # 前端开发模式
npm run server       # 启动后端服务 (默认 http://127.0.0.1:3100)
npm run typecheck    # TypeScript 类型检查
npm run build        # 构建前端生产包
npm run electron:build  # 打包 Windows 安装版与免安装版 (.exe)
```
