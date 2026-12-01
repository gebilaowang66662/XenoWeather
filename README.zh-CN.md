[简体中文](https://github.com/gebilaowang66662/XenoWeather/blob/main/README.zh-CN.md)
[English](https://github.com/gebilaowang66662/XenoWeather/blob/main/README.md)

------------------------------------------------------------------------------------------

# XenoWeather

> 太阳系非官方气象台 · 一个把天气预报做成异星旅行广告的娱乐 Web App。

XenoWeather 用一屏沉浸式界面播报太阳系 **15 个天体观测站**的“实时天气”：太阳耀斑、金星硫酸雨、火星全球尘暴、木星大红斑、土卫二冰喷泉……天气、预警与观测时序都是 **100% 虚构的娱乐内容**，除了地球；行星档案里的科普数据则来自 NASA。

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

更多截图见 `screenshots/`：`desktop-immersive.png`（悬浮标签）、`desktop-chart.png`（温度曲线）。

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
- 城市搜索支持中文、拼音与英文；只打一个字（例如「上」）也会先从内置城市表给出预览，因为 Open-Meteo 需要两个字符才会返回结果
- 内置城市表在 `js/cities.js`（约 110 个常用城市，含拼音），断网时也能先选城市
- 每个提供商的 Key / Host 单独保存在本机，切换提供商不会丢
- 观测站标题会变成「地球 · 上海前哨」这类真实地名 + 科幻后缀
- 状态徽标：**同步中 / 在线 / 离线 · 提供商**
- Open-Meteo 署名：**Weather data © Open-Meteo.com, CC BY 4.0**

注意：`file://` 或安卓 WebView 下浏览器不给定位权限，请用城市搜索；`https` / `localhost` 下可直接定位。

真实天气生效时，场景会跟随天气切换，每种天气有独立背景：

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

白天与夜间各有一套配色；所有背景均由 CSS 渐变与 Canvas 生成，不依赖外部图片。

## 科普数据来源

- [NASA NSSDCA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)（2026-11-13 更新）
- [NASA NSSDCA Sun Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html)（2024-05-09 更新）
- 土卫六、木卫二、木卫一、土卫二采用 NASA / JPL 公布的物理参数

行星档案是事实数据；观测站页面上的天气、预警与时序仍是虚构娱乐。

## 桌面版（Electron）

网页文件保持原样，Electron 只是外层容器：

```text
XenoWeather/
├─ index.html / css / js      ← 网页版与桌面版共用
├─ electron/
│  ├─ main.js                 ← 窗口、原生请求、自动刷新
│  └─ preload.js              ← 暴露 window.xenoFetch
├─ package.json               ← 启动与打包脚本
└─ dist/win-unpacked/         ← 打包输出
```

开发运行（不打包，改网页后窗口自动刷新）：

```powershell
cd XenoWeather
electron .
```

打包成桌面目录：

```powershell
npm run dist:dir
# 输出：dist\win-unpacked\XenoWeather.exe
```

打包成免安装绿色版（推荐）：

```powershell
npm run dist
# 输出：dist\XenoWeather-1.0.0-win-x64.zip
# 解压后双击 XenoWeather\XenoWeather.exe
```

可选的单文件便携版（NSIS 自解压 stub，个别机器 / 杀毒软件会报 `NSIS Error`）：

```powershell
npm run dist:portable
# 输出：dist\XenoWeather-1.0.0-portable.exe
```

说明：

- 窗口采用无边框沉浸式设计：顶栏可拖动，右侧有最小化 / 最大化 / 关闭按钮
- 设置按钮固定在顶栏最右侧并常驻显示
- 温度 / 观测站 / 设置三个按钮默认是图标圆框（桌面 48、手机 44、小屏 38），悬浮或键盘聚焦时展开成胶囊并显示名字；温度显示「摄氏 °C / 华氏 °F / 开尔文 K」
- 用户数据目录按 `%APPDATA%\\XenoWeather` → 临时目录 → exe 同级 `XenoWeatherData` 依次回退，避免配置目录不可写时无法启动
- 桌面版通过主进程发请求，**不受 CORS 限制**，彩云天气不需要代理字段
- 域名白名单：Open-Meteo、和风天气、彩云、OpenWeatherMap
- 网页版行为不变：浏览器打开仍是 fetch + 代理兜底
- 当前打包跳过 exe 图标/资源编辑（`signAndEditExecutable: false`），所以图标是 Electron 默认的；需要自定义图标时可再开启
- exe 未做代码签名，首次运行 Windows 会提示「无法验证发布者」，点「更多信息 → 仍要运行」；若仍被拦截，右键 exe → 属性 → 勾选「解除锁定」
- 单文件便携版会把 375 MB 程序先解压到 `%TEMP%`，杀毒实时扫描或磁盘紧张时可能弹出 `NSIS Error`，此时请改用绿色版 zip
- 安卓版继续用同一份网页文件，改动后重新拷贝并打 APK 即可

## 结构

```text
.
├─ index.html                 # 页面骨架与全部 dialog
├─ css/styles.css             # 主题变量、玻璃拟态、场景与动效
├─ css/console.css            # 顶栏、搜索、排序、设置、编辑器、档案、滚动条
├─ css/custom.css             # 自定义观测站星球块
├─ js/data.js                 # 原始 8 个观测站
├─ js/bodies.js               # 新增 7 个天体 + 主题色推导
├─ js/science.js              # 15 份科普数据
├─ js/store.js                # 排序 / 自定义站 / 设置的本地持久化
├─ js/i18n.js                 # 中英文界面文案
├─ js/cities.js               # 内置城市表（中文 / 拼音，供搜索预览）
├─ js/weather.js              # 多提供商天气接口
├─ js/sky.js                  # Canvas 星空、粒子与闪电
├─ js/station-editor.js       # 自定义观测站管理
├─ js/settings.js             # 真实天气设置
├─ js/app.js                  # 主界面、预报模型与交互
├─ electron/                  # 桌面壳：窗口 + 原生请求 + 自动刷新
├─ package.json               # Electron 启动与打包配置
├─ dist/                      # 打包输出（构建后生成）
│  ├─ win-unpacked/XenoWeather.exe
│  ├─ XenoWeather-1.0.0-android.apk       # 安卓安装包
│  ├─ XenoWeather-1.0.0-win-x64.zip       # 绿色版，解压即用
│  └─ XenoWeather-1.0.0-source.zip
├─ assets/favicon.svg
├─ assets/sponsor/            # 微信 / 支付宝收款码
├─ assets/icon.png            # 桌面图标源文件
├─ android-build/             # Android WebView 壳，assets/ 与网页同步
└─ screenshots/
```

## 自定义观测站

新建时填写天体名、观测站名、温度与天气描述即可；其余字段留空会使用默认值。颜色用于推导整套天空、云层、山脊与强调色。自定义站点保存在本机 `localStorage`，不上传、不联网。

## Android

`android-build/` 是 Android WebView 壳：`MainActivity` 只做窗口、状态栏与 `file:///android_asset/index.html` 的加载，网页文件与桌面版共用。


重新打包（无需 Gradle，使用本机 Android SDK 的 `aapt2` / `d8` / `zipalign` / `apksigner`）：

```powershell
powershell -ExecutionPolicy Bypass -File android-build\build-apk.ps1
# 可用 -SdkPath 指定 SDK 位置（默认 E:\(F)GE REN XIB XI\code\AndroidSDK）
```

脚本会同步网页资源 → aapt2 编译/链接 → javac → d8 → 合并 classes.dex → zipalign → 用 `android-build/xenoweather.keystore`（口令 `xenoweather`）签名，并把产物复制到 `dist/`。

> 打包依赖 7-Zip（依次查找 7z.exe、7za.exe、C:\Program Files\7-Zip、electron-builder 缓存）。aapt2 在 Windows 上会把 assets 写成反斜杠路径，脚本改用 7-Zip 追加 assets 与 classes.dex，并保持 resources.arsc 未压缩存储；否则 targetSdk 30+ 会报 INSTALL_PARSE_FAILED 或资源 404。

---

## 赞助

喂大肥鱼

<img width="300" height="500" alt="mm_facetoface_collect_qrcode_1795942018409" src="https://github.com/user-attachments/assets/a1f564c9-2232-47dd-8865-e04ac8574c99" />
<img width="300" height="400" alt="1795942041736" src="https://github.com/user-attachments/assets/a95a9c97-35e6-4191-b59d-94fe4b30bccc" />


**XENO-7 大气模拟器** · 所有天气仅供娱乐。
