/* XenoWeather — scripted seasonal events.
   Five fictional planetary-weather seasons that repeat every year. They are
   deliberately NOT tied to live astronomical data (no solar flares, aurora
   index, meteor showers or moon phases): the point is a story that comes back
   at the same time every year, not a data feed.

   Since 1.10.219 an event is expressed with the same weather-tag shape a
   station's weather list uses ({ label, icon, detail, effect, window, chance,
   season }); the first tag becomes the current condition and the rest feed the
   forecast pool. */

(function () {
  'use strict';

  function pair(zh, en) {
    return { zh: zh, en: en };
  }

  const EVENTS = [
    {
      id: 'europa-plume-season',
      station: 'europa',
      name: pair('冰羽喷发季', 'Plume season'),
      season: { start: [1, 15], end: [2, 28] },
      tags: {
        zh: [
          { label: '冰羽喷发', icon: 'geyser', detail: '喷流高度约 250 km', effect: 'geyser', window: 'all', chance: 46 },
          { label: '冰裂', icon: 'ice', detail: '冰壳裂纹拉长', effect: 'ice', window: 'all', chance: 22 },
          { label: '冰雾', icon: 'fog', detail: '冰雾笼罩裂缝', effect: 'clouds', window: 'all', chance: 16 },
          { label: '冰尘', icon: 'dust', detail: '细冰屑漂浮', effect: 'dust', window: 'all', chance: 10 },
          { label: '极低辐射', icon: 'frost', detail: '辐射带短暂减弱', effect: 'none', window: 'all', chance: 6 }
        ],
        en: [
          { label: 'Ice plume eruption', icon: 'geyser', detail: 'Plumes about 250 km high', effect: 'geyser', window: 'all', chance: 46 },
          { label: 'Ice fractures', icon: 'ice', detail: 'Fractures widen across the shell', effect: 'ice', window: 'all', chance: 22 },
          { label: 'Ice fog', icon: 'fog', detail: 'Fog hangs in the fractures', effect: 'clouds', window: 'all', chance: 16 },
          { label: 'Ice dust', icon: 'dust', detail: 'Fine ice grains drift', effect: 'dust', window: 'all', chance: 10 },
          { label: 'Low radiation', icon: 'frost', detail: 'Radiation belt briefly weakens', effect: 'none', window: 'all', chance: 6 }
        ]
      },
      alert: pair('冰羽喷发红色预警', 'Plume eruption red warning'),
      alertDetail: pair('喷流持续 · 建议避开裂隙带', 'Plumes active · avoid the fracture belt'),
      fact: pair(
        '木卫二的冰壳下是咸水海洋；喷发的水汽会直接进入太空。',
        'Beneath Europa’s ice shell lies a salty ocean; its plumes escape straight into space.'
      ),
      summary: pair(
        '冰壳裂缝活跃，水汽喷流持续向太空喷发，观测窗口正在收窄。',
        'Fractures are active and vapour plumes keep venting into space; the viewing window is narrowing.'
      )
    },
    {
      id: 'jupiter-grs-season',
      station: 'jupiter',
      name: pair('大红斑风暴季', 'Great Red Spot season'),
      season: { start: [3, 1], end: [4, 30] },
      tags: {
        zh: [
          { label: '大红斑风暴', icon: 'storm', detail: '风速 620 km/h', effect: 'storm', window: 'all', chance: 44 },
          { label: '高空雷暴', icon: 'storm', detail: '云顶闪电频发', effect: 'storm', window: 'all', chance: 22 },
          { label: '氨云湍流', icon: 'clouds', detail: '明亮云团翻滚', effect: 'clouds', window: 'all', chance: 18 },
          { label: '条纹云带', icon: 'clouds', detail: '明暗条带稳定', effect: 'clouds', window: 'all', chance: 11 },
          { label: '平静风带', icon: 'calm', detail: '风带短暂平静', effect: 'none', window: 'all', chance: 5 }
        ],
        en: [
          { label: 'Great Red Spot storm', icon: 'storm', detail: 'Winds 620 km/h', effect: 'storm', window: 'all', chance: 44 },
          { label: 'High-altitude thunderstorm', icon: 'storm', detail: 'Lightning at the cloud tops', effect: 'storm', window: 'all', chance: 22 },
          { label: 'Ammonia turbulence', icon: 'clouds', detail: 'Bright cloud plumes churn', effect: 'clouds', window: 'all', chance: 18 },
          { label: 'Band clouds', icon: 'clouds', detail: 'Bands hold steady', effect: 'clouds', window: 'all', chance: 11 },
          { label: 'Calm belt', icon: 'calm', detail: 'The belt briefly settles', effect: 'none', window: 'all', chance: 5 }
        ]
      },
      alert: pair('大红斑风暴红色预警', 'Great Red Spot red warning'),
      alertDetail: pair('持久反气旋 · 风速持续增强', 'Persistent anticyclone · winds still strengthening'),
      fact: pair(
        '大红斑已经持续存在了至少 190 年，直径比地球还大。',
        'The Great Red Spot has persisted for at least 190 years and is wider than Earth.'
      ),
      summary: pair(
        '大红斑风暴正在扩张，云顶风速持续攀升，长曝光观测需注意抖动。',
        'The Great Red Spot is expanding and cloud-top winds keep climbing; long exposures will shake.'
      )
    },
    {
      id: 'venus-acid-season',
      station: 'venus',
      name: pair('硫酸风暴季', 'Sulfuric storm season'),
      season: { start: [5, 1], end: [6, 30] },
      tags: {
        zh: [
          { label: '硫酸风暴', icon: 'acid', detail: '持续 6 小时', effect: 'acid', window: 'all', chance: 44 },
          { label: '浓酸云', icon: 'clouds', detail: '云层厚重', effect: 'clouds', window: 'all', chance: 22 },
          { label: '硫酸雾', icon: 'haze', detail: '能见度下降', effect: 'ash', window: 'all', chance: 16 },
          { label: '超级风暴', icon: 'storm', detail: '云顶风速飙升', effect: 'storm', window: 'all', chance: 10 },
          { label: '热浪', icon: 'heat', detail: '地表持续高温', effect: 'none', window: 'all', chance: 8 }
        ],
        en: [
          { label: 'Sulfuric storm', icon: 'acid', detail: 'Lasts 6 hours', effect: 'acid', window: 'all', chance: 44 },
          { label: 'Thick acid cloud', icon: 'clouds', detail: 'Heavy cloud deck', effect: 'clouds', window: 'all', chance: 22 },
          { label: 'Sulfuric mist', icon: 'haze', detail: 'Visibility drops', effect: 'ash', window: 'all', chance: 16 },
          { label: 'Super-rotating storm', icon: 'storm', detail: 'Cloud-top winds surge', effect: 'storm', window: 'all', chance: 10 },
          { label: 'Heat wave', icon: 'heat', detail: 'Surface stays hot', effect: 'none', window: 'all', chance: 8 }
        ]
      },
      alert: pair('硫酸风暴红色预警', 'Sulfuric storm red warning'),
      alertDetail: pair('能见度极低 · 留在加压舱内', 'Visibility near zero · stay inside the pressure cabin'),
      fact: pair(
        '金星上空的风速可达 360 km/h，比行星自转快 60 倍。',
        'Venusian winds reach 360 km/h, 60 times faster than the planet rotates.'
      ),
      summary: pair(
        '硫酸云层正在加速，风暴带横扫观测站上空，能见度快速下降。',
        'Sulfuric clouds are accelerating; the storm belt is sweeping over the station and visibility is dropping fast.'
      )
    },
    {
      id: 'mars-dust-season',
      station: 'mars',
      name: pair('全球尘暴季', 'Global dust season'),
      season: { start: [7, 1], end: [9, 30] },
      tags: {
        zh: [
          { label: '全球尘暴', icon: 'dust', detail: '能见度不足 1 km', effect: 'dust', window: 'all', chance: 46 },
          { label: '沙尘暴', icon: 'dust', detail: '局地能见度骤降', effect: 'dust', window: 'all', chance: 22 },
          { label: '尘霾', icon: 'haze', detail: '天空呈锈黄色', effect: 'ash', window: 'all', chance: 16 },
          { label: '稀薄风', icon: 'wind', detail: '地面风增强', effect: 'wind', window: 'all', chance: 10 },
          { label: '晴空', icon: 'clear', detail: '云隙短暂放晴', effect: 'none', window: 'all', chance: 6 }
        ],
        en: [
          { label: 'Global dust storm', icon: 'dust', detail: 'Visibility under 1 km', effect: 'dust', window: 'all', chance: 46 },
          { label: 'Dust storm', icon: 'dust', detail: 'Local visibility collapses', effect: 'dust', window: 'all', chance: 22 },
          { label: 'Dust haze', icon: 'haze', detail: 'The sky turns rust-yellow', effect: 'ash', window: 'all', chance: 16 },
          { label: 'Thin wind', icon: 'wind', detail: 'Surface winds pick up', effect: 'wind', window: 'all', chance: 10 },
          { label: 'Clear sky', icon: 'clear', detail: 'A brief gap opens', effect: 'none', window: 'all', chance: 6 }
        ]
      },
      alert: pair('全球尘暴红色预警', 'Global dust storm red warning'),
      alertDetail: pair('尘埃环绕整颗行星 · 建议留在基地', 'Dust wraps the whole planet · stay in the base'),
      fact: pair(
        '火星的全球尘暴可以持续数周，甚至遮蔽太阳。',
        'Martian global dust storms can last for weeks and even blot out the Sun.'
      ),
      summary: pair(
        '尘暴已经吞没整片观测区，太阳只余一个模糊的光斑，户外能见度归零。',
        'The storm has swallowed the whole observing area; the Sun is a blurred smudge and outdoor visibility is gone.'
      )
    },
    {
      id: 'titan-methane-season',
      station: 'titan',
      name: pair('甲烷雨季', 'Methane rain season'),
      season: { start: [11, 1], end: [12, 31] },
      tags: {
        zh: [
          { label: '甲烷暴雨', icon: 'methane', detail: '持续 8 小时', effect: 'methane', window: 'all', chance: 44 },
          { label: '甲烷毛毛雨', icon: 'methane', detail: '小雨不断', effect: 'methane', window: 'all', chance: 22 },
          { label: '湖面浓雾', icon: 'fog', detail: '湖面起雾', effect: 'clouds', window: 'all', chance: 16 },
          { label: '甲烷云', icon: 'clouds', detail: '云层压低', effect: 'clouds', window: 'all', chance: 12 },
          { label: '隐约晴空', icon: 'calm', detail: '空气暂歇', effect: 'none', window: 'all', chance: 6 }
        ],
        en: [
          { label: 'Methane downpour', icon: 'methane', detail: 'Lasts 8 hours', effect: 'methane', window: 'all', chance: 44 },
          { label: 'Methane drizzle', icon: 'methane', detail: 'Steady light rain', effect: 'methane', window: 'all', chance: 22 },
          { label: 'Thick lake fog', icon: 'fog', detail: 'Fog forms over the lakes', effect: 'clouds', window: 'all', chance: 16 },
          { label: 'Methane clouds', icon: 'clouds', detail: 'Clouds sink low', effect: 'clouds', window: 'all', chance: 12 },
          { label: 'Faintly clear', icon: 'calm', detail: 'The air briefly stills', effect: 'none', window: 'all', chance: 6 }
        ]
      },
      alert: pair('甲烷暴雨红色预警', 'Methane downpour red warning'),
      alertDetail: pair('湖泊水位上涨 · 地表湿滑', 'Lake levels rising · ground is slick'),
      fact: pair(
        '土卫六的雨是液态甲烷，落在零下 179°C 的冰质陆地上。',
        'Titan’s rain is liquid methane falling on icy ground at minus 179°C.'
      ),
      summary: pair(
        '甲烷云系正在塌落成雨，湖泊边缘可见明显的液面波动。',
        'Methane clouds are collapsing into rain; the lake edges ripple visibly.'
      )
    }
  ];

  function language() {
    return window.XenoWeatherTags && window.XenoWeatherTags.isEnglish && window.XenoWeatherTags.isEnglish()
      ? 'en'
      : window.XenoSceneI18n && window.XenoSceneI18n.isEnglish && window.XenoSceneI18n.isEnglish()
        ? 'en'
        : 'zh';
  }

  function inWindow(event, date) {
    if (window.XenoWeatherTags && window.XenoWeatherTags.inSeason) {
      return window.XenoWeatherTags.inSeason(event.season, date);
    }
    const when = date instanceof Date ? date : new Date();
    const current = (when.getMonth() + 1) * 100 + when.getDate();
    const start = event.season.start[0] * 100 + event.season.start[1];
    const end = event.season.end[0] * 100 + event.season.end[1];
    return current >= start && current <= end;
  }

  function active(id, date) {
    const when = date instanceof Date ? date : new Date();
    return EVENTS.find((event) => event.station === id && inWindow(event, when)) || null;
  }

  function text(value, lang) {
    if (value && typeof value === 'object') {
      return value[lang] || value.zh || '';
    }
    return value || '';
  }

  function tagsOf(event, lang) {
    const list = (event.tags && (event.tags[lang] || event.tags.zh)) || [];
    return list.map((tag) => Object.assign({}, tag, { season: event.season }));
  }

  function apply(location, date) {
    if (!location || location.custom) return location;
    const event = active(location.id, date);
    if (!event) return location;
    const lang = language();
    const tags = tagsOf(event, lang);
    const primary = tags[0] || {};
    return Object.assign({}, location, {
      event: { id: event.id, name: text(event.name, lang) },
      condition: {
        label: primary.label || '',
        icon: primary.icon || 'clouds',
        detail: primary.detail || ''
      },
      pool: tags.map((tag) => ({
        label: tag.label,
        icon: tag.icon || 'clouds',
        chance: tag.chance
      })),
      alert: {
        title: text(event.alert, lang),
        detail: text(event.alertDetail, lang)
      },
      summary: text(event.summary, lang),
      fact: text(event.fact, lang),
      effect: primary.effect || 'clouds'
    });
  }

  window.XenoEvents = { list: EVENTS, active, apply, tagsOf };
})();
