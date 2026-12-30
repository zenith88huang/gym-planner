# 电脑同步与只读查询

升级至 v5.14 时，先更新电脑接收器所用的仓库并重启接收器及 MCP。接收端通过同一份 `health-data.js` 验证体位，更新后即可接收带左右侧的索引。`health_records` 返回的 `pose` 中，`sideLeft` 表示左侧自然，`sideRight` 表示右侧自然，旧值 `side` 表示未区分左右。原有授权、目录和查询参数沿用。

训练方案候选版升级沿用现有启动命令与配对目录。正式部署时需先更新接收器和 MCP，再在 Android 设置「电脑同步」中自行开启「同步训练方案与执行反馈」。该项默认关闭，开启后才在 `form-atlas-training/2` 索引中附带 `grants.plans: true` 及 `plans` 执行记录，后者包含当时的模板快照。未开始的模板和未保存的草稿仅留本机。基础训练快照包含正式组、实际动作、器械、计量、余力和场次时长。计划关联标识、调整原因、休息记录与备注按方案授权项传输。全量的本机备份及模板导出使用 App 的备份入口及训练模板入口。

电脑保留现有 `atlas-training` 文件夹 ID，模式为仅接收。让它接收手机修身策已经授权的备份文件和增量照片。建议把接收目录命名为 `Inbox`，查询缓存放在同一父目录下的 `Private`。这两个目录应仅对当前用户可读，且 `Private` 不加入同步。仅使用现有已配对手机和电脑。

手机的相册自动归档需要单独的接收确认。若要使用，电脑创建文件夹 ID 为 `atlas-receipts` 的仅发送文件夹，目录为同级 `Receipts`，只共享给现有配对手机。手机在 Syncthing-Fork 接受该文件夹后，选「仅接收」，保存到内部存储的 `Download/AtlasReceipts`。随后从修身策的回执设置授权读取这一个目录。该目录只传输 `atlas-receipt.json`，其中记录一份完整索引的 SHA-256。

## 手动配置

电脑的 `Inbox` 和 `Receipts` 应分别限制为以下规则。已有自定义规则时，先核对再更新适用的文件夹。用 PowerShell 生成规则文本，在 Syncthing 的对应文件夹中分别粘贴。训练索引、照片与回执均只接受根目录文件。

```powershell
'/*/**'
'!/健身计划自动备份_' + ('[0-9]' * 8) + '_' + ('[0-9]' * 6) + '.json'
'!/atlas-media-' + ('[0123456789abcdef]' * 64) + '.bin'
'*'
```

```text
/*/**
!/atlas-receipt.json
*
```

保持两侧 Syncthing 的删除传播开启，同步文件夹不保留旧文件版本。关闭照片授权后，仍可使用其他已授权类别。接收器只使用最新可验证索引，检测到更新的索引后会拒绝回退。等待附件补齐时，查询可能暂时不可用。

在电脑启动接收器并注册 MCP。两条命令中的路径改为自己的本机目录，已有 `atlas_training` 注册时继续使用相同参数，更新其脚本路径后重启 MCP 客户端。不使用相册归档时，接收器可以省略 `--receipts`。

```powershell
$inbox = Join-Path $env:LOCALAPPDATA 'AtlasTraining\Inbox'
$private = Join-Path $env:LOCALAPPDATA 'AtlasTraining\Private'
$receipts = Join-Path $env:LOCALAPPDATA 'AtlasTraining\Receipts'
$receiver = (Resolve-Path tools/training/receive.cjs).Path
$live = (Resolve-Path tools/training/live.cjs).Path
$node = (Get-Command node -CommandType Application).Source
New-Item -ItemType Directory -Path $private,$receipts -Force | Out-Null
& $node $receiver --inbox $inbox --out $private --training --receipts $receipts
```

在另一终端使用这些变量的相同值注册 MCP。

```powershell
codex mcp add atlas_training -- $node $live --out $private --days 92 --training
```

