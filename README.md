# 白金鹅 · Platinum Wishlist

> PSN 白金进度管理 App。把想白的游戏排成清单，把已白的和真实游玩时长算清楚。

<p align="center">
  <img src="docs/screenshots/home.png" width="280" alt="主页：目标统计、已白金、待白金清单">
  <img src="docs/screenshots/log.png" width="280" alt="工作日志：启动、同步、渲染耗时与报错">
</p>

|  |  |
|---|---|
| 版本 | 1.9.4 (versionCode 22) |
| 平台 | Android 7.0+（minSdk 24，targetSdk 34） |
| 包体 | 1.1 MB（无 so 库、无本地图片） |
| 构建 | 无 Gradle：aapt2 + javac + d8 + apksigner |
| 数据 | 全部本地存储，无自有服务器 |

非官方应用，与 Sony Interactive Entertainment、PlayStation、PSNINE 均无关联。

---

## 功能

**白金目标**
一屏给出目标数、预计总时长、已玩时长、平均难度与完成度；已玩时长可点开看逐款明细。

**待白金清单**
按 全部 / PS5 / PS4 / 高难度 筛选。卡片直显封面、四色奖杯、完成度、预计时长、难度，支持添加、编辑、删除、排序。

**已白金**
PSNINE 与 PSN 双源合并识别，同名 / 同 pid / 同 titleId 三重去重，避免同款 PS4/PS5 双版本被重复计数。

**奖杯详情**
完整奖杯组，按已获得 / 未获得筛选，获得时间精确到分钟，可一键跳转 PSNINE 攻略页。已白与未白共用同一入口。

**PSN 同步**
填 PSN ID 同步 PSNINE 资料（等级、四色奖杯、完美数、完成率）；用 NPSSO 读取官方游玩时长与最近游玩，同款记录按 titleId 去重后累加。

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
    SyncActivity.java        PSN 登录 WebView 捕获 NPSSO
    LogProvider.java         日志导出 FileProvider
  res/                       图标与主题
build/
  build.sh                   构建脚本
  *.js / *.java / *.json     离线测试与 mock 数据
docs/                        应用说明（md / txt）
```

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
