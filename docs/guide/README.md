# GymPlanner 使用说明（图文版）

- `GymPlanner-Quickstart.pdf` — 5 页 A4，适合直接发给别人看
- `GymPlanner-Quickstart.html` — 单文件响应式网页，16 张界面图全部内嵌，离线可看，适合链接/文件分享

内容：完整记录一次训练（选训练日 → 双击加入 → 点次数自动打勾 → 加一组 → 结束保存），以及日历、统计、动作详情、多选复制、自动备份。

截图来自 `../video/shots/` 的真实界面。重新生成：

```powershell
$PY = 'C:\Users\CJY\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
$NODE = 'C:\Users\CJY\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
& $PY build_guide.py
& $NODE make_pdf.js
& $NODE qa\guide_qa.js
& $PY qa\pdf_pages.py
& $PY qa\verify_guide.py
```

检查报告：`qa/verify-guide.json`、`qa/guide-qa.json`、`qa/pdf-report.json`；PDF 页面预览在 `qa/pdf-pages/`。
