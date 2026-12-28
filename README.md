# 白金鹅 · Platinum Wishlist

> PSN 白金进度管理 App。把想白的游戏排成清单，把已白的和真实游玩时长算清楚。

<p align="center">
  <img src="docs/screenshots/home.png" width="280" alt="主页：目标统计、已白金、待白金清单">
  <img src="docs/screenshots/log.png" width="280" alt="工作日志：启动、同步、渲染耗时与报错">
</p>

|  |  |
|---|---|
| 版本 | 1.17.1 (versionCode 51) |
| 平台 | Android 7.0+（minSdk 24，targetSdk 34） |
| 包体 | 1.3 MB（无 so 库、无本地图片） |
| 构建 | 无 Gradle：aapt2 + javac + d8 + apksigner |
| 数据 | 全部本地存储，无自有服务器 |

非官方应用，与 Sony Interactive Entertainment、PlayStation、PSNINE 均无关联。

---

## 视觉

1.17.0 起视觉对齐 PS App 浅色风格：白底 + 白色圆角卡片（`#F2F4F8` 页面底），主色为 PS 蓝 `#0070D1`，封面驱动的圆角竖卡，`tabular-nums` 等宽数字，浅蓝渐变的目标卡 / 推荐卡 / 日记卡。底栏为白色浮动胶囊，取消中间凸起按钮：清单 / 发现 / 收藏柜 / 游戏生涯 / 我的；「＋ 加入目标」改为首页右上角普通圆形按钮。首页自上而下是「我的白金目标」环形进度卡、横滑「已白金成就」封面轨、「下一个白金」推荐列表（首条大卡 + 环形完成度）与待白金竖卡网格；「发现」页是口味画像卡 + 今日最推荐大卡 + 双列推荐卡（不再预置热门搜索词）；「我的」页为头像卡片 + 四色奖杯胶囊 + 三大数字（白金 / 奖杯 / 总游玩时长）+ 今日游戏日记卡。弹层（添加目标、收藏柜、奖杯详情、游戏报告、海报预览、更新说明）统一白底圆角面板。所有改动只在 `app/assets/www/index.html` 的样式、布局与渲染脚本层，原生 Bridge 与接口未动。

## 功能

**新手引导**
首次安装弹窗提示三步：注册 PS App（奖杯与游戏资料设为公开）、注册 PSNINE 并绑定、注册 gamewite.com 并绑定；「不再提示」后「我的」页左侧边保留「如何上手」悬浮小按钮（不占页面布局，其它页面不显示），随时点开完整上手说明。

**已白金成就**
「我的白金目标」卡片正下方是横滑「已白金成就」封面轨，突出白金成就感：显示白金款数、累计游玩小时与平均难度，横排白金封面卡带白金徽标与时长，点击直达该作奖杯详情。PSNINE 与 PSN 双源合并识别，同名 / 同 pid / 同 titleId 三重去重，避免同款 PS4/PS5 双版本被重复计数。

**白金教练**
清单页「下一个白金」卡片按「预计剩余时长 + 难度 − 已投入时长」自动推荐 Top 3，每条带游戏海报缩略图，显示还差杯数、预计剩余小时、难度与当前完成度，点击直达奖杯详情。

**按杯攻略直达**
奖杯详情每行在「B站」按钮前方新增「P9攻略」按钮，一键打开该奖杯的 PSNINE 文字攻略；「P9文字攻略 N」徽标只展示攻略条数、不触发跳转。「B站」按钮按`游戏名 + 奖杯名`直接唤起 B 站搜索视频；奖杯按描述自动打上「联机 / 易错过 / 二周目」标签并支持按标签筛选，点标签可移除误判（本地记忆）。

**游戏报告 · 当日游玩日记**
「我的 → 游戏日记 · 今日」卡片只保留日报，数据来自「游戏生涯」内嵌的拾光游记（gamewite.com）：自动同步当日 **游玩日记**（仅 PlayStation 端），列出每款游戏的封面、游玩时段与时长；顶部显示当日游玩时长、玩过的游戏、游玩时段、今日获得奖杯与今日白金，并附「今日玩了什么类型」（按时长占比）与「今日奖杯明细」。左右箭头可翻看往日，打开报告 / 回到 App 自动同步，不用手动更新（需在「游戏生涯」里登录拾光游记）。右上角「导出海报」按拾光游记游玩日记样式（日记头卡 + 16:10 封面 + PS 徽标 + 时段胶囊 + 时长胶囊 + 类型分布 + 今日奖杯计数与明细，奖杯等级用奖杯图形表示）绘成长图；导出前先弹出**海报预览**，确认合适后再点「保存到相册」（Pictures/PlatinumWishlist），只导出 PlayStation 端内容。

