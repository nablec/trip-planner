# trip-planner

天气联动的旅行行程 App：按天列出安排，每次打开自动获取当地天气预报（Open-Meteo，最远 16 天），给怕天气的项目标出风险，并给出改期或备选建议。可以加到手机主屏，离线也能打开。

第一个行程：新西兰皇后镇 12 日（2026.12.23 – 2027.1.3）。

## 结构

```
index.html            页面骨架和样式
js/app.js             渲染、天气获取与缓存、预警分析、交互
js/rules.js           天气规则库（按活动类型判断风险，和城市无关）
trips/index.json      行程列表
trips/<id>.json       单个行程的数据
sw.js                 离线缓存
manifest.webmanifest  主屏安装配置
```

纯静态网站，不需要后端，用 GitHub Pages 托管即可。

## 新增一个行程

1. 复制 `trips/queenstown-2026.json`，改名为 `trips/<新id>.json`，替换内容。
2. 在 `trips/index.json` 里加一行。
3. 用 `?trip=<新id>` 打开。只有一个行程时会自动打开它。

### 行程数据格式

| 字段 | 说明 |
| --- | --- |
| `places` | 天气查询地点：`{ key: { name, lat, lon, forecast? } }`。第一个地点作为每天的主天气 |
| `flexDay` | 机动日。高风险且 `movable` 的项目会按 `priority` 抢占这天 |
| `defaults` | 各个方案选择的默认值 |
| `days[].rows` | 当天安排 `[标签, 内容, 是否标记“已调整”]` |
| `days[].choice` | 方案切换 `{ key, options: [[值, 文字]] }` |
| `days[].acts` | 受天气影响的项目 `{ type, place, name, when?, movable?, priority?, plan?, alt? }` |
| `days[].deadline` | 时间判断，比如航班时间（`after` 之后为来得及），结果可在 `when` 里用 `deadlineOK` 引用 |
| `bookings` | 预订项 `{ name, price, url?, when? }` |
| `days[].photos` / `days[].map` | 当天照片 `[{ src, caption }]` 和路线地图 `{ src, caption, note? }`，图片放在 `trips/<id>/` 下；首次打开后会缓存，离线也能看 |
| `cover` / `credits` | 页头封面图和图片署名 |
| `budget.items` | `[名称, 金额, when?]` |
| `when` | 条件，如 `{ "d27": ["A"] }`，表示方案 d27 选 A 时才出现 |

活动类型 `type` 见 `js/rules.js`：`skydive`、`fjord_cruise`、`river_jetboat`、`small_boat`、`steamship`、`scenic_tour`、`mountain_view`、`hike`、`bike`、`cable_car`、`market`、`outdoor_meal`、`fireworks`、`shooting`、`wine_tour`、`indoor`、`arrival`。

## 数据保存

预订状态、确认号、方案选择只保存在当前设备的浏览器（localStorage）里，不会上传，别人打开链接看不到。

## 计划

- [ ] 输入目的地和日期，自动生成行程草稿（`trips/<id>.json`）
- [ ] 多设备同步预订状态
- [ ] 更多活动类型和天气规则
- [ ] 国内访问：迁到国内托管或做成小程序（需要备案）

天气数据：[Open-Meteo](https://open-meteo.com/)（CC BY 4.0）。
