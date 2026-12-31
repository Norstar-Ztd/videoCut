# HappyWan 直连（经用户自有中转，不经 ChatCut）

实测确认（2026-12-31）：happywan 挂在用户 Codex 所用的中转 `token-plan.maas.qianwenaiapi.com` 上，
该中转代理 DashScope（阿里云百炼）原生接口。**不需要 WorkspaceId，不需要新账号**；key 就是 Codex config 里在用的那个。
（旧版误当成百炼官方 workspace 域名 `{ws}.{region}.maas.aliyuncs.com`，已废弃。）

## 凭据
- key：`C:\Users\NORSTAR\.codex\happywan.env` 的 DASHSCOPE_API_KEY（= config.toml 的 experimental_bearer_token，同一个可用 key）。
- base：HAPPYWAN_BASE，默认 `https://token-plan.maas.qianwenaiapi.com`。
- 切勿把完整 key 写进文档/日志/技能；脚本运行时读取。

## 端点（DashScope 原生异步视频，中转已代理）
- 创建 POST `{base}/api/v1/services/aigc/video-generation/video-synthesis`
  Headers：Authorization: Bearer <key>；Content-Type: application/json；**X-DashScope-Async: enable（必需）**
  没有 async 头 → 403 "current user api does not support synchronous calls"。
- 查询 GET `{base}/api/v1/tasks/{task_id}` → output.task_status = PENDING/RUNNING/SUCCEEDED/FAILED/UNKNOWN。
- 注意：happywan 是视频模型，**不能走 /compatible-mode/v1/chat/completions**（报 url error）。

## 请求体（实测必填项）
{"model":"happywan","input":{"prompt":"<镜头描述>"},"parameters":{ ... }}
- model / input / parameters 均必填；parameters 必须是对象（缺失报 "parameters must be an object"）。
- input.prompt 必填（空 prompt 任务会 FAILED，不扣费）。图生视频可加 input.img_url。
- parameters 具体键（resolution/duration/ratio 等）以首次真实生成结果为准；token-plan 按量计费，单价看中转控制台。
- 备选视频模型：wan3.0-video；图片：wan2.7-image-pro / qwen-image-3.0-pro；语音：qwen-audio-3.0-tts-plus / asr-flash。

## 工具 scripts/happywan.py
- quote：计费提示（中转按量，看控制台）。
- dryrun --prompt ... [--resolution 720P --ratio 16:9 --duration 5 | --params '{...}']：打印端点+请求体。
- submit --yes ...：异步创建，打印 task_id（必须先 dryrun 报价并经用户同意）。
- poll --task-id <id> [--out <mp4>]：轮询到终态；SUCCEEDED 自动下载 video_url。

## 门
dryrun 报价/看请求体 → 用户明确同意 → submit --yes → poll 下载 → 入项目 04-视觉素材/视频 + 来源登记 + AI 生成声明 → 走粗剪/配乐/合成。
零付费回退：纯代码(Remotion/Three.js)+免费可商用素材；本地 GTX1650 显存不足，不可本地生成。