**发现页 · 同类推荐**
「发现」页顶部按「时长 · 类型 · 难度 · 喜欢的系列」综合推荐：口味画像来自已白金、待白金清单与 PSN 实际游玩时长（喜欢的系列按系列名归并、常玩类型按时长加权、时长与难度取清单均值），每条显示推荐理由与匹配标签，点击确认后加入清单。推荐池自动排除**已白金 / 已在清单 / 已在奖杯档案**的游戏，PS4/PS5 双版本与重制版按同名归一合并去重；评分对「已在 PSN 玩过但未白金」加分、对白金率低于 5% 的降权，同一系列最多展开 3 款；清单页不再放同类推荐。

**数据备份 / 恢复**
「我的 → 数据」支持把全部本地数据导出为 JSON 文件、从文件恢复；恢复前自动留存快照，可一键「撤销上次恢复」。

**B 站攻略视频**
游戏行操作新增「B 站找攻略视频」，按`游戏名 + 白金攻略`直接唤起 B 站 App 搜索；未安装 B 站时退回浏览器打开 B 站搜索页。

**检查更新**
「我的」页关于区可一键检查 GitHub 最新 Release：有新版本弹出更新说明，可直接打开 APK 下载或查看 Release 页面；已是最新则提示当前版本。

**白金目标**
一屏给出目标数、预计总时长、已玩时长、平均难度与完成度；已玩时长可点开看逐款明细。

**待白金清单**
按 全部 / PS5 / PS4 / 高难度 筛选。卡片直显封面、四色奖杯、完成度、预计时长、难度，支持添加、编辑、删除、排序。

**奖杯详情**
完整奖杯组，按已获得 / 未获得筛选，获得时间精确到分钟，可一键跳转 PSNINE 攻略页。已白与未白共用同一入口。
统计与进度走 PSN 官方接口（与 PS App 同源），**不必等 PSNINE 更新**；奖杯名按 `zh-Hans → zh-Hant → zh-CN → zh` 依次请求中文，全无中文时才回落英文。官方接口失败会显示原因与「重试」，不再静默回退到 PSNINE。

**游戏收藏柜**
底部独立标签页。待购 / 已入库 / 二手回血三种状态，竖向列表一屏可刷，记录平台、版本、区服、价格、日期。
顶部金额拆分：已入库总额、待购总额、二手回血总额、净投入（已入库−回血）；回血默认不计入收藏总额，只在净投入里抵扣。

