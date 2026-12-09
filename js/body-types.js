/* XenoWeather — body types for custom stations.
   Each type carries a default scene preset (colours, sun, particles, terrain,
   sky body) and the extra data fields its dossier should collect. */

(function () {
  'use strict';

  const BODY_TYPES = [
    {
      id: 'planet',
      zh: '行星',
      en: 'Planet',
      preset: {
        top: '#0d2038', mid: '#2f6f9f', low: '#a9d8ea', horizon: '#123b2c',
        accent: '#8fd8f5', sunSize: '16vmax', sunOpacity: 0.55, stars: 0.1
      },
      defaultEffect: 'clouds',
      defaultTerrain: 'mountains',
      defaultOrb: 'none',
      fields: [
        { key: 'radius', zh: '半径', en: 'Radius', ph: '6371 km', hint: '赤道平均半径' },
        { key: 'mass', zh: '质量', en: 'Mass', ph: '1.0 M⊕', hint: '地球质量倍数' },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '365.25 天', hint: '绕母恒星一圈' },
        { key: 'rotation', zh: '自转周期', en: 'Rotation', ph: '23.93 小时', hint: '一个恒星日' },
        { key: 'moons', zh: '卫星数', en: 'Moons', ph: '1', hint: '已确认的天然卫星' },
        { key: 'atmosphere', zh: '大气成分', en: 'Atmosphere', ph: '氮 78, 氧 21', hint: '逗号分隔' }
      ]
    },
    {
      id: 'dwarf',
      zh: '矮行星',
      en: 'Dwarf planet',
      preset: {
        top: '#0a1626', mid: '#3a5a78', low: '#9fb6c6', horizon: '#152a33',
        accent: '#b8d4e6', sunSize: '9vmax', sunOpacity: 0.4, stars: 0.35
      },
      defaultEffect: 'ice',
      defaultTerrain: 'ice',
      defaultOrb: 'none',
      fields: [
        { key: 'radius', zh: '半径', en: 'Radius', ph: '1188 km', hint: '平均半径' },
        { key: 'mass', zh: '质量', en: 'Mass', ph: '0.0022 M⊕', hint: '地球质量倍数' },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '248 年', hint: '绕太阳一圈' },
        { key: 'region', zh: '所在区域', en: 'Region', ph: '柯伊伯带', hint: '主带 / 柯伊伯带 / 离散盘' },
        { key: 'surface', zh: '表面特征', en: 'Surface', ph: '氮冰平原', hint: '主要地貌' }
      ]
    },
    {
      id: 'moon',
      zh: '卫星',
      en: 'Moon',
      preset: {
        top: '#070f18', mid: '#2b3f52', low: '#8d9aa5', horizon: '#101c22',
        accent: '#c6d4de', sunSize: '7vmax', sunOpacity: 0.35, stars: 0.45
      },
      defaultEffect: 'ice',
      defaultTerrain: 'mountains',
      defaultOrb: 'none',
      fields: [
        { key: 'parent', zh: '母天体', en: 'Parent body', ph: '木星', hint: '围绕谁运行' },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '1821 km', hint: '平均半径' },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '3.55 天', hint: '绕母天体一圈' },
        { key: 'distance', zh: '轨道半径', en: 'Orbit radius', ph: '421,700 km', hint: '到母天体中心' },
        { key: 'surface', zh: '表面特征', en: 'Surface', ph: '冰壳与裂谷', hint: '主要地貌' }
      ]
    },
    {
      id: 'asteroid',
      zh: '小行星',
      en: 'Asteroid',
      preset: {
        top: '#0b0a08', mid: '#4a4034', low: '#a89680', horizon: '#221d16',
        accent: '#d8c4a4', sunSize: '5vmax', sunOpacity: 0.3, stars: 0.6
      },
      defaultEffect: 'dust',
      defaultTerrain: 'mountains',
      defaultOrb: 'none',
      fields: [
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '525 km', hint: '最长轴' },
        { key: 'rotation', zh: '自转周期', en: 'Rotation', ph: '4.3 小时', hint: '一个自转日' },
        { key: 'composition', zh: '成分', en: 'Composition', ph: '碳质', hint: '碳质 / 硅酸盐 / 金属' },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '4.6 年', hint: '绕太阳一圈' },
        { key: 'region', zh: '所在区域', en: 'Region', ph: '主小行星带', hint: '主带 / 特洛伊 / 近地' }
      ]
    },
    {
      id: 'comet',
      zh: '彗星',
      en: 'Comet',
      preset: {
        top: '#050b16', mid: '#1d3b5c', low: '#7fb0c8', horizon: '#07131c',
        accent: '#a6e8ff', sunSize: '4vmax', sunOpacity: 0.28, stars: 0.85
      },
      defaultEffect: 'ice',
      defaultTerrain: 'ice',
      defaultOrb: 'none',
      fields: [
        { key: 'perihelion', zh: '近日点', en: 'Perihelion', ph: '0.59 AU', hint: '离太阳最近处' },
        { key: 'aphelion', zh: '远日点', en: 'Aphelion', ph: '35 AU', hint: '离太阳最远处' },
        { key: 'tail', zh: '彗尾长度', en: 'Tail length', ph: '1.2 亿 km', hint: '离子尾 / 尘埃尾' },
        { key: 'volatiles', zh: '挥发物', en: 'Volatiles', ph: '水冰、二氧化碳', hint: '升华的主要成分' },
        { key: 'period', zh: '公转周期', en: 'Orbital period', ph: '75 年', hint: '绕太阳一圈' }
      ]
    },
    {
      id: 'star',
      zh: '恒星',
      en: 'Star',
      preset: {
        top: '#3a1404', mid: '#c2571c', low: '#ffd08a', horizon: '#5a2508',
        accent: '#ffd9a0', sunSize: '18vmax', sunOpacity: 0.9, sunX: '78%', sunY: '34%', stars: 0
      },
      defaultEffect: 'corona',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'spectral', zh: '光谱型', en: 'Spectral type', ph: 'G2V', hint: 'O B A F G K M' },
        { key: 'tempK', zh: '表面温度', en: 'Surface temp', ph: '5772 K', hint: '有效温度' },
        { key: 'radiusRsun', zh: '半径', en: 'Radius', ph: '1 R☉', hint: '太阳半径倍数' },
        { key: 'luminosity', zh: '光度', en: 'Luminosity', ph: '1 L☉', hint: '太阳光度倍数' },
        { key: 'age', zh: '年龄', en: 'Age', ph: '46 亿年', hint: '主序阶段' },
        { key: 'rotation', zh: '自转周期', en: 'Rotation', ph: '25 天', hint: '赤道自转' }
      ]
    },
    {
      id: 'redgiant',
      zh: '红巨星',
      en: 'Red giant',
      preset: {
        top: '#2a0a05', mid: '#8f2f12', low: '#ff9a5c', horizon: '#3d1408',
        accent: '#ff9d6a', sunSize: '26vmax', sunOpacity: 0.95, sunX: '76%', sunY: '36%', stars: 0.05
      },
      defaultEffect: 'corona',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'spectral', zh: '光谱型', en: 'Spectral type', ph: 'M1III', hint: '巨星光谱' },
        { key: 'tempK', zh: '表面温度', en: 'Surface temp', ph: '3300 K', hint: '有效温度' },
        { key: 'radiusRsun', zh: '半径', en: 'Radius', ph: '120 R☉', hint: '太阳半径倍数' },
        { key: 'luminosity', zh: '光度', en: 'Luminosity', ph: '900 L☉', hint: '太阳光度倍数' },
        { key: 'pulsation', zh: '脉动周期', en: 'Pulsation', ph: '180 天', hint: '亮度变化周期' }
      ]
    },
    {
      id: 'whitedwarf',
      zh: '白矮星',
      en: 'White dwarf',
      preset: {
        top: '#050a14', mid: '#132741', low: '#5f7f9e', horizon: '#0a1420',
        accent: '#dfefff', sunSize: '3vmax', sunOpacity: 0.9, stars: 0.9
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'mass', zh: '质量', en: 'Mass', ph: '0.6 M☉', hint: '太阳质量倍数' },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '0.013 R☉', hint: '接近地球大小' },
        { key: 'tempK', zh: '表面温度', en: 'Surface temp', ph: '12000 K', hint: '冷却中的余温' },
        { key: 'cooling', zh: '冷却年龄', en: 'Cooling age', ph: '8 亿年', hint: '白矮星阶段' },
        { key: 'composition', zh: '成分', en: 'Composition', ph: '碳氧', hint: '碳氧 / 氧氖' }
      ]
    },
    {
      id: 'neutronstar',
      zh: '中子星',
      en: 'Neutron star',
      preset: {
        top: '#02060f', mid: '#0a1a33', low: '#2e5a8f', horizon: '#050a12',
        accent: '#8fd0ff', sunSize: '2.4vmax', sunOpacity: 0.95, stars: 0.75
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'mass', zh: '质量', en: 'Mass', ph: '1.4 M☉', hint: '太阳质量倍数' },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '11 km', hint: '典型半径' },
        { key: 'spin', zh: '自转周期', en: 'Spin period', ph: '1.4 s', hint: '毫秒到秒' },
        { key: 'field', zh: '磁场强度', en: 'Magnetic field', ph: '1e12 G', hint: '磁星可达 1e15 G' },
        { key: 'kind', zh: '类别', en: 'Class', ph: '普通中子星', hint: '普通 / 脉冲星 / 磁星' }
      ]
    },
    {
      id: 'pulsar',
      zh: '脉冲星',
      en: 'Pulsar',
      preset: {
        top: '#03060e', mid: '#0d1f3a', low: '#3b6fa8', horizon: '#060c16',
        accent: '#b6e0ff', sunSize: '2.2vmax', sunOpacity: 1, stars: 0.8
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'spin', zh: '自转周期', en: 'Spin period', ph: '1.34 s', hint: '脉冲间隔' },
        { key: 'field', zh: '磁场强度', en: 'Magnetic field', ph: '1e12 G', hint: '偶极磁场' },
        { key: 'beam', zh: '束流张角', en: 'Beam angle', ph: '12°', hint: '辐射锥半角' },
        { key: 'age', zh: '特征年龄', en: 'Characteristic age', ph: '1e6 年', hint: '自转减慢推算' },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '2000 光年', hint: '到地球' }
      ]
    },
    {
      id: 'blackhole',
      zh: '黑洞',
      en: 'Black hole',
      preset: {
        top: '#050505', mid: '#1a1208', low: '#c2761e', horizon: '#0a0704',
        accent: '#ffb066', sunSize: '0vmax', sunOpacity: 0, stars: 0.55
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'mass', zh: '质量', en: 'Mass', ph: '10 M☉', hint: '太阳质量倍数' },
        { key: 'rs', zh: '史瓦西半径', en: 'Schwarzschild radius', ph: '30 km', hint: '事件视界' },
        { key: 'spin', zh: '自旋', en: 'Spin', ph: '0.7 a*', hint: '0 到 1' },
        { key: 'disk', zh: '吸积盘倾角', en: 'Disk inclination', ph: '75°', hint: '相对视线' },
        { key: 'kind', zh: '类别', en: 'Class', ph: '恒星级', hint: '恒星级 / 中等质量 / 超大质量' },
        { key: 'accretion', zh: '吸积率', en: 'Accretion rate', ph: '0.1 ṀEdd', hint: '爱丁顿比' }
      ]
    },
    {
      id: 'quasar',
      zh: '类星体',
      en: 'Quasar',
      preset: {
        top: '#0b0714', mid: '#3a1f5c', low: '#d0a2ff', horizon: '#120a1e',
        accent: '#e2b8ff', sunSize: '6vmax', sunOpacity: 0.85, stars: 0.45
      },
      defaultEffect: 'corona',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'mass', zh: '中心黑洞质量', en: 'SMBH mass', ph: '1e9 M☉', hint: '太阳质量倍数' },
        { key: 'redshift', zh: '红移', en: 'Redshift', ph: '2.1', hint: 'z 值' },
        { key: 'luminosity', zh: '光度', en: 'Luminosity', ph: '1e13 L☉', hint: '太阳光度倍数' },
        { key: 'jet', zh: '喷流长度', en: 'Jet length', ph: '1.5 万光年', hint: '相对论喷流' },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '30 亿光年', hint: '到地球' }
      ]
    },
    {
      id: 'nebula',
      zh: '星云',
      en: 'Nebula',
      preset: {
        top: '#0a0618', mid: '#3d1e4d', low: '#b06a9a', horizon: '#140a1e',
        accent: '#ffb3d9', sunSize: '0vmax', sunOpacity: 0, stars: 0.95
      },
      defaultEffect: 'clouds',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        { key: 'kind', zh: '星云类型', en: 'Type', ph: '发射星云', hint: '发射 / 反射 / 暗 / 行星状' },
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '24 光年', hint: '视直径与距离推算' },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '1344 光年', hint: '到地球' },
        { key: 'composition', zh: '主要成分', en: 'Composition', ph: '氢、氦、氧', hint: '谱线来源' },
        { key: 'excitation', zh: '激发源', en: 'Excitation', ph: 'O 型星', hint: '电离辐射来源' }
      ]
    },
    {
      id: 'station',
      zh: '空间站',
      en: 'Space station',
      preset: {
        top: '#03060c', mid: '#0e1a26', low: '#4c6b80', horizon: '#060d14',
        accent: '#9fd8ff', sunSize: '1.6vmax', sunOpacity: 0.5, stars: 0.6
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      fields: [
        { key: 'orbit', zh: '轨道高度', en: 'Orbit altitude', ph: '408 km', hint: '近地点高度' },
        { key: 'period', zh: '轨道周期', en: 'Orbital period', ph: '92.7 分钟', hint: '绕地球一圈' },
        { key: 'crew', zh: '常驻人数', en: 'Crew', ph: '7', hint: '长期驻留' },
        { key: 'operator', zh: '运营方', en: 'Operator', ph: '多国联合', hint: '机构名称' },
        { key: 'power', zh: '供电功率', en: 'Power', ph: '120 kW', hint: '太阳能帆板' }
      ]
    }
  ];

  function typeById(id) {
    return BODY_TYPES.find((item) => item.id === id) || BODY_TYPES[0];
  }

  window.XenoBodyTypes = { all: BODY_TYPES, byId: typeById };
})();
