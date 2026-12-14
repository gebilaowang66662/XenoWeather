/* XenoWeather - sci-fi weather presets for custom stations.
   One entry fills the weather description, the icon, the particle effect, the
   detail line and the secondary weather used by the 15-day forecast. */
(function () {
  'use strict';

  const PRESETS = [
    { id: 'diamond-rain', zh: '钻石雨', en: 'Diamond rain', icon: 'diamond', effect: 'diamond', detail: '夜间高频', secondary: '钻石雨', secondaryIcon: 'diamond' },
    { id: 'diamond-dust', zh: '钻石尘', en: 'Diamond dust', icon: 'diamond', effect: 'ice', detail: '清晨', secondary: '冰晶雾', secondaryIcon: 'ice' },
    { id: 'aurora-tide', zh: '极光潮', en: 'Aurora tide', icon: 'aurora', effect: 'corona', detail: '夜间高频', secondary: '极光', secondaryIcon: 'aurora' },
    { id: 'ionosphere-glow', zh: '电离层辉光', en: 'Ionosphere glow', icon: 'aurora', effect: 'corona', detail: '持续 6 小时', secondary: '极光', secondaryIcon: 'aurora' },
    { id: 'methane-drizzle', zh: '甲烷毛毛雨', en: 'Methane drizzle', icon: 'methane', effect: 'rain', detail: '间歇性', secondary: '薄云', secondaryIcon: 'clouds' },
    { id: 'methane-snow', zh: '甲烷雪', en: 'Methane snow', icon: 'snow', effect: 'snow', detail: '持续 4 小时', secondary: '甲烷毛毛雨', secondaryIcon: 'methane' },
    { id: 'acid-rain', zh: '酸雨', en: 'Acid rain', icon: 'acid', effect: 'rain', detail: '间歇性', secondary: '硫酸雾', secondaryIcon: 'haze' },
    { id: 'sulphur-mist', zh: '硫磺雾', en: 'Sulphur mist', icon: 'haze', effect: 'clouds', detail: '全天', secondary: '酸雨', secondaryIcon: 'acid' },
    { id: 'rust-storm', zh: '铁锈风暴', en: 'Rust storm', icon: 'dust', effect: 'dust', detail: '持续 8 小时', secondary: '沙尘', secondaryIcon: 'dust' },
    { id: 'silicate-haze', zh: '硅酸盐霾', en: 'Silicate haze', icon: 'haze', effect: 'clouds', detail: '全天', secondary: '浮尘', secondaryIcon: 'dust' },
    { id: 'plasma-rain', zh: '等离子雨', en: 'Plasma rain', icon: 'storm', effect: 'storm', detail: '夜间高频', secondary: '静电场', secondaryIcon: 'storm' },
    { id: 'static-storm', zh: '静电风暴', en: 'Electrostatic storm', icon: 'storm', effect: 'storm', detail: '短时', secondary: '沙尘', secondaryIcon: 'dust' },
    { id: 'ice-fog', zh: '冰晶雾', en: 'Ice fog', icon: 'ice', effect: 'ice', detail: '清晨', secondary: '霜冻', secondaryIcon: 'frost' },
    { id: 'nitrogen-frost', zh: '氮霜', en: 'Nitrogen frost', icon: 'frost', effect: 'ice', detail: '夜间高频', secondary: '冰晶雾', secondaryIcon: 'ice' },
    { id: 'ash-veil', zh: '火山灰幕', en: 'Ash veil', icon: 'ash', effect: 'ash', detail: '持续 8 小时', secondary: '火山灰', secondaryIcon: 'ash' },
    { id: 'lava-fountain', zh: '熔岩喷泉', en: 'Lava fountain', icon: 'geyser', effect: 'geyser', detail: '间歇性', secondary: '热浪', secondaryIcon: 'heat' },
    { id: 'dust-devils', zh: '尘卷群', en: 'Dust devils', icon: 'tornado', effect: 'dust', detail: '午后', secondary: '扬沙', secondaryIcon: 'dust' },
    { id: 'supersonic-wind', zh: '超音速风', en: 'Supersonic wind', icon: 'wind', effect: 'wind', detail: '全天', secondary: '大风', secondaryIcon: 'wind' },
    { id: 'solar-wind', zh: '太阳风阵雨', en: 'Solar wind showers', icon: 'sun', effect: 'corona', detail: '随耀斑', secondary: '极光', secondaryIcon: 'aurora' },
    { id: 'micrometeor', zh: '微陨石雨', en: 'Micrometeor rain', icon: 'hail', effect: 'ash', detail: '夜间高频', secondary: '陨石微尘', secondaryIcon: 'ash' },
    { id: 'glass-rain', zh: '玻璃雨', en: 'Glass rain', icon: 'hail', effect: 'hail', detail: '短时', secondary: '硅酸盐霾', secondaryIcon: 'haze' },
    { id: 'ember-fall', zh: '余烬飘落', en: 'Ember fall', icon: 'ash', effect: 'ash', detail: '夜间高频', secondary: '热浪', secondaryIcon: 'heat' },
    { id: 'twin-sunset', zh: '双日落', en: 'Twin sunset', icon: 'clear', effect: 'none', detail: '夜间高频', secondary: '晴', secondaryIcon: 'clear' },
    { id: 'ring-shadow', zh: '环影掠过', en: 'Ring shadow', icon: 'calm', effect: 'none', detail: '数分钟', secondary: '晴', secondaryIcon: 'clear' },
    { id: 'blue-moon', zh: '蓝月当空', en: 'Blue moon', icon: 'clear', effect: 'none', detail: '全天', secondary: '薄云', secondaryIcon: 'clouds' },
    { id: 'polar-night', zh: '极夜严寒', en: 'Polar night', icon: 'frost', effect: 'ice', detail: '长达数周', secondary: '冰晶雾', secondaryIcon: 'ice' },
    { id: 'polar-day', zh: '极昼炙烤', en: 'Polar day scorch', icon: 'heat', effect: 'none', detail: '全天', secondary: '热浪', secondaryIcon: 'heat' },
    { id: 'atmosphere-escape', zh: '大气逃逸', en: 'Atmospheric escape', icon: 'wind', effect: 'wind', detail: '全天', secondary: '稀薄晴空', secondaryIcon: 'clear' },
    { id: 'radiation-fog', zh: '辐射雾', en: 'Radiation fog', icon: 'fog', effect: 'clouds', detail: '清晨', secondary: '薄雾', secondaryIcon: 'haze' },
    { id: 'tidal-tremor', zh: '潮汐震颤', en: 'Tidal tremor', icon: 'tornado', effect: 'dust', detail: '短时', secondary: '尘卷风', secondaryIcon: 'tornado' }
  ];

  const byId = new Map(PRESETS.map((item) => [item.id, item]));

  window.XenoWeatherPresets = {
    all: PRESETS,
    byId: (id) => byId.get(String(id || '')) || null,
    // Chinese labels used as data values, so the scene dictionary translates
    // them for the English UI.
    label: (preset, english) => (english ? preset.en : preset.zh)
  };
})();
