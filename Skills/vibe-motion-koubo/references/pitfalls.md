# 坑位与失败处理（实测验证）

1. faster-whisper + 新版 PyAV(av≥19)：decode_audio 传 metadata_errors 报 TypeError。
   处理：FFmpeg 解码 `-ac 1 -ar 16000 -f f32le -` → numpy float32 数组直接喂 model.transcribe。
2. faster-whisper int8 量化可能产生"复读 initial_prompt"幻觉（词时间戳零长）。
   处理：改 compute_type="float32"；去掉 initial_prompt 与 vad_filter 交叉验证。
3. Remotion 透明视频：只给 --prores-profile=4444 会产出无 alpha 的 422。
   处理：必须加 --image-format=png（+ --pixel-format=yuva444p10le）。校验 pix_fmt 含 'a'(yuva…)。
4. Remotion 首渲下载 Headless Shell 可能网络受阻。
   处理：--browser-executable 指向本机 Edge/Chrome。
5. Mixkit 免费音乐库已 404（改订阅）。处理：Incompetech 直链 mp3（CC-BY 需署名）/ Pixabay / Uppbeat。
6. npm allowScripts 拦 esbuild postinstall：optional 平台二进制已在，通常不影响 remotion 渲染；若报错再 approve。
7. 口播接缝咔哒：每个 trim 段音频加 12ms afade in/out；视频硬切(跳切)正常。
8. overlay 时间错位：mov 自身 PTS 从 0 起，须 setpts=PTS+窗口起点/TB 再 overlay enable=between(t,起,止)。
9. 中文 emoji 图标在 headless 浏览器可能缺字体：动效图标一律用内联 SVG，不用 emoji。
10. PowerShell 策略拦递归删除：下载解压用唯一临时目录+Move-Item，避免 Remove-Item -Recurse。
