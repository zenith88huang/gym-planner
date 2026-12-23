# v5.2 蒙版（非 Codex 交付，后处理生成）

Codex 自交付时声明只交了底图、未交蒙版；这里的高亮蒙版是本地后处理：

- **全身浮雕叶级掩模** `front-*.png`（6 张）与 `back-*.png`（5 张）：
  - 尺寸与对应 `relief-full-front.png` / `relief-full-back.png` 相同（1024×1536），RGBA 白 + alpha；
  - 按审计目录中 100px 坐标网格人工描叶级区域，高斯羽化 7px；
  - `front-chest/deltoid-front/deltoid-side/biceps/abs/quads`、`back-back/deltoid-rear/triceps/hamstrings/calves`。
  - 映射见 `atlas.js` `V52_FRONT_MASKS` / `V52_BACK_MASKS`（束级→母图；父级/`legs` 组合）。
- **局部浮雕蒙版** `local-<key>.png`（10 张）：从对应 `relief-<key>.png` 的亮度阈值 `(v-32)/72` 提取 + 2px 羽化，RGBA 白 + alpha；用于把主题色叠在局部浮雕的灰阶体量上。
- App 中由 CSS `mask-image` + `background: var(--accent)` + `mix-blend-mode: color` 叠加，**高亮颜色随当前主题 accent 自动变化**；底层没有烤入彩色。
- `calves` 没有局部图/局部蒙版（用户无小腿训练计划）；全身 `back-calves.png` 仅在周覆盖使用。
- 这些是手绘近似蒙版，不是医学级分割；若之后要更精准可替换同名 PNG，无需改代码。

可用 `assets/v5.2/assets.sha256` 校验本目录。
