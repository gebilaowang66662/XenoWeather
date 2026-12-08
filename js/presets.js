/* Bundled example pictures.

   These files ship with the app, so they cannot be removed from disk. Instead
   every entry carries a stable id and the picker records hidden ids in
   localStorage under `xeno.portrait.hidden`; a restore tile appears while
   that list is not empty. All images are NASA/JPL public domain.
*/

window.XenoPresets = [
  {
    id: 'x-sun-1',
    planet: 'sun',
    src: 'assets/presets/sun-1.jpg',
    label: '太阳 · 全日面',
    labelEn: 'Sun · Full disc',
    credit: 'NASA / SDO',
    accent: '#e8a33c'
  },
  {
    id: 'x-mercury-1',
    planet: 'mercury',
    src: 'assets/presets/mercury-1.jpg',
    label: '水星 · 全球图',
    labelEn: 'Mercury · Globe',
    credit: 'NASA / MESSENGER',
    accent: '#9a9a9a'
  },
  {
    id: 'x-mercury-2',
    planet: 'mercury',
    src: 'assets/presets/mercury-2.jpg',
    label: '水星 · 侧视',
    labelEn: 'Mercury · Perspective',
    credit: 'NASA / MESSENGER',
    accent: '#8f8f8f'
  },
  {
    id: 'x-venus-1',
    planet: 'venus',
    src: 'assets/presets/venus-1.jpg',
    label: '金星 · 东经 90°',
    labelEn: 'Venus · 90°E',
    credit: 'NASA / Magellan',
    accent: '#c08a4a'
  },
  {
    id: 'x-venus-2',
    planet: 'venus',
    src: 'assets/presets/venus-2.jpg',
    label: '金星 · 北半球',
    labelEn: 'Venus · North',
    credit: 'NASA / Magellan',
    accent: '#a8763f'
  },
  {
    id: 'x-earth-1',
    planet: 'earth',
    src: 'assets/presets/earth-1.jpg',
    label: '地球 · 蓝色弹珠',
    labelEn: 'Earth · Blue Marble',
    credit: 'NASA / Apollo 17',
    accent: '#3f7bbf'
  },
  {
    id: 'x-earth-2',
    planet: 'earth',
    src: 'assets/presets/earth-2.jpg',
    label: '地球 · 地月同框',
    labelEn: 'Earth · Earth and Moon',
    credit: 'NASA / Galileo',
    accent: '#3a6da8'
  },
  {
    id: 'x-moon-1',
    planet: 'moon',
    src: 'assets/presets/moon-1.jpg',
    label: '月球 · 阿波罗插旗',
    labelEn: 'Moon · Flag',
    credit: 'NASA / Apollo 11',
    accent: '#9aa0a6'
  },
  {
    id: 'x-moon-2',
    planet: 'moon',
    src: 'assets/presets/moon-2.jpg',
    label: '月球 · 月面行走',
    labelEn: 'Moon · EVA',
    credit: 'NASA / Apollo 11',
    accent: '#8d939a'
  },
  {
    id: 'x-mars-1',
    planet: 'mars',
    src: 'assets/presets/mars-1.jpg',
    label: '火星 · 全球色彩',
    labelEn: 'Mars · Global color',
    credit: 'NASA / Viking',
    accent: '#b2623a'
  },
  {
    id: 'x-mars-2',
    planet: 'mars',
    src: 'assets/presets/mars-2.jpg',
    label: '火星 · 每日全球图',
    labelEn: 'Mars · Daily global',
    credit: 'NASA / Mars Orbiter',
    accent: '#a85a34'
  },
  {
    id: 'x-jupiter-1',
    planet: 'jupiter',
    src: 'assets/presets/jupiter-1.jpg',
    label: '木星 · 高分辨率全球',
    labelEn: 'Jupiter · Globe',
    credit: 'NASA / Cassini',
    accent: '#c9a882'
  },
  {
    id: 'x-jupiter-2',
    planet: 'jupiter',
    src: 'assets/presets/jupiter-2.jpg',
    label: '木星 · 大理石',
    labelEn: 'Jupiter · Marble',
    credit: 'NASA / Juno',
    accent: '#bfa07d'
  },
  {
    id: 'x-io-1',
    planet: 'io',
    src: 'assets/presets/io-1.jpg',
    label: '木卫一 · 佩莱半球',
    labelEn: 'Io · Pele',
    credit: 'NASA / Galileo',
    accent: '#c9b25a'
  },
  {
    id: 'x-europa-1',
    planet: 'europa',
    src: 'assets/presets/europa-1.jpg',
    label: '木卫二 · 冰脊',
    labelEn: 'Europa · Ridges',
    credit: 'NASA / Galileo',
    accent: '#b9c7d8'
  },
  {
    id: 'x-europa-2',
    planet: 'europa',
    src: 'assets/presets/europa-2.jpg',
    label: '木卫二 · 极地全景',
    labelEn: 'Europa · Pole to pole',
    credit: 'NASA / Galileo',
    accent: '#b3c2d4'
  },
  {
    id: 'x-saturn-1',
    planet: 'saturn',
    src: 'assets/presets/saturn-1.jpg',
    label: '土星 · 卡西尼肖像',
    labelEn: 'Saturn · Portrait',
    credit: 'NASA / Cassini',
    accent: '#c9b98f'
  },
  {
    id: 'x-saturn-2',
    planet: 'saturn',
    src: 'assets/presets/saturn-2.jpg',
    label: '土星 · 告别',
    labelEn: 'Saturn · Farewell',
    credit: 'NASA / Cassini',
    accent: '#b9a98a'
  },
  {
    id: 'x-titan-1',
    planet: 'titan',
    src: 'assets/presets/titan-1.jpg',
    label: '土卫六 · 天然色',
    labelEn: 'Titan · Natural color',
    credit: 'NASA / Cassini',
    accent: '#c98f4a'
  },
  {
    id: 'x-uranus-1',
    planet: 'uranus',
    src: 'assets/presets/uranus-1.jpg',
    label: '天王星 · 旅行者终图',
    labelEn: 'Uranus · Voyager',
    credit: 'NASA / Voyager 2',
    accent: '#8fd3d8'
  },
  {
    id: 'x-neptune-1',
    planet: 'neptune',
    src: 'assets/presets/neptune-1.jpg',
    label: '海王星 · 完整圆盘',
    labelEn: 'Neptune · Full disc',
    credit: 'NASA / Voyager 2',
    accent: '#4a6fd8'
  },
  {
    id: 'x-pluto-1',
    planet: 'pluto',
    src: 'assets/presets/pluto-1.jpg',
    label: '冥王星 · 色彩变化',
    labelEn: 'Pluto · Color',
    credit: 'NASA / New Horizons',
    accent: '#c9a887'
  },
  {
    id: 'x-enceladus-1',
    planet: 'enceladus',
    src: 'assets/presets/enceladus-1.jpg',
    label: '土卫二 · 接近',
    labelEn: 'Enceladus · Approach',
    credit: 'NASA / Cassini',
    accent: '#d8e6ee'
  },
];