**游戏生涯**
底部 dock「游戏生涯」标签页，App 内直接浏览 [拾光游记](https://www.gamewite.com/)，不跳浏览器。
对方站点带 `X-Frame-Options: SAMEORIGIN`，iframe 无法嵌入，因此改为原生层叠加独立 WebView，底部让出导航栏高度：首次点开才加载，切走不销毁，返回键先退站内上一页。

**PSN 同步**
填 PSN ID 同步 PSNINE 资料（等级、四色奖杯、完美数、完成率）；用 NPSSO 读取官方游玩时长与奖杯统计，同款记录按 titleId 去重后累加。PSN 改过名的可单独填 PSNINE ID（曾用名），两个 ID 互不影响。

**名称对齐**
简繁转换 + 英文名 + NPWR 编号 + 相似度匹配。匹配不上可手动绑定，显示语言不影响时长统计。

**工作日志**
记录启动、同步、渲染耗时与 JS 报错，可复制或导出 txt。加载超 9 秒会弹出诊断面板，不会只剩白屏。

---

## 安装

到 [Releases](../../releases) 下载最新的 `PlatinumWishlist-x.y.z-full.apk`。

首次安装需在系统设置里允许「安装未知来源应用」。

---

## 构建

不依赖 Gradle 和 Android Studio，用 SDK 原生命令手工打包。

### 依赖

| 组件 | 版本 | 用途 |
|---|---|---|
| JDK | 17 | javac / keytool / 运行 d8 |
| Android SDK build-tools | 34+ | aapt2、zipalign、apksigner、d8 |
| Android SDK platform | android-34 | 编译用 `android.jar` |
| Python | 3.x | 将 classes.dex 打入 APK |
| bash + unzip | — | 运行脚本 |

### 指定工具链

**方式一：便携包**
把 `jdkfast.zip`、`bt.zip`、`plat.zip` 放进 `tools/`，脚本自动解压。

**方式二：已装 SDK**

```bash
export JAVA_HOME=/path/to/jdk17
export ANDROID_BUILD_TOOLS=$ANDROID_HOME/build-tools/34.0.0
export ANDROID_PLATFORM=$ANDROID_HOME/platforms/android-34
```

**方式三：整体重定向**

```bash
export PLATINUM_TOOLS=/path/to/tools
```

### 打包

```bash
bash build/build.sh
# → dist/PlatinumWishlist-<versionName>-full.apk
```

版本号自动读取 `app/AndroidManifest.xml` 的 `versionName`。首次构建会生成调试签名 `build/debug.keystore`（密码 `android`，仅供本机安装，不可用于正式发布）。

---

## 架构

前端是一个 `index.html`，没有框架也没有构建步骤。需要联网时通过 `addJavascriptInterface` 暴露的桥调用 Java：

```
index.html (WebView)
      │  Android.games / platGames / trophies / psn / syncProfile …
      ▼
MainActivity (JS Bridge)  ──►  PSNINE 页面解析   游戏库 / 白金率 / 奖杯获得时间
                          └──►  PsnPlaytime      NPSSO → auth code → token → gamelist
      │  window.__onPlat / __onTrophies / __onPsn / __onAlias
      ▼
localStorage + SharedPreferences（不经过任何自有服务器）
```

几条关键实现：

- **已白金判定**：PSNINE 列表页 `text-platinum` 计数 ≥ 1，或 PSN 奖杯组 `earnedTrophies.platinum > 0`
- **时长**：只认 PSN 官方 `playDuration`（`PT228H56M33S` → 分钟）；PSNINE 的「总耗时」是首末游玩跨度，不作为已玩时长
- **奖杯获得状态**：奖杯页需带 `?psnid=` 才有获得标记，年份在 `<em tips="2026年">` 属性里
- **性能**：名称键预计算 + 哈希直取 + 相似度倒排候选，255 款已白金 × 1200 条 PSN 记录重建约 40 ms
- **游戏生涯叠层**：`MainActivity` 的根容器是 `FrameLayout`，本地页在下、gamewite 的 WebView 在上，`bottomMargin` 取前端传上来的 tabbar 高度（CSS px × dpr）。隐藏必须用 `INVISIBLE`：`GONE` 时 WebView 尺寸为 0，SPA 会按 0 宽渲染，再显示出来响应式布局就错位了

### 目录结构

```
app/
  AndroidManifest.xml        版本号、权限、Activity
  assets/www/index.html      全部前端（单文件）
  java/com/platinum/wishlist/
    MainActivity.java        WebView 容器与 JS Bridge
    PsnineGamesParser.java   PSNINE 游戏列表解析
    PsnineTrophies.java      奖杯页解析（含获得时间）
    PsnineUserParser.java    用户资料解析
    PsnineAlias.java         中英/简繁名称别名
    PsnPlaytime.java         PSN 官方时长
    PsnTrophies.java         PSN 官方奖杯定义与获得状态
    SyncActivity.java        PSN 登录 WebView 捕获 NPSSO
    LogProvider.java         日志导出 FileProvider
  res/                       图标与主题
build/
  build.sh                   构建脚本
  *.js / *.java / *.json     离线测试与 mock 数据
docs/                        应用说明（md / txt）
```

---

## 鸣谢

- **[拾光游记 · gamewite.com](https://www.gamewite.com/)** —— 底栏「游戏生涯」标签页内嵌的正是这个站点，**已获得 gamewite.com 作者授权**。站点的设计、内容、数据与后端全部由 **gamewite.com 的作者**独立开发与维护，本 App 只用一个 WebView 把它呈现出来，没有改写任何内容，也没有抓取或缓存它的数据。喜欢这个页面的话，请直接去给作者捧场。
- **PSNINE** —— 游戏资料、封面、奖杯攻略。应用只读取公开页面，并做了请求间隔节流。
- **PlayStation Network** —— 官方游玩时长与奖杯统计接口。

没有上面这些，这个 App 剩下不到一半的功能。

---

## 已知限制

| 限制 | 原因 |
|---|---|
| PS3 / PSV 游戏不计入已玩时长 | PSN 官方只对 PS4/PS5 提供秒级游玩记录 |
| 他人的游玩记录不计入 | 只统计当前 PSN 账号 |
| PSNINE 有请求频率限制 | 应用已做节流；单轮最多补 40 款英文名，再点同步继续 |
| 同款 PS4/PS5 双版本：数量算 2、时长算 1 | 统计口径不同，属预期行为 |
| 预计时长按奖杯数估算 | 可手动修正 |
| 补英文名单轮上限 40 款 | 防止触发 PSNINE 反爬，分多次同步补齐 |

---

## 免责声明

- 本项目为个人自用工具，仅供学习与技术交流
- 「游戏生涯」内嵌的页面版权归 gamewite.com 作者所有，本项目未获得其授权、未与其存在隶属关系；如作者有异议，可随时移除该入口
- 使用 NPSSO 读取 PSN 数据可能违反 PlayStation Network 服务条款，风险自负
- 抓取 PSNINE 数据请遵守对方条款，不要高频请求
- 游戏封面、奖杯图标等素材版权归各自权利人所有，本项目不做商业分发
- 因使用本工具导致的账号异常、数据丢失等后果，作者不承担责任

---

## English

A personal Android app for tracking PlayStation platinum trophy progress: wishlist, completed games, real playtime from PSN, and per-trophy unlock times. Data comes from PSNINE (public pages) and PlayStation Network (user-supplied NPSSO). Everything stays on-device; there is no backend. Built without Gradle — just `aapt2`, `javac`, `d8` and `apksigner`.

Unofficial project, not affiliated with Sony Interactive Entertainment.

## License

[MIT](LICENSE)
