# v5.8.0 · 训练快照与电脑同步

[下载签名 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.8.0/FormAtlas-v5.8.0.apk) · [查看发布记录](https://github.com/zenith88huang/gym-planner/releases/tag/v5.8.0) · [接收器与只读接口](../../tools/training/)

原包名 `com.cjy.gymplanner`，versionCode 34，最低 Android 8，电脑同步需要 Android 10 或更新版本。可从旧版「设置 → 检查更新」覆盖安装。请保留原应用，升级前可先导出完整备份。

APK SHA-256 为 `965fb14f3224a2faa525c7618d69668e02f5abb53c86c4174f031b4531bff54b`。

## 一次性连接

1. 在「设置 → 电脑同步」开启「自动生成训练快照」。默认关闭，授权只对这台手机有效。开启后立即写入全部已保存训练及相关肌群归属。只看到本机生成时间时，尚不能确认电脑已收到。
2. 在 Syncthing-Fork 和电脑 Syncthing 核实双方设备 ID。手机选择专用目录 `Download/AtlasTraining`，设置文件夹 ID 为 `atlas-training`、类型为「仅发送」，开启监视更改。已有同 ID 邀请时直接接受并指定该目录。勿选择整个下载目录、完整备份目录或测试目录。
3. 电脑用相同 ID，接收到独立的 `Inbox`，选「仅接收」。只与本人设备共享。需要限定家庭局域网时配置固定内网地址，关闭全局发现、中继和 NAT 穿透。电脑 Syncthing 与接收器均应随登录启动，手机允许后台运行。已配好的电脑无需重复注册。
4. 电脑可以关机。开机登录后，需两端同时在线、网络互通且手机后台同步可用。按快照时间核对训练结果。手机休眠限制、地址变化或网络隔离都可能推迟传输。

| 窄屏深色 | 浅色 |
| --- | --- |
| ![深色电脑同步设置](sync-320.png) | ![浅色电脑同步设置](sync-390.png) |

## 查询与权限

手机保留最近 7 份快照，生成过程先写入再发布。保存训练、修改历史器械或单位、更新相关肌群归属、删除记录以及恢复完整备份后会按内容变化更新。删除最后一条记录会生成空快照。草稿、备注、无关动作库和主题偏好不写入。旧副本可能仍包含已删记录，删除并不等于安全擦除。关闭开关停止后续生成，已经生成的文件仍可能同步。如需撤销访问，还要在两端停止共享并停用电脑接口。

同步格式为 `form-atlas-training/1`，不能用来恢复 App。完整备份仍在原位置，复制和图片分享保留。快照是本地明文文件，应保护两台设备和目录访问权限。接口通过 stdio 本地查询，不开公网端口。用联网 AI 分析时，查询返回的内容可能进入模型对话。

以下为从源码配置新电脑的 PowerShell 示例，使用 Node.js 22 或更新版本和 Codex CLI。先在仓库根目录执行。把接收任务设为随登录启动时沿用相同参数，只运行一个实例。查询副本放在同步目录外。

```powershell
$root = Join-Path $env:LOCALAPPDATA AtlasTraining
$inbox = Join-Path $root Inbox
$private = Join-Path $root Private
$node = (Get-Command node.exe).Source
$receiver = (Resolve-Path tools/training/receive.cjs).Path
$live = (Resolve-Path tools/training/live.cjs).Path
codex mcp add atlas_training -- $node $live --out $private --days 92 --training
& $node $receiver --inbox $inbox --out $private --training
```

新开 Codex 会话，问「用 atlas_training 看最近一次训练，先告诉我备份时间和容量」。`latest_training` 查最近一个训练日汇总，`training_day`、`exercise_history`、`volume`、`muscle_sets` 分别查单日、动作历史、容量和肌群组数。默认示例只查滚动 92 天。公斤和磅按公斤汇总，自重和片次单列。

电脑按文件名时间选择最新完整快照，约每 5 秒检查一次。心跳超过 30 秒、最新文件异常、两份同秒数据冲突或最新版本回退时，正式入口拒绝查询。超过 24 小时只作历史参考。手机和电脑应保持同一时区并自动校时。手机时钟回拨超过 30 秒可能导致生成失败，校正后点「立即生成快照」。单份上限 16 MiB。未收到快照不能推断没有训练。

## 验收

- `node test.js` 279 项、`node test-ui.js` 359 项通过。使用模拟数据，覆盖授权、生成、关闭、失败重试、删除、拒绝快照恢复。DOM 测试需 jsdom。
- `node tools/training/check.cjs` 检查投影、正式格式隔离、修改、离线删除、旧文件晚到、异常恢复和超时。独立双 Syncthing 回环测试使用 TLS 1.3，模拟接收端关机，保留 7 份再启动，验证离线新增再删除后同一 MCP 进程从 7 组更新为 0 组，未观察到反向写入。
- 签名 APK 的 76 个资源逐项比对。Edge 离线加载 APK 页面，使用模拟原生桥验证 320 / 390 像素开关、重试、结束训练和完整备份。由 v5.7.0 页面生成模拟记录及草稿，新版标准与受限 API 环境均保留内容，复制文本一致，图片导出可用。
- 对照 v5.7.0 验证签名证书、包名、权限一致，版本码 33 → 34。未在 Android 模拟器或实际手机执行本版覆盖安装、MediaStore 写入和长时间锁屏测试。先前真机配对使用模拟文件，不能代替本版端到端验收。
