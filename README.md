# 白金鹅 Platinum Wishlist

一个自用的 PSN 白金进度管理 App（Android 7.0+）。把想白的游戏排成清单，把已白的游戏和真实游玩时长算清楚。

> 非官方应用，与 Sony Interactive Entertainment、PlayStation、PSNINE 无任何关联。

<p align="center">
  <img src="docs/screenshots/home.png" width="300" alt="主页">
  <img src="docs/screenshots/log.png" width="300" alt="工作日志">
</p>

## 功能

- **我的白金目标**：目标数、预计总时长、已玩时长、平均难度、完成度一屏统计；已玩时长可点开看逐款明细
- **待白金清单**：按 全部 / PS5 / PS4 / 高难度 筛选，卡片直显封面、四色奖杯、完成度、预计时长、难度；支持添加、编辑、删除、排序
- **已白金**：PSNINE 与 PSN 双源合并识别，同名 / 同 pid / 同 titleId 三重去重；卡片可点进奖杯详情
- **奖杯详情**：全奖杯组，按已获得 / 未获得筛选，获得时间精确到分钟，可跳转 PSNINE 攻略页
- **PSN 同步**：填 PSN ID 同步 PSNINE 资料；用 NPSSO 读取官方游玩时长与最近游玩列表，同款 PS4/PS5 记录按 titleId 去重后累加
- **发现游戏**：实时搜索 PSNINE 游戏库，自动带出封面、白金率、奖杯数；按系列与难度给出推荐
- **名称对齐**：简繁转换 + 英文名 + NPWR 编号 + 相似度匹配，匹配不上可手动绑定
- **工作日志**：记录启动、同步、渲染耗时与报错，可复制 / 导出 txt，用于定位白屏与卡顿

完整功能说明见 [docs/应用说明.md](docs/应用说明.md)。

## 安装

到 [Releases](../../releases) 下载最新的 `PlatinumWishlist-x.y.z-full.apk` 安装。
首次安装需在系统设置里允许「安装未知来源应用」。

包体约 1.1 MB 属正常：不含 so 库和本地图片，全部是代码与自适应图标。

## 构建

项目不依赖 Gradle 和 Android Studio，用 `aapt2 + javac + d8 + apksigner` 手工打包。

### 依赖

| 组件 | 版本 | 用途 |
|---|---|---|
| JDK | 17 | javac / keytool / 运行 d8 |
| Android SDK build-tools | 34+ | aapt2、zipalign、apksigner、d8 |
| Android SDK platform | android-34 | 编译用 `android.jar` |
| Python | 3.x | 把 classes.dex 塞进 APK |
| unzip / bash | — | 脚本运行 |

### 提供工具链的三种方式

1. **便携包（推荐）**：把 `jdkfast.zip`、`bt.zip`、`plat.zip` 放到 `tools/` 下，脚本会自动解压
2. **已装 SDK**：直接用环境变量指向本地目录

```bash
export JAVA_HOME=/path/to/jdk17
export ANDROID_BUILD_TOOLS=/path/to/android-sdk/build-tools/34.0.0
export ANDROID_PLATFORM=/path/to/android-sdk/platforms/android-34
```

3. **整体重定向**：`export PLATINUM_TOOLS=/path/to/tools`

### 打包

```bash
bash build/build.sh
# 输出 dist/PlatinumWishlist-<versionName>-full.apk
```

版本号取自 `app/AndroidManifest.xml` 的 `versionName`，无需改脚本。
首次构建会自动生成调试签名 `build/debug.keystore`（密码固定 `android`，仅供本地安装，不可用于正式发布）。

## 目录结构

```
app/
  AndroidManifest.xml        清单：版本号、权限、Activity
  assets/www/index.html      全部前端（单文件，无框架无构建）
  java/com/platinum/wishlist/
    MainActivity.java        WebView 容器与 JS Bridge
    PsnineGamesParser.java   PSNINE 游戏列表解析
    PsnineTrophies.java      PSNINE 奖杯页解析（含获得时间）
    PsnineUserParser.java    PSNINE 用户资料解析
    PsnPlaytime.java         PSN 官方时长（NPSSO 链路）
    SyncActivity.java        PSN 登录 WebView 捕获 NPSSO
    LogProvider.java         日志导出用的 FileProvider
  res/                       图标与主题
build/
  build.sh                   构建脚本
  *.js / *.java / *.json     离线测试与 mock 数据
docs/                        应用说明（md / txt）
```

## 工作原理

- 前端是单个 `index.html`，通过 `Android.addJavascriptInterface` 暴露的桥调用 Java 抓取网络数据
- 游戏库、白金率、奖杯获取时间来自 **PSNINE** 网页解析
- 游玩时长、奖杯进度来自 **PSN 官方接口**（NPSSO → auth code → access token → gamelist）
- 全部数据存本地 `localStorage` / `SharedPreferences`，不经过任何自有服务器

## 免责声明

- 本项目为个人自用工具，仅供学习与技术交流，**不是** PlayStation 官方应用
- 使用 PSN 账号凭据（NPSSO）读取数据可能违反 PlayStation Network 服务条款，风险自负
- 抓取 PSNINE 数据请遵守对方网站条款，不要高频请求
- 游戏封面、奖杯图标等素材版权归各自权利人所有，本项目不做商业分发
- 因使用本工具导致的账号异常、数据丢失等后果，作者不承担责任

## License

[MIT](LICENSE)
