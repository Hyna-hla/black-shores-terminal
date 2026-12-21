# 互动音频

版本 1.2.0 的九个声音均为 ElevenLabs Sound Effects v3 生成的原创素材，经人工挑选、裁切、淡入淡出和响度调整。文件名保留历史上的 `riling_` 前缀，便于已有代码读取。这些素材没有使用《鸣潮》游戏录音。

| 触发动作 | 素材 | 时长 | 处理 |
| --- | --- | ---: | --- |
| 轻点 | `riling_tap.wav` | 710 ms | 两个短音，尾音上扬 |
| 戳脸、摇晃 | `riling_cheek.wav` | 780 ms | 压低较响的起音 |
| 双击 | `riling_double.wav` | 1120 ms | 保留两声之间的短停顿 |
| 摸头 | `riling_cuddle.wav` | 1250 ms | 保留连续颤音 |
| 投喂 | `riling_snack.wav` | 1320 ms | 从 snack 取轻咬声，留 38 ms 间隔后接 purr 的咕噜声 |
| 从书架打开档案 | `book.wav` | 430 ms | 翻页，连续滚动静默 |
| 播种 | `plant.wav` | 510 ms | 种子落土 |
| 浇水 | `water.wav` | 570 ms | 水流与滴落 |
| 收获 | `harvest.wav` | 490 ms | 叶片和短弹音 |

五个叫声使用单声道 44.1 kHz、16 位 PCM WAV。四个界面音效使用单声道 32 kHz、16 位 PCM WAV，打包进两个客户端共用的 `atlas.js`，按需解码。界面音效使用独立开关。自定义叫声只替代五种触碰叫声。

## 生成候选

在仓库根目录中使用 Node.js 22.9 以上版本和 pnpm。开发命令会读取项目根目录的 `.env`。SDK 是开发依赖，构建、启动、试听及日常互动均不会调用 ElevenLabs。首次配置或换机时才需要运行 `npx -y @elevenlabs/cli@latest onboard init` 完成本机授权。

```powershell
pnpm pet:sfx --help
pnpm pet:sfx tap
```

第一行只显示帮助。第二行发送一次会消耗额度的请求，生成一条轻点音频到 `.voice-cache/elevenlabs/`。可选的第二个参数可覆盖整段英文描述。按动作分别生成，每次结果都可能不同。投喂素材使用两次独立生成得到的片段，分别对应 `snack`、`purr`。新候选不会覆盖已选用的 WAV。

替换已选素材前，按同等音量比较清晰度、尾音、背景噪声和连续触发时的听感。保留原速，确保首尾平滑。替换同名 WAV 后执行 `pnpm pet:exe` 和 `pnpm pet:apk`。生成的 Windows 目录及 APK 都无需附带 `.env`。
