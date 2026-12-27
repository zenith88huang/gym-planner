# v5.9.2 · 同步每场训练时长

[下载 APK](https://github.com/zenith88huang/gym-planner/releases/download/v5.9.2/FormAtlas-v5.9.2.apk) · [电脑端安装](../v5.8/README.md)

原存档已经保存的分钟数会随训练快照同步。已开启电脑同步时，覆盖安装并打开修身策即可生成更新后的快照。电脑端同时更新 tools/training 中的接收器和查询服务，重新启动接收器和 MCP 客户端。已配对的同步目录可沿用。

- latest_training.summary.sessionDurations 与 training_day.sessionDurations 逐场返回 session、durationMin、durationCapped。场次顺序对应当天训练组。翻页时按场次去重。
- durationMin 为记录时长，含组间休息。补录沿用手填分钟数，空缺保留 null。超过 300 分钟按 App 存档封顶。无筛选 volume 可汇总时长。部分缺失时总时长为 null，knownDurationMin 为已知场次合计，missingDurationCount 为缺失数量。
- 模拟测试覆盖旧快照、同日多场、封顶、补录缺失、分页和删除。Edge 使用打包页面及模拟原生桥验证从 v5.9.1 升级后，开启同步输出已有时长，关闭同步不输出。Android 真机升级和补传待验。

原包名、签名及权限，版本码 37。SHA-256 为 `456acbcc3b9047cc4e71b14899fbd59185b751f47128c00606873120a550fbcf`。
