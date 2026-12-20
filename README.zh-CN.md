<div align="center">

<img src="assets/icon.png" alt="XenoWeather" width="128" />

# XenoWeather

**太阳系非官方气象台** · 一个把天气预报做成异星旅行广告的娱乐 Web App

[![Release](https://img.shields.io/github/v/release/gebilaowang66662/XenoWeather?style=flat-square&color=6f3f15&label=release)](https://github.com/gebilaowang66662/XenoWeather/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Android-4a6fa5?style=flat-square)](https://github.com/gebilaowang66662/XenoWeather/releases)
[![Stations](https://img.shields.io/badge/stations-15-c08a4a?style=flat-square)](#观测站)
[![Stars](https://img.shields.io/github/stars/gebilaowang66662/XenoWeather?style=flat-square&color=d4a017)](https://github.com/gebilaowang66662/XenoWeather/stargazers)

[![Bilibili](https://img.shields.io/badge/Bilibili-00A1D6?style=flat-square&logo=bilibili&logoColor=white)](https://m.bilibili.com/space/13968192)
[![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/gebilaowang66662)
[![Releases](https://img.shields.io/badge/下载-Releases-2ea44f?style=flat-square&logo=github&logoColor=white)](https://github.com/gebilaowang66662/XenoWeather/releases)
[![Issues](https://img.shields.io/badge/反馈-Issues-8a63d2?style=flat-square)](https://github.com/gebilaowang66662/XenoWeather/issues)

**简体中文** · [English](README.md)

</div>

---

XenoWeather 用一屏沉浸式界面播报太阳系 **15 个天体观测站**的“实时天气”：太阳耀斑、金星硫酸雨、火星全球尘暴、木星大红斑、土卫二冰喷泉……天气、预警与观测时序都是 **100% 虚构的娱乐内容**；行星档案里的科普数据则来自 NASA。

## 界面

| 主页（手机） | 桌面 |
| --- | --- |
| ![手机主页](screenshots/mobile-390.png) | ![桌面主页](screenshots/desktop-1440.png) |

| 观测站 | 15 日预报 |
| --- | --- |
| ![观测站](screenshots/destinations-390.png) | ![15 日预报](screenshots/sheet-390.png) |

| 设置 | 行星档案 | 自定义观测站 |
| --- | --- | --- |
| ![设置](screenshots/settings-390.png) | ![行星档案](screenshots/science-390.png) | ![编辑器](screenshots/editor-390.png) |

更多截图见 `screenshots/`：`desktop-immersive.png`（悬浮标签）、`desktop-chart.png`（温度曲线）、`desktop-photo-final.png`（影像 + 环境光）。

## 运行

零依赖静态站点，直接打开 `index.html` 即可（`file://` 下也能运行）。

推荐用本地 HTTP，方便测试真实天气接口：

```powershell
python -m http.server 8123
# 打开 http://127.0.0.1:8123
```

## 观测站

| # | 天体 | 观测站 |
| --- | --- | --- |
| 01 | 太阳 | 光球层观测站 |
| 02 | 水星 | 卡洛里盆地 |
| 03 | 金星 | 麦克斯韦山脉 |
| 04 | 地球 | 太平洋观测站 |
| 05 | 月球 | 静海基地 |
| 06 | 火星 | 奥林帕斯山 |
| 07 | 木卫一 | 洛基火山口 |
| 08 | 木星 | 大红斑 |
| 09 | 木卫二 | 混沌地形 |
| 10 | 土星 | 环缝观测站 |
| 11 | 土卫六 | 克拉肯海 |
| 12 | 土卫二 | 南极虎纹 |
| 13 | 天王星 | 极区风暴眼 |
| 14 | 海王星 | 大黑斑 |
| 15 | 冥王星 | 斯普特尼克平原 |

> 编号与默认顺序一致，可在「选择观测站 → 排序」里改成自己习惯的顺序。

## 功能

- **15 个观测站**：太阳、八大行星、月球、木卫一、木卫二、土卫六、土卫二与冥王星。
- **默认顺序由内向外**：太阳 → 水星 → 金星 → 地球 → 月球 → 火星 → 木卫一 → 木星 → 木卫二 → 土星 → 土卫六 → 土卫二 → 天王星 → 海王星 → 冥王星。
- **观测站搜索**：按天体名、观测站名、英文名或坐标即时过滤。
- **拖动排序**：在「选择观测站」页面点「排序」，直接拖动卡片右下角手柄调整顺序（触屏与键盘方向键均可），完成后点「完成」，顺序同步到主页圆点、左右按钮与滑动手势；可一键恢复默认。
- **自定义观测站**：星球块形式展示，右下角可直接编辑；底部虚线块用于新建；「管理」进入批量删除；可自定义天空色、地平线色与强调色，天气图标、粒子效果、地表类型、天际行星都可选；固定站点不可删除。
- **AI 填数据**：自定义观测站编辑器里点「AI 填数据」会复制一份字段说明与示例 JSON，发给任意 AI，把返回的 JSON 粘贴回去点「填入」即可自动填表。
- **行星档案**：每个天体都有科普数据页，列出直径、质量、表面重力、轨道周期、温度、大气成分等，并标注数据来源。
- **列表 / 曲线切换**：「接下来」面板可在逐日列表与 7 日温度曲线之间淡入淡出切换。
- **开屏页**：启动时显示约 1 秒的品牌动画，之后自动淡出。
- **地球真实天气**：支持 Open-Meteo（免 Key）、和风天气、彩云天气、OpenWeatherMap 四种提供商，按城市或当前位置显示实况与多日预报；设置按钮只在地球页面出现，状态显示为「同步中 / 在线 / 离线 · 提供商」。
- **完整天气类型**：晴、多云、阴、毛毛雨、小雨、中雨、大雨、阵雨、雷阵雨、冰雹、冻雨、雨夹雪、小雪、暴风雪、雾、大风、龙卷风、霜冻等。
- **天气与场景同步**：每种天气有独立天空配色，且**白天与夜间各有一套**；云量、降雨、降雪、雷暴、雾、冰雹分别对应不同粒子效果。
- **GPU 场景**：天空、太阳与云层由一个全屏着色器绘制；切换观测站时太阳以 600ms 平滑移动到新位置（1.0.9 的行为）。
- **行星影像 + 环境光**：每个观测站可选照片/视频作为背景，边缘颜色向外扩散成环境光。扩散算法对齐 youtube-ambilight 插件：`spread` 0–400、逐层步长 `edge/100`、`扩散淡出起点 / 曲线` 可调、光晕淡出在窗口之外完成；使用 WebGL 渲染，关闭 GPU 时回退到 DOM 叠层。
- **内置示例图片**：23 张 NASA/JPL 公有领域示例图，选择条里可直接用，点 × 删除后底部会出现「恢复示例」。
- **视频缓存**：网络视频下载后本地播放，缓存目录随软件走（桌面为 exe 同级 `media-cache/`，安卓为应用私有 `files/video-cache/`），设置里可查看占用、打开文件夹、清理未使用；删除记录时一并删除缓存文件。
- **声音**：默认关闭；打开后可调音量（桌面调元素音量，安卓直接调系统媒体音量）。
- **设置面板**：右上角齿轮常驻，分为「天气数据 / 语言 / 赞助 / 关于」四页；赞助页内嵌微信 / 支付宝 / 闲鱼收款码，并注明赞助可提前体验一个版本。
- **右键菜单**：输入框右键提供剪切、复制、粘贴、全选；选中文字时可右键复制。
- **界面语言**：简体中文与 English 即时切换。
- **三套温度单位**：°C / °F / K，全站同步换算。
- **响应式**：320 / 390 / 576 手机宽度与 1440 桌面双栏均通过验证。
- **可访问性**：原生 `<dialog>`、键盘操作、焦点样式、`prefers-reduced-motion`。

## 真实天气（地球）

设置入口：右上角齿轮（**只在地球观测站显示**）→ 打开开关 → 选择提供商 → 搜索城市或使用我的位置。

| 提供商 | 需要 Key | 预报天数 | 说明 |
| --- | --- | --- | --- |
| Open-Meteo | 否 | 16 天 | 免费开放，全球覆盖 |
| 和风天气 QWeather | 是 | 15 天（可回退 7/3 天） | 国内更准；需 API Key 与专属 API Host。只用免费的「天气预报」接口（实时 + 逐日），不调用付费服务 |
| 彩云天气 Caiyun | 是 | 15 天 | 国内分钟级降水。**彩云接口不返回 CORS 头，浏览器直连会被拦截**，需要在设置里填写自己的代理地址；安卓版可用原生代理 |
| OpenWeatherMap | 是 | 5 天 | 注册即得免费 Key。官方域名 `api.openweathermap.org`；`cn-api.*` 并非官方，填错会自动回退官方域名 |

补充：

- 和风天气若 15 天接口无权限，会自动依次回退 7 天、3 天，不会整页离线
- 请求失败会给出可读原因：Key 无效（401）、无权限/付费（403）、请求过频（429）、CORS 拦截等
- 代理地址支持模板，例如 `https://你的代理/?url={url}`，`{url}` 会被替换成编码后的原始请求地址
- 城市检索统一走 Open-Meteo Geocoding，取到经纬度后交给所选提供商
- 城市搜索支持中文、拼音与英文；只打一个字（例如「上」）也会先从内置城市表给出预览
- 内置城市表在 `js/cities.js`（约 110 个常用城市，含拼音），断网时也能先选城市
- 每个提供商的 Key / Host 单独保存在本机，切换提供商不会丢
- 观测站标题会变成「地球 · 上海前哨」这类真实地名 + 科幻后缀
- 状态徽标：**同步中 / 在线 / 离线 · 提供商**

注意：`file://` 或安卓 WebView 下浏览器不给定位权限，请用城市搜索；`https` / `localhost` 下可直接定位。

真实天气生效时，场景会跟随天气切换，每种天气有独立的白天与夜间配色：

| 天气 | 天空与云层 | 空气效果 |
| --- | --- | --- |
| 晴 | 亮蓝渐变、太阳强光、云量很低 | 无 |
| 局部多云 | 蓝灰渐变、少量云 | 轻微白雾 |
| 阴 | 灰蓝、云层加密 | 灰色薄幕 |
| 雨 | 暗蓝灰、云层压暗 | 雨幕 + 雨滴粒子 |
| 雷暴 | 深紫黑、云层最暗 | 雷雨幕 + 闪电 |
| 雪 | 冷灰蓝、云层发白 | 雪幕 + 雪花 |
| 雾 | 灰白、云层柔化 | 浓白雾层 |
| 霾/沙尘 | 黄褐渐变 | 暖色沙幕 |
| 大风 | 青灰渐变 | 青绿薄幕 |

所有背景均由 CSS 渐变与 Canvas / WebGL 生成，不依赖外部图片。

## 科普数据来源

- [NASA NSSDCA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)
- [NASA NSSDCA Sun Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html)
- 土卫六、木卫二、木卫一、土卫二采用 NASA / JPL 公布的物理参数

行星档案是事实数据；观测站页面上的天气、预警与时序仍是虚构娱乐。

## 桌面版（Electron）

网页文件保持原样，Electron 只是外层容器：

```text
XenoWeather/
├─ index.html / css / js      ← 网页版与桌面版共用
├─ electron/
│  ├─ main.js                 ← 窗口、原生请求、视频缓存
│  └─ preload.js              ← 暴露 window.xenoFetch / window.xenoDesktop
├─ package.json               ← 启动与打包脚本
└─ dist/win-unpacked/         ← 打包输出
```

开发运行（不打包，改网页后窗口自动刷新）：

```powershell
cd XenoWeather
electron .
```

打包成桌面目录 / 绿色版：

```powershell
npm run dist:dir   # 输出 dist\win-unpacked\XenoWeather.exe
npm run dist       # 输出 dist\XenoWeather-<版本>-win-x64.zip
```

说明：

- 窗口采用无边框沉浸式设计：顶栏可拖动，右侧有最小化 / 最大化 / 关闭按钮
- 温度 / 观测站 / 设置三个按钮默认是图标圆框，悬浮或键盘聚焦时展开成胶囊并显示名字
- 桌面版通过主进程发请求，**不受 CORS 限制**，彩云天气不需要代理字段
- 视频缓存在 exe 同级的 `media-cache/`，整个文件夹拷走即可带走缓存
- exe 未做代码签名，首次运行 Windows 会提示「无法验证发布者」，点「更多信息 → 仍要运行」

## 结构

```text
.
├─ index.html                 # 页面骨架与全部 dialog
├─ css/styles.css             # 主题变量、玻璃拟态、场景与动效
├─ css/console.css            # 顶栏、搜索、排序、设置、编辑器、档案
├─ css/portraits.css          # 行星影像与环境光
├─ css/custom.css             # 自定义观测站星球块
├─ js/data.js                 # 原始观测站数据
├─ js/bodies.js               # 其余天体 + 主题色推导
├─ js/science.js              # 15 份科普数据
├─ js/store.js                # 排序 / 自定义站 / 设置的本地持久化
├─ js/i18n*.js                # 中英文界面与场景文案
├─ js/cities.js               # 内置城市表（中文 / 拼音）
├─ js/weather.js              # 多提供商天气接口
├─ js/sky.js                  # Canvas 星空、粒子与闪电
├─ js/scenewgl.js             # GPU 天空 / 太阳 / 云层
├─ js/portraits.js            # 行星影像、环境光、视频缓存
├─ js/washgl.js               # 环境光的 WebGL 通过着色器
├─ js/presets.js              # 内置示例图片清单
├─ js/viewport.js             # 可视高度与键盘适配
├─ js/station-editor.js       # 自定义观测站管理（含 AI 填数据）
├─ js/settings.js             # 真实天气设置
├─ js/app.js                  # 主界面、预报模型与交互
├─ electron/                  # 桌面壳：窗口 + 原生请求 + 视频缓存
├─ assets/
│  ├─ photos/                 # 15 张内置行星照片
│  ├─ presets/                # 23 张可删除的示例图片
│  ├─ sponsor/                # 微信 / 支付宝 / 闲鱼收款码
│  └─ icon.png
├─ android-build/             # Android WebView 壳
└─ screenshots/
```

## 自定义观测站

新建时填写天体名、观测站名、温度与天气描述即可；其余字段留空会使用默认值。颜色用于推导整套天空、云层、山脊与强调色。自定义站点保存在本机 `localStorage`，不上传、不联网。

## iOS

用 Xcode 打开 [iOS 工程](ios-build/XenoWeather.xcodeproj)，选择 iPhone 或 iPad 模拟器，按 **⌘R** 运行。最低支持 iOS 16。SwiftUI 和 WKWebView 直接复用仓库根目录的网页资源，无需手动复制。详见 [构建与测试说明](ios-build/README.md)。

## Android

`android-build/` 是 Android WebView 壳：`MainActivity` 负责窗口、状态栏、定位桥、视频缓存与 `appassets.androidplatform.net` 下的网页加载，网页文件与桌面版共用。

可直接安装的 APK 见 [Releases](https://github.com/gebilaowang66662/XenoWeather/releases)（versionCode 98 / versionName 1.10.55，minSdk 24 / targetSdk 36）。

重新打包（无需 Gradle，使用本机 Android SDK 的 `aapt2` / `d8` / `zipalign` / `apksigner`）：

```powershell
powershell -ExecutionPolicy Bypass -File android-build\build-apk.ps1
# 可用 -SdkPath 指定 SDK 位置
```

安装：把 APK 传到手机后点击安装，需允许「安装未知来源应用」。安卓端已知限制：`file://` 下 WebView 不提供定位权限，请用城市搜索；彩云天气在 WebView 里没有 CORS 头，需要填写代理地址。

<details>
<summary>☕ 赞助这个项目</summary>

**赞助可提前体验一个版本，历史版本可在 GitHub 上下载。**

<p align="center">
  <img src="assets/sponsor/wechat.png" alt="微信赞赏" width="200" />
  <img src="assets/sponsor/alipay.png" alt="支付宝赞赏" width="200" />
  <img src="assets/sponsor/xianyu.png" alt="闲鱼赞赏" width="200" />
</p>

<p align="center">微信 · 支付宝 · 闲鱼</p>

> 闲鱼：这是我的闲鱼号，快来看看吧～
> <https://m.tb.cn/h.jHyrIWV?tk=xeyv6PpPonN>

</details>

---

**XENO-7 大气模拟器** · 所有天气仅供娱乐。

