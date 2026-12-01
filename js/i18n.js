/* XenoWeather — lightweight UI localisation.
   Only interface chrome is translated; astronomical content and weather
   descriptions stay in their source language for now. */

(function () {
  'use strict';

  const DICT = {
    zh: {
      'brand.tagline': '太阳系非官方气象台',
      'nav.observatory': '观测站',
      'nav.settings': '设置',
      'nav.unit': '温度',
      'common.cancel': '取消',
      'panel.next': '接下来',
      'panel.openSheet': '15 日预报',
      'panel.list': '列表',
      'panel.chart': '曲线',
      'panel.cta': '查看近 15 日天气',
      'fact.label': '异星观测笔记',
      'fact.dossier': '行星档案',
      'obs.title': '选择观测站',
      'obs.intro': '十五个太阳系天体，十五种完全虚构的天气。',
      'obs.search': '搜索天体、观测站或英文名',
      'obs.sort': '排序',
      'obs.done': '完成',
      'obs.sortHint': '拖动卡片右下角的手柄调整顺序',
      'obs.reset': '恢复默认',
      'obs.customTitle': '自定义观测站',
      'obs.customTag': '自定义',
      'obs.new': '＋ 新建',
      'custom.edit': '编辑',
      'custom.delete': '删除',
      'custom.empty': '还没有自定义观测站，点「＋」创建一个自己的星球。',
      'custom.count': '已创建 {n} 个自定义观测站，只有它们可以删除。',
      'custom.manage': '管理',
      'custom.selectAll': '全选',
      'custom.delete': '删除',
      'custom.confirmDelete': '再点一次确认删除',
      'custom.manageHint': '选择要删除的自定义观测站，点「删除」批量移除。',
      'sheet.title': '未来 15 天',
      'settings.title': '设置',
      'settings.intro': '天气数据、语言与关于。',
      'settings.tabData': '天气数据',
      'settings.tabLanguage': '语言',
      'settings.tabSponsor': '赞助',
      'settings.tabAbout': '关于',
      'settings.realTitle': '地球使用真实天气',
      'settings.realHint': '数据来自天气服务提供商，未配置 Key 时使用 Open-Meteo 免费接口',
      'settings.locationTitle': '观测位置',
      'settings.useMyLocation': '使用我的位置',
      'settings.providerTitle': '数据提供商',
      'settings.providerLabel': '选择提供商',
      'settings.refresh': '立即刷新',
      'settings.languageTitle': '界面语言',
      'settings.languageLabel': '选择语言',
      'settings.languageNote': '界面文案会立即切换；天体名称与天气描述暂时保留中文。',
      'settings.sponsorTitle': '赞助支持',
      'settings.sponsorIntro': 'XenoWeather 是免费的娱乐小工具。如果它让你会心一笑，欢迎请作者喝杯咖啡。',
      'settings.sponsorWechat': '微信支付',
      'settings.sponsorAlipay': '支付宝',
      'settings.sponsorScan': '扫码随意赞助',
      'settings.sponsorNote': '赞助完全自愿，不解锁任何功能，也不影响后续更新。',
      'settings.openWechat': '打开微信打赏',
      'settings.openAlipay': '打开支付宝打赏',
      'about.tagline': '太阳系非官方气象台',
      'about.version': '版本',
      'about.text': 'XenoWeather 是一个虚构的太阳系天气体验：15 个观测站、多种天气场景、可自定义星球，以及接入真实天气的地球观测站。',
      'about.disclaimer': '所有虚构天气、预警与观测时序仅供娱乐，请勿用于星际航行。',
      'about.bilibili': '哔哩哔哩',
      'about.github': 'GitHub',
      'about.douyin': '抖音',
      'toast.orderSaved': '顺序已保存',
      'toast.reset': '已恢复默认排序',
      'toast.stationsUpdated': '观测站已更新',
      'toast.realFailed': '真实天气失败：{reason}',
      'live.sim': '模拟实况',
      'live.real': '真实实况',
      'splash.sub': '太阳系非官方气象台',
      'nav.home': 'XenoWeather 首页',
      'hero.station': '观测站',
      'hero.high': '最高',
      'hero.low': '最低',
      'hero.local': '当地',
      'chip.pressure': '气压',
      'chip.wind': '风速',
      'chip.visibility': '能见度',
      'nav.next': '下一站',
      'nav.prevAria': '上一个观测站',
      'nav.nextAria': '下一个观测站',
      'panel.foot': 'XENO-7 模拟数据 · 100% 虚构',
      'panel.footReal': '真实数据 · {provider}',
      'sheet.realNote': '地球的温度、风与降水来自 {provider}；其余文案仍为虚构娱乐。',
      'unit.c': '摄氏 °C',
      'unit.f': '华氏 °F',
      'unit.k': '开尔文',
      'panel.viewsAria': '切换预报视图',
      'obs.empty': '没有匹配的观测站，换个关键词试试。',
      'obs.foot': '提示：键盘 ← → 或左右滑动切换观测站；排序结果会同步到主页面的切换顺序。',
      'obs.customHint': '固定观测站不可删除，自定义观测站可随时编辑或删除。',
      'obs.closeAria': '关闭观测站列表',
      'obs.searchAria': '搜索观测站',
      'obs.clearAria': '清空搜索',
      'science.title': '行星档案',
      'science.closeAria': '关闭行星档案',
      'editor.title': '新建观测站',
      'editor.intro': '自定义观测站保存在本机，不需要联网。',
      'editor.closeAria': '关闭编辑器',
      'editor.planet': '天体名称',
      'editor.site': '观测站名称',
      'editor.planetEn': '英文名',
      'editor.coords': '坐标',
      'editor.temp': '当前温度 °C',
      'editor.high': '最高温度 °C',
      'editor.low': '最低温度 °C',
      'editor.condition': '天气描述',
      'editor.icon': '天气图标',
      'editor.pressure': '气压',
      'editor.wind': '风速',
      'editor.visibility': '能见度',
      'editor.gravity': '重力',
      'editor.fact': '观测笔记',
      'editor.theme': '氛围色',
      'editor.colorTop': '天空顶部',
      'editor.colorMid': '天空中段',
      'editor.colorHorizon': '地平线',
      'editor.colorAccent': '强调色',
      'editor.effect': '粒子效果',
      'editor.terrain': '地表',
      'editor.orb': '天际行星',
      'editor.atmosphere': '大气成分',
      'editor.atmosphereHint': '可选，逗号分隔',
      'editor.delete': '删除观测站',
      'editor.save': '保存',
      'settings.locationEmpty': '尚未设置，地球将显示虚构的太平洋观测站数据。',
      'settings.cityPlaceholder': '搜索城市，例如：上海',
      'settings.cityHint': '在手机上使用「我的位置」需要授予定位权限；浏览器需在 https 或 localhost 下才能定位。',
      'settings.keyPlaceholder': '粘贴官网生成的 Key',
      'settings.hostPlaceholder': '例如 abcd.re.qweatherapi.com',
      'settings.proxyPlaceholder': 'https://你的代理/?url={url}',
      'settings.closeAria': '关闭设置',
      'settings.tabsAria': '设置分类',
      'sheet.closeAria': '关闭 15 日预报',
      'sheet.chart': '温度轨迹',
      'sheet.legendHigh': '最高',
      'sheet.legendLow': '最低',
      'sheet.daily': '逐日预报',
      'sheet.note': 'XENO-7 大气模拟器生成 · 所有天气、预警与观测数据均为虚构娱乐，请勿用于星际航行。',
      'day.today': '今天',
      'day.tomorrow': '明天',
      'day.mon': '周一',
      'day.tue': '周二',
      'day.wed': '周三',
      'day.thu': '周四',
      'day.fri': '周五',
      'day.sat': '周六',
      'day.sun': '周日',
    },
    en: {
      'brand.tagline': 'UNOFFICIAL SOLAR SYSTEM WEATHER',
      'nav.observatory': 'Observatories',
      'nav.settings': 'Settings',
      'nav.unit': 'Temperature',
      'common.cancel': 'Cancel',
      'panel.next': 'Next up',
      'panel.openSheet': '15-day forecast',
      'panel.list': 'List',
      'panel.chart': 'Chart',
      'panel.cta': 'View the 15-day outlook',
      'fact.label': 'FIELD NOTE',
      'fact.dossier': 'Planet dossier',
      'obs.title': 'Select observatory',
      'obs.intro': 'Fifteen solar-system destinations, fifteen fictional weather systems.',
      'obs.search': 'Search planet, station or English name',
      'obs.sort': 'Sort',
      'obs.done': 'Done',
      'obs.sortHint': 'Drag the handle at the corner of a card to reorder',
      'obs.reset': 'Reset order',
      'obs.customTitle': 'Custom stations',
      'obs.customTag': 'Custom',
      'obs.new': '+ New',
      'custom.edit': 'Edit',
      'custom.delete': 'Delete',
      'custom.empty': 'No custom stations yet. Tap “+” to build your own planet.',
      'custom.count': '{n} custom station(s). Only these can be deleted.',
      'custom.manage': 'Manage',
      'custom.selectAll': 'Select all',
      'custom.delete': 'Delete',
      'custom.confirmDelete': 'Tap again to confirm',
      'custom.manageHint': 'Select the custom stations to remove, then tap Delete.',
      'sheet.title': 'Next 15 days',
      'settings.title': 'Settings',
      'settings.intro': 'Weather data, language and about.',
      'settings.tabData': 'Weather',
      'settings.tabLanguage': 'Language',
      'settings.tabSponsor': 'Support',
      'settings.tabAbout': 'About',
      'settings.realTitle': 'Use real weather on Earth',
      'settings.realHint': 'Fetched from your chosen provider; Open-Meteo works without a key',
      'settings.locationTitle': 'Location',
      'settings.useMyLocation': 'Use my location',
      'settings.providerTitle': 'Data provider',
      'settings.providerLabel': 'Provider',
      'settings.refresh': 'Refresh now',
      'settings.languageTitle': 'Interface language',
      'settings.languageLabel': 'Language',
      'settings.languageNote': 'Interface text switches instantly; planet names and weather text remain in Chinese for now.',
      'settings.sponsorTitle': 'Support',
      'settings.sponsorIntro': 'XenoWeather is a free little toy. If it made you smile, you can buy the author a coffee.',
      'settings.sponsorWechat': 'WeChat Pay',
      'settings.sponsorAlipay': 'Alipay',
      'settings.sponsorScan': 'Scan to tip any amount',
      'settings.sponsorNote': 'Tips are entirely optional: they unlock nothing and change nothing.',
      'settings.openWechat': 'Open WeChat',
      'settings.openAlipay': 'Open Alipay',
      'about.tagline': 'Unnofficial solar-system weather',
      'about.version': 'Version',
      'about.text': 'XenoWeather is a fictional solar-system weather experience: 15 observatories, multiple weather scenes, custom planets, and a real-weather Earth station.',
      'about.disclaimer': 'All fictional weather, alerts and timelines are entertainment only.',
      'toast.orderSaved': 'Order saved',
      'toast.reset': 'Default order restored',
      'toast.stationsUpdated': 'Observatory updated',
      'toast.realFailed': 'Live weather failed: {reason}',
      'live.sim': 'SIMULATED',
      'live.real': 'LIVE DATA',
      'splash.sub': 'UNOFFICIAL SOLAR SYSTEM WEATHER',
      'nav.home': 'XenoWeather home',
      'hero.station': 'Station',
      'hero.high': 'High',
      'hero.low': 'Low',
      'hero.local': 'Local',
      'chip.pressure': 'Pressure',
      'chip.wind': 'Wind',
      'chip.visibility': 'Visibility',
      'nav.next': 'Next',
      'nav.prevAria': 'Previous station',
      'nav.nextAria': 'Next station',
      'panel.foot': 'XENO-7 simulated data · 100% fictional',
      'panel.footReal': 'LIVE DATA · {provider}',
      'sheet.realNote': 'Earth temperature, wind and rain come from {provider}; everything else is fictional.',
      'unit.c': 'Celsius °C',
      'unit.f': 'Fahrenheit °F',
      'unit.k': 'Kelvin',
      'panel.viewsAria': 'Switch forecast view',
      'obs.empty': 'No matching stations. Try another keyword.',
      'obs.foot': 'Tip: use ← → or swipe to change station; sorting syncs with the main page order.',
      'obs.customHint': 'Fixed stations cannot be deleted; custom ones can be edited or removed anytime.',
      'obs.closeAria': 'Close observatory list',
      'obs.searchAria': 'Search observatories',
      'obs.clearAria': 'Clear search',
      'science.title': 'Planet dossier',
      'science.closeAria': 'Close planet dossier',
      'editor.title': 'New observatory',
      'editor.intro': 'Custom stations are stored locally and never uploaded.',
      'editor.closeAria': 'Close editor',
      'editor.planet': 'Planet name',
      'editor.site': 'Station name',
      'editor.planetEn': 'English name',
      'editor.coords': 'Coordinates',
      'editor.temp': 'Current temp °C',
      'editor.high': 'High °C',
      'editor.low': 'Low °C',
      'editor.condition': 'Weather text',
      'editor.icon': 'Weather icon',
      'editor.pressure': 'Pressure',
      'editor.wind': 'Wind',
      'editor.visibility': 'Visibility',
      'editor.gravity': 'Gravity',
      'editor.fact': 'Field note',
      'editor.theme': 'Mood colours',
      'editor.colorTop': 'Sky top',
      'editor.colorMid': 'Sky middle',
      'editor.colorHorizon': 'Horizon',
      'editor.colorAccent': 'Accent',
      'editor.effect': 'Particles',
      'editor.terrain': 'Terrain',
      'editor.orb': 'Sky orb',
      'editor.atmosphere': 'Atmosphere',
      'editor.atmosphereHint': 'optional, comma separated',
      'editor.delete': 'Delete station',
      'editor.save': 'Save',
      'settings.locationEmpty': 'Not set yet - Earth shows the fictional Pacific station.',
      'settings.cityPlaceholder': 'Search a city, e.g. Shanghai',
      'settings.cityHint': 'On phones, "Use my location" needs permission; browsers need https or localhost.',
      'settings.keyPlaceholder': 'Paste the key from the provider console',
      'settings.hostPlaceholder': 'e.g. abcd.re.qweatherapi.com',
      'settings.proxyPlaceholder': 'https://your-proxy/?url={url}',
      'settings.closeAria': 'Close settings',
      'settings.tabsAria': 'Settings sections',
      'sheet.closeAria': 'Close 15-day forecast',
      'sheet.chart': 'Temperature arc',
      'sheet.legendHigh': 'High',
      'sheet.legendLow': 'Low',
      'sheet.daily': 'Daily forecast',
      'sheet.note': 'Generated by the XENO-7 atmosphere simulator - all weather, alerts and timings are fictional entertainment.',
      'day.today': 'Today',
      'day.tomorrow': 'Tomorrow',
      'day.mon': 'Mon',
      'day.tue': 'Tue',
      'day.wed': 'Wed',
      'day.thu': 'Thu',
      'day.fri': 'Fri',
      'day.sat': 'Sat',
      'day.sun': 'Sun',
    }
  };

  let current = 'zh';

  function t(key, vars) {
    const table = DICT[current] || DICT.zh;
    let value = table[key];
    if (value === undefined) value = DICT.zh[key];
    if (value === undefined) return '';
    if (vars) {
      Object.keys(vars).forEach((name) => {
        value = value.replace(new RegExp(`\\{${name}\\}`, 'g'), vars[name]);
      });
    }
    return value;
  }

  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const value = t(el.getAttribute('data-i18n'));
      if (value) el.textContent = value;
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const value = t(el.getAttribute('data-i18n-placeholder'));
      if (value) el.setAttribute('placeholder', value);
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const value = t(el.getAttribute('data-i18n-aria'));
      if (value) el.setAttribute('aria-label', value);
    });
    document.documentElement.setAttribute(
      'lang',
      current === 'en' ? 'en' : 'zh-CN'
    );
    document.body.dataset.lang = current;
  }

  function get() {
    return current;
  }

  function set(lang) {
    const next = lang === 'en' ? 'en' : 'zh';
    if (next === current) return current;
    current = next;
    apply();
    document.dispatchEvent(
      new CustomEvent('xeno:language-changed', { detail: { lang: current } })
    );
    return current;
  }

  function init() {
    let stored = 'zh';
    try {
      if (window.XenoStore) {
        stored = window.XenoStore.getSettings().language || 'zh';
      }
    } catch (error) {
      stored = 'zh';
    }
    current = stored === 'en' ? 'en' : 'zh';
    apply();
  }

  window.XenoI18n = { t, apply, get, set, init, languages: ['zh', 'en'] };
})();
