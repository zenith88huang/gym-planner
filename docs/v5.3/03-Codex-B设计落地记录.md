# Codex B 设计落地记录（品牌 / launcher / 底栏 / 周目标页 / 动效）

> Codex 对话 B：项目「健身app」、GPT-6.3 Astra、中度思考。交付原件：`docs/v5.3/codex-design/`（含 `REPORT.md`、93 次布局检查 `checks.json`、54 张预览、HTML/CSS/JS 原型）。**Stitch**：Codex 尝试打开网页版，跳转 Google 登录、当前会话无登录态，无法使用；改为自主设计并在 REPORT 中注明。  
> 本节记录的是**主线程实际移植进 App 的版本**，不是只读预览。

## 1. 已移植

| 项 | Codex 方案 | App 落地 |
|---|---|---|
| 修字印 | 推荐 A「短杠铃」；去掉 60px 圆框/28px 图形，改 56px 无框画布；页眉 18px | `ui.js` `SEAL_MARK` 换为 Codex `brand/bar.svg`（currentColor）；`styles.css` `.journal-brand svg` 18px、`.sum-icon`/svg 56px 去框去底；`screens.js` 两处调用不变（首页眉标 + 已保存页） |
| 品牌标记 B | 「肩背」轮廓（更像身体、56px 成立；18px 易读成举手的人） | 未采用；保留 18/56 预览于 `codex-design/brand/back.svg` 以便用户对比 |
| launcher 配色 | 三方案：炭墨 `#25272B + #FFF3DC`（首选）、原纸 `#EADCC2 + #292A30`、铁锈 `#883F30 + #FFF2DD`；杠铃外片切角、留缝 | 采用炭墨；`android/res/values/colors.xml` `ic_launcher_background=#25272B`；`android/res/drawable/ic_launcher_foreground.xml` 换为 Codex `ink_foreground.xml` 路径（`#FFF3DC` fill）；`ic_launcher.xml` 引用保持 |
| 底栏中央 | 只包住杠铃的 **50×33** 实心主题色圆角块 + 反白图标；四字标签独立；五栏同基线；`继续训练` 时下划线 | 移除主线程早先的“整键实心”草案；`styles.css` 换 Codex `tab-center/center.css`（scope `.tabbar`）；保留 `tabBarHTML`/`bindTabBar`/`startBtn`/`data-draft` 文案逻辑。390：5×78×56，320：5×64×56，无溢出（实测） |
| 周目标页 | 题字+横线+右对齐衬线区间；中列 0–16 刻度（上限按 4 取整，>=100 时缩小）；默认浏览态整行可编辑；点「整理」才露出 ↑↓/停止追踪；表单/添加/恢复保留 | `review.js` `renderReviewGoals` 采用 Codex `goals/render.js` 并带 `atlasBounds()`；`review.css` 追加 `goals.css`（仅 `#reviewGoals` 作用域）；`#reviewGoals` 为 screen id；保留 `#reviewBack`、`[data-edit]/[data-move]/[data-remove]`、`#reviewAddGoal` 四字段、`#resetGoalList`、`#reviewGoalError` 与 `#manageReviewGoals` 入口 |
| 动效（可选） | `anim/enter.css`：tab 进入只动正文（165ms，下移 5px + 淡入），底栏固定；保留 reduced-motion | `styles.css` 追加；另为月/周日历切换加了方向性小滑入（`cal-swap-next/prev`，200ms），与左右滑方向一致；reduce-motion 关闭 |

## 2. 验证

- `test-ui.js` 当前 **280 通过**（新增：日历横滑、左滑两态、动作详情归属格/双层高亮、训练放弃、周目标页 5 条）。`test.js` 256。
- 真实 390 浏览器：首页新短杠铃眉标 + 中央 50×33 色块（`shots/134-v53-home-newbrand.png`）；周目标页 10 行、整理模式、添加自定义目标（`135/136`）；深色（`137/138`）；320 五栏 64×56 无溢出（`139`）。
- Codex 自检：390×844 / 320×680、六主题浅深、93 次布局检查（`codex-design/checks.json`）；本机实际 App 复测只覆盖 390 浅/深与 320 首页/目标页部分，仍需最终全路由 QA。
- 仍需复测：launcher 新炭墨渐变/圆角/圆形裁切在真机桌面；目标页 320 深色全屏长页；`#jumpAdd` 的真实滚动/输入法遮挡。

## 3. 设计取舍（用户可再拍板）

1. **短杠铃**成为页眉标/launcher/底栏中央同一符号；旧方印“修”字不再出现在 App 内（品牌名「修身策」保留）。如用户更喜欢「肩背」身体标记，可切 B 方案（`brand/back.svg`）。
2. **炭墨 launcher**不再绑定孔雀绿；深色/浅色手机壁纸都能读，且和六套主题不冲突。若想要更暖，可选原纸/铁锈。
3. **中央开始训练**只给杠铃色块上色、不动其它四栏；激活训练页时标签下划线；比整键实心更轻，不抢首页。
4. **周目标页**把“排序/停止追踪”收进「整理」，浏览时整行点按去编辑；默认 10 行可一眼扫完区间与刻度；上限大时（999）缩小数字、隐藏偶数刻度。
5. **Stitch 未使用**：需要 Google 登录，本会话不可用；不是跳过设计——Codex B 自主出了可跑原型并自检。

## 4. 后续（本轮交付前）

- 将 Codex 交付的 `codex-design` 关键截图与 `REPORT.md` 归入 docs（已复制整个目录）。
- 在最终全路由 QA（390/320 × 浅/深）中重新核对新目标页、底栏、品牌眉标、保存页；确保 0 溢出 / 0 pageerror。
- 与 Codex A 的新图/新 mask 合并后，再统一检查眉标与新图在浅/深主题中的关系。