`health_records` 返回日期范围内已授权的字段和照片张数。用户明确要求查看照片时，才用同一份快照时间、记录 ID 与照片序号调用 `health_photo`，每次读取一张。照片不进入查询缓存。文件字节数、SHA-256、JPEG 尺寸与安全路径检查均通过后才回执。收到回执仍须由用户在 Android 系统弹窗中确认转入回收站。

## 查询训练方案

在带 `--training` 的 MCP 会话中，先用 `training_plans` 查询一个已授权的日期范围。结果列出执行 ID、模板标识和版本、是否有正式组与同日场次序号。主动保存的纯准备或体态执行也会出现，其 `session` 为 `null`。`authorized: false` 表示接收器当前没有可供查询的方案授权快照。

`training_plan` 使用同一执行 `id`，每次查一个区段。数组按原快照顺序返回。实际组的 `order` 表示其确认顺序。

| `section` | 内容 |
|---|---|
| `summary` | 执行元数据、场次关联与整场反馈 |
| `template` | 当时的模板名称、版本、目的和总提示 |
| `blocks` | 原区块的顺序、条件和时间预算 |
| `planned` / `planned_sets` | 原项目和逐组目标，可用 `itemId` 指定原项目 |
| `actual` / `sets` | 实际项目与逐组反馈，可用 `itemId` 指定执行项目 |

收到下一页偏移量时，使用同一组查询参数与返回的 `nextOffset` 翻页。快照切换后重新读首页。`training_day` 中的 `seconds` 是已确认的实际时长。`exercise_history` 和 `volume` 可用结果中的 `basis` 字段按原计量口径查询。计时组贡献正式组数，容量沿用记录中的负荷及次数口径。

每次查方案均校验最新原始索引、来源水位和整份快照摘要。`Private/current.json` 缓存基础训练数据与授权状态。完整模板、反馈和执行关联保存在已授权的 `Inbox` 索引中。关闭方案授权会触发手机清理相关历史索引，并发送新的基础训练快照。接收器发现删除或新索引时拒绝读取原索引，撤权要等手机生成并由 Syncthing 传播后才能在电脑生效。已导出的备份与对话中的查询结果由各自入口管理。

## 合成验收

```powershell
node tools/training/check.cjs
node tools/training/check-media.cjs
node tools/training/check-plans.cjs
```

## 电脑接收器升级验收

1. 核对实际运行的接收器进程、登录启动项或计划任务，以及 `codex mcp get atlas_training` 中注册的脚本和参数。确认二者使用同一版体位与快照校验，并记录当前接收状态、观测时间戳和目录文件数量。
2. 从发版标签准备程序。保留源码相对目录时，需要 `health-data.js` 及 `tools/training` 下的 `receive.cjs`、`live.cjs`、`atlas.js` 和 `tables.js`。已有部署使用不同目录布局时，更新这五份程序及其相对导入，或者让原启动项和 MCP 指向同一份完整源码。更新前备份已安装的程序和启动配置。沿用原 `--inbox`、`--out`、`--receipts`、`--training` 和 MCP 查询范围。
3. 先运行上面的三项合成测试。媒体测试覆盖八种现行体位及旧侧面值、共享媒体引用和回执。方案测试在临时目录运行实际接收器 CLI 和 MCP stdio，覆盖旧快照、同日分场、重复、计时组、授权开启与撤回，以及原索引移除后的同版本重放。
4. 停止对应接收器、切换程序并通过原启动项重启。核对 `status.json` 的 `state` 为 `ready`，`observedStamp` 等于 `sourceStamp`，`checkedAt` 持续刷新。若失败，保留状态证据，按备份恢复程序并重启。同步目录、授权、回执目录和接收缓存沿用。
5. 从注册的 MCP 启动命令建立新连接，核验只读工具列表，并从最近快照查询中仅核对快照元数据。正式数据验收避免调用 `health_photo`。已建立的 stdio 会话可能仍运行载入旧代码的进程，重连该 MCP 后再使用。若客户端无法单独重连，可在原对话恢复 MCP 连接，或重启客户端后继续原对话。
