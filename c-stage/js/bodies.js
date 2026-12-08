/* XenoWeather — additional station bodies (Sun, Mercury, Earth, Uranus,
   Moon, Io, Enceladus). Themes are derived from a compact palette so every
   body keeps the same layered sky/ridge/sun structure. */

(function () {
  'use strict';

  function hexToRgb(hex) {
    let value = String(hex).replace('#', '').trim();
    if (value.length === 3) {
      value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    }
    const num = parseInt(value, 16);
    if (Number.isNaN(num)) return { r: 127, g: 127, b: 127 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function mix(from, to, amount) {
    const a = hexToRgb(from);
    const b = hexToRgb(to);
    const t = Math.max(0, Math.min(1, amount));
    const r = Math.round(a.r + (b.r - a.r) * t);
    const g = Math.round(a.g + (b.g - a.g) * t);
    const bl = Math.round(a.b + (b.b - a.b) * t);
    return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
  }

  const lighten = (hex, amount) => mix(hex, '#ffffff', amount);
  const darken = (hex, amount) => mix(hex, '#000000', amount);

  function buildTheme(palette) {
    const p = palette;
    const accent = p.accent || p.low;
    const accent2 = p.accent2 || darken(accent, 0.24);
    return {
      top: p.top,
      mid: p.mid,
      low: p.low,
      horizon: p.horizon,
      glow: p.glow || rgba(accent, 0.5),
      cloudHi: p.cloudHi || rgba(lighten(p.low, 0.24), 0.5),
      cloudLo: p.cloudLo || rgba(darken(p.mid, 0.34), 0.35),
      ridgeBack: p.ridgeBack || darken(p.horizon, 0.14),
      ridgeMid: p.ridgeMid || darken(p.horizon, 0.3),
      ridgeFront: p.ridgeFront || darken(p.horizon, 0.46),
      band1: p.band1 || rgba(accent, 0.22),
      band2: p.band2 || rgba(p.horizon, 0.36),
      sunCore: p.sunCore || rgba(lighten(p.low, 0.5), 0.92),
      sunGlow: p.sunGlow || rgba(accent, 0.34),
      sunSize: p.sunSize || '18vmax',
      sunOpacity: p.sunOpacity === undefined ? 0.5 : p.sunOpacity,
      sunX: p.sunX || '76%',
      sunY: p.sunY || '19%',
      orbOpacity: p.orbOpacity === undefined ? 0 : p.orbOpacity,
      orbSize: p.orbSize || '0vmax',
      orbA: p.orbA || lighten(p.mid, 0.28),
      orbB: p.orbB || p.mid,
      orbC: p.orbC || darken(p.horizon, 0.3),
      accent,
      accent2,
      panel: p.panel || rgba(darken(p.horizon, 0.18), 0.42)
    };
  }

  const BODIES = [
    {
      id: 'sun',
      planet: '太阳',
      planetEn: 'SUN',
      site: '光球层观测站',
      siteEn: 'PHOTOSPHERE ARRAY',
      coords: '日面 14°N · 07°W',
      localTime: '12:00',
      temp: 5500,
      high: 5800,
      low: 4400,
      condition: { label: '耀斑爆发', icon: 'sun', detail: 'X 级耀斑 · 持续 26 分钟' },
      pool: [
        { label: '耀斑爆发', icon: 'sun' },
        { label: '日冕物质抛射', icon: 'storm' },
        { label: '米粒组织沸腾', icon: 'heat' },
        { label: '太阳风阵雨', icon: 'wind' },
        { label: '黑子群过境', icon: 'clouds' }
      ],
      pressure: '0.0009 bar',
      wind: '400 km/s',
      visibility: '4,500 km',
      gravity: '274 m/s²',
      daylight: '无昼夜',
      atmosphere: [
        { label: '氢', value: 90.965 },
        { label: '氦', value: 8.889 }
      ],
      fact: '太阳每秒把约 426 万吨物质转换成能量。',
      summary: 'X 级耀斑正在爆发，日冕物质抛射朝地球方向扩散。短波通信可能受到干扰。',
      alert: { title: 'X 级耀斑红色预警', detail: '日冕物质抛射 · 短波通信受扰' },
      effect: 'corona',
      terrain: 'gas',
      orb: 'none',
      stars: 0,
      theme: buildTheme({
        top: '#2a0a02',
        mid: '#c04f12',
        low: '#ffe3a0',
        horizon: '#3a1206',
        accent: '#ffd27a',
        accent2: '#ff8f3c',
        sunSize: '120vmax',
        sunOpacity: 0.82,
        sunX: '50%',
        sunY: '34%'
      })
    },
    {
      id: 'mercury',
      planet: '水星',
      planetEn: 'MERCURY',
      site: '卡洛里盆地',
      siteEn: 'CALORIS BASIN',
      coords: '30.5°N · 189.8°W',
      localTime: '07:41',
      temp: 167,
      high: 427,
      low: -173,
      condition: { label: '极昼炙烤', icon: 'heat', detail: '地表 427 °C' },
      pool: [
        { label: '极昼炙烤', icon: 'heat' },
        { label: '微陨石雨', icon: 'dust' },
        { label: '太阳风扫过', icon: 'wind' },
        { label: '极夜严寒', icon: 'frost' },
        { label: '稀薄外逸层', icon: 'haze' }
      ],
      pressure: '≈ 0 bar',
      wind: '0.4 m/s',
      visibility: '6 km',
      gravity: '3.7 m/s²',
      daylight: '58.6 地球日',
      atmosphere: [
        { label: '氧', value: 42 },
        { label: '钠', value: 29 },
        { label: '氢', value: 22 },
        { label: '氦', value: 6 }
      ],
      fact: '水星的一昼夜相当于 176 个地球日。',
      summary: '昼侧持续炙烤，夜侧开始急剧降温。外逸层稀薄，微陨石直接撞击地表。',
      alert: { title: '极端温差黄色预警', detail: '昼侧 427 °C · 夜侧 -173 °C' },
      effect: 'dust',
      terrain: 'mountains',
      orb: 'none',
      stars: 0.22,
      theme: buildTheme({
        top: '#0d0b09',
        mid: '#4a3b32',
        low: '#c9b09a',
        horizon: '#1b1512',
        accent: '#e8c9a4',
        accent2: '#b28c6a',
        sunSize: '26vmax',
        sunOpacity: 0.62,
        sunX: '74%',
        sunY: '28%',
        ridgeBack: '#2c241d',
        ridgeMid: '#1d1813',
        ridgeFront: '#0e0b08'
      })
    },
    {
      id: 'earth',
      planet: '地球',
      planetEn: 'EARTH',
      site: '太平洋观测站',
      siteEn: 'PACIFIC ARRAY',
      coords: '11.2°N · 142.4°W',
      localTime: '18:24',
      temp: 24,
      high: 28,
      low: 18,
      condition: { label: '雷阵雨', icon: 'storm', detail: '局地强对流' },
      pool: [
        { label: '晴', icon: 'clear' },
        { label: '局部多云', icon: 'clouds' },
        { label: '阴', icon: 'clouds' },
        { label: '毛毛雨', icon: 'drizzle' },
        { label: '小雨', icon: 'rain' },
        { label: '中雨', icon: 'rain' },
        { label: '大雨', icon: 'rain' },
        { label: '阵雨', icon: 'rain' },
        { label: '雷阵雨', icon: 'storm' },
        { label: '冰雹', icon: 'hail' },
        { label: '雨夹雪', icon: 'sleet' },
        { label: '小雪', icon: 'snow' },
        { label: '暴风雪', icon: 'blizzard' },
        { label: '雾', icon: 'fog' },
        { label: '大风', icon: 'wind' },
        { label: '龙卷风', icon: 'tornado' },
        { label: '霜冻', icon: 'frost' }
      ],
      pressure: '1.013 bar',
      wind: '14 km/h',
      visibility: '12 km',
      gravity: '9.8 m/s²',
      daylight: '24 小时',
      atmosphere: [
        { label: '氮气', value: 78.08 },
        { label: '氧气', value: 20.95 },
        { label: '氩气', value: 0.93 },
        { label: '二氧化碳', value: 0.04 }
      ],
      fact: '地球是太阳系中唯一表面存在液态水海洋的行星。',
      summary: '热带对流旺盛，局地雷阵雨正在发展。海面风力平稳，能见度良好。',
      alert: { title: '雷阵雨黄色预警', detail: '局地强对流 · 阵风 14 km/h' },
      effect: 'rain',
      terrain: 'mountains',
      orb: 'none',
      stars: 0.04,
      theme: buildTheme({
        top: '#0d2038',
        mid: '#2f6f9f',
        low: '#a9d8ea',
        horizon: '#123b2c',
        accent: '#8fd8f5',
        accent2: '#4fb0d8',
        sunSize: '16vmax',
        sunOpacity: 0.45,
        sunX: '77%',
        sunY: '17%',
        ridgeBack: '#1d4a34',
        ridgeMid: '#123024',
        ridgeFront: '#081a13',
        cloudHi: 'rgba(236, 248, 255, 0.56)'
      })
    },
    {
      id: 'uranus',
      planet: '天王星',
      planetEn: 'URANUS',
      site: '极区风暴眼',
      siteEn: 'POLAR VORTEX',
      coords: '82.1°N · 41.3°E',
      localTime: '03:12',
      temp: -195,
      high: -192,
      low: -205,
      condition: { label: '甲烷冰晶雾', icon: 'ice', detail: '极区涡旋持续' },
      pool: [
        { label: '甲烷冰晶雾', icon: 'ice' },
        { label: '极区风暴', icon: 'storm' },
        { label: '薄霾', icon: 'haze' },
        { label: '钻石雨', icon: 'diamond' },
        { label: '静风', icon: 'calm' }
      ],
      pressure: '1.0 bar',
      wind: '900 km/h',
      visibility: '30 km',
      gravity: '8.7 m/s²',
      daylight: '17.2 小时',
      atmosphere: [
        { label: '氢气', value: 82.5 },
        { label: '氦气', value: 15.2 },
        { label: '甲烷', value: 2.3 }
      ],
      fact: '天王星自转轴几乎躺着，倾斜达 98°。',
      summary: '极区涡旋稳定维持，甲烷冰晶在高层大气中缓慢沉降。能见度良好。',
      alert: { title: '极区风暴蓝色预警', detail: '极区涡旋风速 900 km/h' },
      effect: 'ice',
      terrain: 'gas',
      orb: 'smooth',
      stars: 0.55,
      theme: buildTheme({
        top: '#071a24',
        mid: '#1f6f7a',
        low: '#a9e6e2',
        horizon: '#0b2b31',
        accent: '#8ff0e4',
        accent2: '#43c2c0',
        sunSize: '7vmax',
        sunOpacity: 0.5,
        sunX: '79%',
        sunY: '16%',
        orbOpacity: 0.34,
        orbSize: '62vmax',
        orbA: '#7fd8dc',
        orbB: '#2f8b95',
        orbC: '#0c3340'
      })
    },
    {
      id: 'moon',
      planet: '月球',
      planetEn: 'MOON',
      site: '静海基地',
      siteEn: 'MARE TRANQUILLITATIS',
      coords: '8.5°N · 31.4°E',
      localTime: '21:08',
      temp: -20,
      high: 127,
      low: -173,
      condition: { label: '月尘悬浮', icon: 'dust', detail: '静电悬浮 · 高度 < 1 m' },
      pool: [
        { label: '月尘悬浮', icon: 'dust' },
        { label: '微陨石撞击', icon: 'dust' },
        { label: '极夜严寒', icon: 'frost' },
        { label: '真空晴空', icon: 'clear' },
        { label: '地球反照', icon: 'haze' }
      ],
      pressure: '≈ 0 bar',
      wind: '0 m/s',
      visibility: '∞',
      gravity: '1.6 m/s²',
      daylight: '27.3 地球日',
      atmosphere: [],
      fact: '月球正以每年约 3.8 厘米的速度远离地球。',
      summary: '日照结束，地表温度快速下降。静电悬浮的月尘开始贴着地面飘移。',
      alert: { title: '月尘悬浮黄色预警', detail: '静电月尘 · 影响设备散热' },
      effect: 'dust',
      terrain: 'mountains',
      orb: 'none',
      stars: 1,
      theme: buildTheme({
        top: '#04060d',
        mid: '#121a2c',
        low: '#4a556e',
        horizon: '#080a10',
        accent: '#cfd9f0',
        accent2: '#8fa0c4',
        sunSize: '4vmax',
        sunOpacity: 0.9,
        sunX: '80%',
        sunY: '15%',
        ridgeBack: '#2a3040',
        ridgeMid: '#1a1f2b',
        ridgeFront: '#0b0e14'
      })
    },
    {
      id: 'io',
      planet: '木卫一',
      planetEn: 'IO',
      site: '洛基火山口',
      siteEn: 'LOKI PATERA',
      coords: '18.8°N · 303.2°W',
      localTime: '04:55',
      temp: -143,
      high: -130,
      low: -160,
      condition: { label: '硫磺火山灰', icon: 'ash', detail: '喷发柱高度 300 km' },
      pool: [
        { label: '硫磺火山灰', icon: 'ash' },
        { label: '熔岩喷泉', icon: 'heat' },
        { label: '二氧化硫霜', icon: 'frost' },
        { label: '等离子体环', icon: 'storm' },
        { label: '潮汐震颤', icon: 'fissure' }
      ],
      pressure: '≈ 0 bar',
      wind: '0.6 m/s',
      visibility: '3 km',
      gravity: '1.80 m/s²',
      daylight: '42.5 小时',
      atmosphere: [
        { label: '二氧化硫', value: 90 },
        { label: '硫', value: 5 },
        { label: '氧气', value: 5 }
      ],
      fact: '木卫一是太阳系火山活动最剧烈的天体，拥有 400 多座活火山。',
      summary: '洛基火山口持续喷发，硫磺灰沉降覆盖周围平原。木星在天空中占满半个视野。',
      alert: { title: '火山喷发红色预警', detail: '喷发柱 300 km · 能见度 3 km' },
      effect: 'ash',
      terrain: 'mountains',
      orb: 'bands',
      stars: 0.1,
      theme: buildTheme({
        top: '#1a0f02',
        mid: '#8a4a0e',
        low: '#ffd98a',
        horizon: '#241204',
        accent: '#ffd166',
        accent2: '#ff8b2e',
        sunSize: '20vmax',
        sunOpacity: 0.55,
        sunX: '69%',
        sunY: '25%',
        orbOpacity: 0.55,
        orbSize: '92vmax',
        orbA: '#f0cf9a',
        orbB: '#c08a55',
        orbC: '#6b4224',
        ridgeBack: '#5a3210',
        ridgeMid: '#3a2009',
        ridgeFront: '#1d1005'
      })
    },
    {
      id: 'enceladus',
      planet: '土卫二',
      planetEn: 'ENCELADUS',
      site: '南极虎纹',
      siteEn: 'SOUTH POLAR TERRAIN',
      coords: '87.0°S · 168.0°W',
      localTime: '09:37',
      temp: -198,
      high: -190,
      low: -210,
      condition: { label: '冰喷泉', icon: 'geyser', detail: '羽流高度 500 km' },
      pool: [
        { label: '冰喷泉', icon: 'geyser' },
        { label: '水汽羽流', icon: 'geyser' },
        { label: '极光', icon: 'aurora' },
        { label: '冰晶雪', icon: 'snow' },
        { label: '虎纹裂隙', icon: 'fissure' }
      ],
      pressure: '≈ 0 bar',
      wind: '0.3 m/s',
      visibility: '20 km',
      gravity: '0.11 m/s²',
      daylight: '1.37 地球日',
      atmosphere: [
        { label: '水蒸气', value: 91 },
        { label: '氮气', value: 4 },
        { label: '二氧化碳', value: 3 },
        { label: '甲烷', value: 1 }
      ],
      fact: '土卫二是太阳系反射率最高的天体，几乎反射掉 99% 的阳光。',
      summary: '南极虎纹裂隙持续喷出水汽，形成高高的冰羽流。土星环在地平线之上缓慢移动。',
      alert: { title: '冰喷泉黄色预警', detail: '羽流 500 km · 冰粒影响观测' },
      effect: 'geyser',
      terrain: 'ice',
      orb: 'ringed',
      stars: 0.78,
      theme: buildTheme({
        top: '#050d16',
        mid: '#1b3f52',
        low: '#cdeef7',
        horizon: '#0a1e28',
        accent: '#bfeeff',
        accent2: '#7fd0ea',
        sunSize: '6vmax',
        sunOpacity: 0.72,
        sunX: '78%',
        sunY: '17%',
        orbOpacity: 0.42,
        orbSize: '70vmax',
        orbA: '#e6dcc0',
        orbB: '#a99a78',
        orbC: '#5b5340'
      })
    }
  ];

  window.XenoTheme = { buildTheme, rgba, mix, lighten, darken };
  window.XENO_BODIES = BODIES;
})();
