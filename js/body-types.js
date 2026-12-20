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
        { key: 'radius', zh: '半径', en: 'Radius', ph: '6371 km', hint: '赤道平均半径', hintEn: "Mean equatorial radius" },
        { key: 'mass', zh: '质量', en: 'Mass', ph: '1.0 M⊕', hint: '地球质量倍数', hintEn: "In Earth masses" },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '365.25 天', phEn: "365.25 days", hint: '绕母恒星一圈', hintEn: "One orbit of the primary star" },
        { key: 'rotation', zh: '自转周期', en: 'Rotation', ph: '23.93 小时', phEn: "23.93 hours", hint: '一个恒星日', hintEn: "One sidereal day" },
        { key: 'moons', zh: '卫星数', en: 'Moons', ph: '1', hint: '已确认的天然卫星', hintEn: "Confirmed natural satellites" },
        { key: 'atmosphere', zh: '主要大气成分', en: 'Main atmospheric composition', ph: '氮 78, 氧 21', phEn: "N2 78, O2 21", hint: '逗号分隔', hintEn: "Comma separated" },
        { key: 'ringInner', zh: '环内径', en: 'Ring inner edge', ph: '1.4 R⊕', hint: '内侧边界', hintEn: "Inner edge" },
        { key: 'ringOuter', zh: '环外径', en: 'Ring outer edge', ph: '2.3 R⊕', hint: '外侧边界', hintEn: "Outer edge" },
        { key: 'ringDepth', zh: '光学厚度', en: 'Optical depth', ph: '0.4', hint: '0 为透明', hintEn: "0 = transparent" }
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
        { key: 'radius', zh: '半径', en: 'Radius', ph: '1188 km', hint: '平均半径', hintEn: "Mean radius" },
        { key: 'mass', zh: '质量', en: 'Mass', ph: '0.0022 M⊕', hint: '地球质量倍数', hintEn: "In Earth masses" },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '248 年', phEn: "248 years", hint: '绕太阳一圈', hintEn: "One orbit of the Sun" },
        { key: 'region', zh: '所在区域', en: 'Region', ph: '柯伊伯带', phEn: "Kuiper belt", hint: '主带 / 柯伊伯带 / 离散盘', hintEn: "Main belt / Kuiper belt / scattered disc" },
        { key: 'surface', zh: '表面特征', en: 'Surface', ph: '氮冰平原', phEn: "Nitrogen ice plain", hint: '主要地貌', hintEn: "Dominant landform" },
        {
          key: 'class', zh: '轨道族', en: 'Orbital family', ph: 'kbo',
          hint: '所在的小天体群', hintEn: "Parent small-body population",
          options: [
            { value: 'mainbelt', zh: '主带小行星', en: 'Main belt' },
            { value: 'trojan', zh: '特洛伊天体', en: 'Trojan' },
            { value: 'centaur', zh: '半人马天体', en: 'Centaur' },
            { value: 'kbo', zh: '柯伊伯带天体', en: 'Kuiper belt object' }
          ]
        }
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
        { key: 'parent', zh: '母天体', en: 'Parent body', ph: '木星', phEn: "Jupiter", hint: '围绕谁运行', hintEn: "What it orbits" },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '1821 km', hint: '平均半径', hintEn: "Mean radius" },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '3.55 天', phEn: "3.55 days", hint: '绕母天体一圈', hintEn: "One orbit of the parent body" },
        { key: 'distance', zh: '轨道半径', en: 'Orbit radius', ph: '421,700 km', hint: '到母天体中心', hintEn: "Distance to the primary's centre" },
        { key: 'surface', zh: '表面特征', en: 'Surface', ph: '冰壳与裂谷', phEn: "Ice shell and rifts", hint: '主要地貌', hintEn: "Dominant landform" }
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
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '525 km', hint: '最长轴', hintEn: "Longest axis" },
        { key: 'rotation', zh: '自转周期', en: 'Rotation', ph: '4.3 小时', phEn: "4.3 hours", hint: '一个自转日', hintEn: "One rotation" },
        { key: 'composition', zh: '成分', en: 'Composition', ph: '碳质', phEn: "Carbonaceous", hint: '碳质 / 硅酸盐 / 金属', hintEn: "Carbonaceous / silicate / metallic" },
        { key: 'orbit', zh: '公转周期', en: 'Orbital period', ph: '4.6 年', phEn: "4.6 years", hint: '绕太阳一圈', hintEn: "One orbit of the Sun" },
        { key: 'region', zh: '所在区域', en: 'Region', ph: '主小行星带', phEn: "Main asteroid belt", hint: '主带 / 特洛伊 / 近地', hintEn: "Main belt / Trojan / near-Earth" },
        {
          key: 'class', zh: '轨道族', en: 'Orbital family', ph: 'kbo',
          hint: '所在的小天体群', hintEn: "Parent small-body population",
          options: [
            { value: 'mainbelt', zh: '主带小行星', en: 'Main belt' },
            { value: 'trojan', zh: '特洛伊天体', en: 'Trojan' },
            { value: 'centaur', zh: '半人马天体', en: 'Centaur' },
            { value: 'kbo', zh: '柯伊伯带天体', en: 'Kuiper belt object' }
          ]
        }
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
        { key: 'perihelion', zh: '近日点', en: 'Perihelion', ph: '0.59 AU', hint: '离太阳最近处', hintEn: "Closest approach to the Sun" },
        { key: 'aphelion', zh: '远日点', en: 'Aphelion', ph: '35 AU', hint: '离太阳最远处', hintEn: "Farthest point from the Sun" },
        { key: 'tail', zh: '彗尾长度', en: 'Tail length', ph: '1.2 亿 km', phEn: "120 million km", hint: '离子尾 / 尘埃尾', hintEn: "Ion tail / dust tail" },
        { key: 'volatiles', zh: '挥发物', en: 'Volatiles', ph: '水冰、二氧化碳', phEn: "Water ice, CO2", hint: '升华的主要成分', hintEn: "Main sublimating species" },
        { key: 'period', zh: '公转周期', en: 'Orbital period', ph: '75 年', phEn: "75 years", hint: '绕太阳一圈', hintEn: "One orbit of the Sun" },
        {
          key: 'origin', zh: '来源', en: 'Origin', ph: 'oort',
          hint: '轨道周期的来源区', hintEn: "Region the orbital period refers to",
          options: [
            { value: 'short', zh: '短周期（< 200 年）', en: 'Short period (under 200 yr)' },
            { value: 'long', zh: '长周期', en: 'Long period' },
            { value: 'oort', zh: '奥尔特云', en: 'Oort cloud' }
          ]
        }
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
        { key: 'spectral', zh: '光谱型', en: 'Spectral type', ph: 'G2V', hint: 'O B A F G K M', hintEn: "O B A F G K M" },
        { key: 'tempK', zh: '表面温度', en: 'Surface temp', ph: '5772 K', hint: '有效温度', hintEn: "Effective temperature" },
        { key: 'radiusRsun', zh: '半径', en: 'Radius', ph: '1 R☉', hint: '太阳半径倍数', hintEn: "In solar radii" },
        { key: 'luminosity', zh: '光度', en: 'Luminosity', ph: '1 L☉', hint: '太阳光度倍数', hintEn: "In solar luminosities" },
        { key: 'age', zh: '年龄', en: 'Age', ph: '46 亿年', phEn: "4.6 billion years", hint: '主序阶段', hintEn: "Main-sequence stage" },
        { key: 'rotation', zh: '自转周期', en: 'Rotation', ph: '25 天', phEn: "25 days", hint: '赤道自转', hintEn: "Equatorial rotation" }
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
        { key: 'spectral', zh: '光谱型', en: 'Spectral type', ph: 'M1III', hint: '巨星光谱', hintEn: "Giant spectral class" },
        { key: 'tempK', zh: '表面温度', en: 'Surface temp', ph: '3300 K', hint: '有效温度', hintEn: "Effective temperature" },
        { key: 'radiusRsun', zh: '半径', en: 'Radius', ph: '120 R☉', hint: '太阳半径倍数', hintEn: "In solar radii" },
        { key: 'luminosity', zh: '光度', en: 'Luminosity', ph: '900 L☉', hint: '太阳光度倍数', hintEn: "In solar luminosities" },
        { key: 'pulsation', zh: '脉动周期', en: 'Pulsation', ph: '180 天', phEn: "180 days", hint: '亮度变化周期', hintEn: "Brightness period" }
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
        { key: 'mass', zh: '质量', en: 'Mass', ph: '0.6 M☉', hint: '太阳质量倍数', hintEn: "In solar masses" },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '0.013 R☉', hint: '接近地球大小', hintEn: "Close to Earth-sized" },
        { key: 'tempK', zh: '表面温度', en: 'Surface temp', ph: '12000 K', hint: '冷却中的余温', hintEn: "Residual heat while cooling" },
        { key: 'cooling', zh: '冷却年龄', en: 'Cooling age', ph: '8 亿年', phEn: "800 million years", hint: '白矮星阶段', hintEn: "White dwarf stage" },
        { key: 'composition', zh: '成分', en: 'Composition', ph: '碳氧', phEn: "Carbon-oxygen", hint: '碳氧 / 氧氖', hintEn: "Carbon-oxygen / oxygen-neon" }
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
        { key: 'mass', zh: '质量', en: 'Mass', ph: '1.4 M☉', hint: '太阳质量倍数', hintEn: "In solar masses" },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '11 km', hint: '典型半径', hintEn: "Typical radius" },
        { key: 'spin', zh: '自转周期', en: 'Spin period', ph: '1.4 s', hint: '毫秒到秒', hintEn: "Milliseconds to seconds" },
        { key: 'field', zh: '磁场强度', en: 'Magnetic field', ph: '1e12 G', hint: '磁星可达 1e15 G', hintEn: "Magnetars reach 1e15 G" },
        { key: 'kind', zh: '类别', en: 'Class', ph: '普通中子星', phEn: "Ordinary neutron star", hint: '普通 / 脉冲星 / 磁星', hintEn: "Ordinary / pulsar / magnetar" }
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
        { key: 'spin', zh: '自转周期', en: 'Spin period', ph: '1.34 s', hint: '脉冲间隔', hintEn: "Pulse interval" },
        { key: 'field', zh: '磁场强度', en: 'Magnetic field', ph: '1e12 G', hint: '偶极磁场', hintEn: "Dipole field" },
        { key: 'beam', zh: '束流张角', en: 'Beam angle', ph: '12°', hint: '辐射锥半角', hintEn: "Half-angle of the radiation cone" },
        { key: 'age', zh: '特征年龄', en: 'Characteristic age', ph: '1e6 年', phEn: "1e6 years", hint: '自转减慢推算', hintEn: "Inferred from spin-down" },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '2000 光年', phEn: "2000 light years", hint: '到地球', hintEn: "Distance to Earth" }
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
        { key: 'mass', zh: '质量', en: 'Mass', ph: '10 M☉', hint: '太阳质量倍数', hintEn: "In solar masses" },
        { key: 'rs', zh: '史瓦西半径', en: 'Schwarzschild radius', ph: '30 km', hint: '事件视界', hintEn: "Event horizon" },
        { key: 'spin', zh: '自旋', en: 'Spin', ph: '0.7 a*', hint: '0 到 1', hintEn: "0 to 1" },
        { key: 'disk', zh: '吸积盘倾角', en: 'Disk inclination', ph: '75°', hint: '相对视线', hintEn: "Relative to the line of sight" },
        { key: 'kind', zh: '类别', en: 'Class', ph: '恒星级', phEn: "Stellar mass", hint: '恒星级 / 中等质量 / 超大质量', hintEn: "Stellar / intermediate / supermassive" },
        { key: 'accretion', zh: '吸积率', en: 'Accretion rate', ph: '0.1 ṀEdd', hint: '爱丁顿比', hintEn: "Eddington ratio" }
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
        { key: 'mass', zh: '中心黑洞质量', en: 'SMBH mass', ph: '1e9 M☉', hint: '太阳质量倍数', hintEn: "In solar masses" },
        { key: 'redshift', zh: '红移', en: 'Redshift', ph: '2.1', hint: 'z 值', hintEn: "z value" },
        { key: 'luminosity', zh: '光度', en: 'Luminosity', ph: '1e13 L☉', hint: '太阳光度倍数', hintEn: "In solar luminosities" },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '30 亿光年', phEn: "3 billion light years", hint: '到地球', hintEn: "Distance to Earth" },
        { key: 'jet', zh: '喷流长度', en: 'Jet length', ph: '1.5 Mly', hint: '射电喷流跨度', hintEn: "Radio jet extent" },
        { key: 'host', zh: '宿主星系', en: 'Host galaxy', ph: '椭圆星系', phEn: "Elliptical galaxy", hint: '所在星系', hintEn: "Host galaxy" },
        {
          key: 'agn', zh: 'AGN 类型', en: 'AGN type', ph: 'seyfert',
          hint: '活动星系核的分类', hintEn: "AGN classification",
          options: [
            { value: 'seyfert', zh: '赛弗特星系', en: 'Seyfert' },
            { value: 'blazar', zh: '耀变体', en: 'Blazar' },
            { value: 'radio', zh: '射电星系', en: 'Radio galaxy' },
            { value: 'quasar', zh: '类星体', en: 'Quasar' }
          ]
        }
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
        { key: 'kind', zh: '星云类型', en: 'Type', ph: '发射星云', phEn: "Emission nebula", hint: '发射 / 反射 / 暗 / 行星状', hintEn: "Emission / reflection / dark / planetary" },
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '24 光年', phEn: "24 light years", hint: '视直径与距离推算', hintEn: "Derived from angular size and distance" },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '1344 光年', phEn: "1344 light years", hint: '到地球', hintEn: "Distance to Earth" },
        { key: 'composition', zh: '主要成分', en: 'Composition', ph: '氢、氦、氧', phEn: "H, He, O", hint: '谱线来源', hintEn: "Origin of the lines" },
        { key: 'excitation', zh: '激发源', en: 'Excitation', ph: 'O 型星', phEn: "O-type star", hint: '电离辐射来源', hintEn: "Source of ionising radiation" },
        {
          key: 'class', zh: '类型', en: 'Type', ph: 'hii',
          hint: '星云的光谱类型', hintEn: "Nebula spectral class",
          options: [
            { value: 'molecular', zh: '分子云', en: 'Molecular cloud' },
            { value: 'dark', zh: '暗星云', en: 'Dark nebula' },
            { value: 'hii', zh: 'HII 区', en: 'HII region' },
            { value: 'reflection', zh: '反射星云', en: 'Reflection nebula' },
            { value: 'planetary', zh: '行星状星云', en: 'Planetary nebula' }
          ]
        },
        { key: 'extinction', zh: '消光', en: 'Extinction', ph: '3.5 等', phEn: "3.5 mag", hint: '遮挡背景星光', hintEn: "Blocks the background starlight" },
        { key: 'ionization', zh: '电离源', en: 'Ionising source', ph: 'O7V 星', phEn: "O7V star", hint: '点亮气体的恒星', hintEn: "Star ionising the gas" }
      ]
    },
    {
      id: 'galaxy',
      zh: '星系',
      en: 'Galaxy',
      preset: {
        top: '#05060f', mid: '#151a3a', low: '#3a3f7a', horizon: '#0a0a16',
        accent: '#9fb4ff', sunSize: '26vmax', sunOpacity: 0.2, stars: 0.5
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '形态', en: 'Morphology', ph: 'spiral',
          hint: '决定天际的星系形状', hintEn: "Galaxy shape on the sky",
          options: [
            { value: 'spiral', zh: '螺旋星系', en: 'Spiral' },
            { value: 'elliptical', zh: '椭圆星系', en: 'Elliptical' },
            { value: 'irregular', zh: '不规则星系', en: 'Irregular' },
            { value: 'interacting', zh: '交互星系', en: 'Interacting' }
          ]
        },
        { key: 'hubble', zh: '哈勃分类', en: 'Hubble type', ph: 'Sb', hint: '如 Sa / Sb / E0 / Irr', hintEn: "e.g. Sa / Sb / E0 / Irr" },
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '100,000 光年', phEn: "100,000 light years", hint: '盘面直径', hintEn: "Disc diameter" },
        { key: 'mass', zh: '恒星质量', en: 'Stellar mass', ph: '1.0e11 M☉', hint: '太阳质量倍数', hintEn: "In solar masses" },
        { key: 'stars', zh: '恒星数', en: 'Stars', ph: '2000 亿', phEn: "200 billion", hint: '估算总星数', hintEn: "Estimated total stars" },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '2.5 Mly', hint: '距地球', hintEn: "Distance from Earth" },
        { key: 'redshift', zh: '红移', en: 'Redshift', ph: 'z = 0.001', hint: '退行速度的度量', hintEn: "Measure of the recession speed" }
      ]
    },
    {
      id: 'cluster',
      zh: '星系团',
      en: 'Galaxy cluster',
      preset: {
        top: '#04050c', mid: '#101226', low: '#2a2f52', horizon: '#08080f',
        accent: '#c9d4ff', sunSize: '30vmax', sunOpacity: 0.18, stars: 0.6
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '尺度', en: 'Scale', ph: 'cluster',
          hint: '星系团或超星系团', hintEn: "Galaxy cluster or supercluster",
          options: [
            { value: 'cluster', zh: '星系团', en: 'Cluster' },
            { value: 'supercluster', zh: '超星系团', en: 'Supercluster' }
          ]
        },
        { key: 'members', zh: '成员星系', en: 'Members', ph: '1,200', hint: '已确认成员数', hintEn: "Confirmed members" },
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '10 Mly', hint: '维里半径两倍', hintEn: "Twice the virial radius" },
        { key: 'distance', zh: '距离', en: 'Distance', ph: '320 Mly', hint: '距地球', hintEn: "Distance from Earth" },
        { key: 'velocity', zh: '速度弥散', en: 'Velocity dispersion', ph: '800 km/s', hint: '成员星系径向速度', hintEn: "Member galaxy radial velocity" },
        { key: 'icm', zh: '星系际介质', en: 'Intracluster medium', ph: '1e8 K', hint: '高温气体温度', hintEn: "Hot gas temperature" }
      ]
    },    {
      id: 'remnant',
      zh: '遗迹',
      en: 'Remnant',
      preset: {
        top: '#050a14', mid: '#123456', low: '#5a9ec8', horizon: '#08131c',
        accent: '#8fd0ff', sunSize: '34vmax', sunOpacity: 0.4, stars: 0.35
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '类型', en: 'Type', ph: 'snr',
          hint: '决定壳层的形态', hintEn: "Shapes the shell",
          options: [
            { value: 'snr', zh: '超新星遗迹', en: 'Supernova remnant' },
            { value: 'planetary', zh: '行星状星云', en: 'Planetary nebula' }
          ]
        },
        { key: 'age', zh: '年龄', en: 'Age', ph: '11,000 年', phEn: "11,000 years", hint: '爆发至今', hintEn: "Time since the outburst" },
        { key: 'diameter', zh: '直径', en: 'Diameter', ph: '22 光年', phEn: "22 light years", hint: '当前壳层直径', hintEn: "Current shell diameter" },
        { key: 'expand', zh: '膨胀速度', en: 'Expansion', ph: '5,000 km/s', hint: '壳层径向速度', hintEn: "Shell radial velocity" },
        { key: 'progenitor', zh: '前身星', en: 'Progenitor', ph: '15 M☉', hint: '初始质量', hintEn: "Initial mass" },
        { key: 'composition', zh: '主要成分', en: 'Composition', ph: '氧、硅、铁', phEn: "O, Si, Fe", hint: '光谱线特征', hintEn: "Spectral line features" }
      ]
    },
    {
      id: 'transient',
      zh: '瞬变源',
      en: 'Transient',
      preset: {
        top: '#04060e', mid: '#101a36', low: '#3f5a9e', horizon: '#060a14',
        accent: '#cfe0ff', sunSize: '26vmax', sunOpacity: 0.3, stars: 0.4
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '类型', en: 'Type', ph: 'supernova',
          hint: '爆发事件的种类', hintEn: "Type of outburst",
          options: [
            { value: 'supernova', zh: '超新星', en: 'Supernova' },
            { value: 'grb', zh: '伽马射线暴', en: 'Gamma-ray burst' },
            { value: 'frb', zh: '快速射电暴', en: 'Fast radio burst' }
          ]
        },
        { key: 'peak', zh: '峰值光度', en: 'Peak luminosity', ph: '1e43 erg/s', hint: '爆发最亮时', hintEn: "Peak brightness of the outburst" },
        { key: 'rise', zh: '上升时间', en: 'Rise time', ph: '20 天', phEn: "20 days", hint: '达到峰值耗时', hintEn: "Time to peak" },
        { key: 'duration', zh: '持续时间', en: 'Duration', ph: '2.5 秒', phEn: "2.5 s", hint: '主爆发时长', hintEn: "Duration of the main outburst" },
        { key: 'host', zh: '宿主星系', en: 'Host galaxy', ph: 'NGC 4254', hint: '所在星系', hintEn: "Host galaxy" },
        { key: 'redshift', zh: '红移', en: 'Redshift', ph: 'z = 0.02', hint: '距离的度量', hintEn: "Distance measure" }
      ]
    },
    {
      id: 'structure',
      zh: '大尺度结构',
      en: 'Large-scale structure',
      preset: {
        top: '#03040a', mid: '#0c0f22', low: '#2a3260', horizon: '#05060c',
        accent: '#8ea2ff', sunSize: '70vmax', sunOpacity: 0.16, stars: 0.3
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '类型', en: 'Type', ph: 'cosmicweb',
          hint: '决定纤维状纹理', hintEn: "Drives the filament texture",
          options: [
            { value: 'ism', zh: '星际介质', en: 'Interstellar medium' },
            { value: 'halo', zh: '暗物质晕', en: 'Dark matter halo' },
            { value: 'cosmicweb', zh: '宇宙网', en: 'Cosmic web' }
          ]
        },
        { key: 'scale', zh: '尺度', en: 'Scale', ph: '100 Mpc', hint: '结构跨度', hintEn: "Extent of the structure" },
        { key: 'density', zh: '密度', en: 'Density', ph: '1e-25 g/cm³', hint: '平均密度', hintEn: "Mean density" },
        { key: 'temperature', zh: '温度', en: 'Temperature', ph: '1e6 K', hint: '气体温度', hintEn: "Gas temperature" },
        { key: 'composition', zh: '主要成分', en: 'Composition', ph: '氢、氦、暗物质', phEn: "H, He, dark matter", hint: '质量构成', hintEn: "Mass budget" }
      ]
    },
    {
      id: 'browndwarf',
      zh: '褐矮星',
      en: 'Brown dwarf',
      preset: {
        top: '#0a0508', mid: '#33101a', low: '#7a2a2a', horizon: '#140708',
        accent: '#ff8f66', sunSize: '22vmax', sunOpacity: 0.5, stars: 0.25
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '光谱型', en: 'Spectral class', ph: 'T',
          hint: '决定表面温度', hintEn: "Sets the surface temperature",
          options: [
            { value: 'L', zh: 'L 型（1,300–2,200 K）', en: 'Class L (1,300–2,200 K)' },
            { value: 'T', zh: 'T 型（700–1,300 K）', en: 'Class T (700–1,300 K)' },
            { value: 'Y', zh: 'Y 型（< 700 K）', en: 'Class Y (below 700 K)' }
          ]
        },
        { key: 'mass', zh: '质量', en: 'Mass', ph: '45 M♃', hint: '木星质量倍数', hintEn: "In Jupiter masses" },
        { key: 'temp', zh: '有效温度', en: 'Effective temp', ph: '1,050 K', hint: '表面温度', hintEn: "Surface temperature" },
        { key: 'radius', zh: '半径', en: 'Radius', ph: '0.95 R♃', hint: '与木星比较', hintEn: "Compared with Jupiter" },
        { key: 'age', zh: '年龄', en: 'Age', ph: '3 亿年', phEn: "300 million years", hint: '形成至今', hintEn: "Time since formation" }
      ]
    },
    {
      id: 'multistar',
      zh: '多星系统',
      en: 'Multiple star',
      preset: {
        top: '#050814', mid: '#16203f', low: '#4a6aa0', horizon: '#070b14',
        accent: '#b7c9ff', sunSize: '30vmax', sunOpacity: 0.42, stars: 0.3
      },
      defaultEffect: 'none',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '系统', en: 'System', ph: 'binary',
          hint: '成员星数量', hintEn: "Number of member stars",
          options: [
            { value: 'binary', zh: '双星', en: 'Binary' },
            { value: 'triple', zh: '三合星', en: 'Triple' },
            { value: 'quadruple', zh: '四合星', en: 'Quadruple' }
          ]
        },
        { key: 'components', zh: '成员', en: 'Components', ph: 'A0V + K5V', hint: '光谱型组合', hintEn: "Spectral type mix" },
        { key: 'separation', zh: '轨道间距', en: 'Separation', ph: '0.5 AU', hint: '平均距离', hintEn: "Mean distance" },
        { key: 'period', zh: '轨道周期', en: 'Period', ph: '120 天', phEn: "120 days", hint: '绕共同质心', hintEn: "Around the common barycentre" },
        { key: 'eccentricity', zh: '偏心率', en: 'Eccentricity', ph: '0.24', hint: '0 为圆轨道', hintEn: "0 = circular orbit" }
      ]
    },
    {
      id: 'variable',
      zh: '变星',
      en: 'Variable star',
      preset: {
        top: '#0a0610', mid: '#2c1440', low: '#7a4a9e', horizon: '#120816',
        accent: '#e0a8ff', sunSize: '20vmax', sunOpacity: 0.5, stars: 0.3
      },
      defaultEffect: 'corona',
      defaultTerrain: 'gas',
      defaultOrb: 'none',
      allowOrb: false,
      fields: [
        {
          key: 'class', zh: '类型', en: 'Type', ph: 'cepheid',
          hint: '亮度变化的成因', hintEn: "Cause of the brightness change",
          options: [
            { value: 'cepheid', zh: '造父变星', en: 'Cepheid' },
            { value: 'rrlyrae', zh: '天琴 RR 型', en: 'RR Lyrae' },
            { value: 'mira', zh: '米拉变星', en: 'Mira' },
            { value: 'eclipsing', zh: '食变星', en: 'Eclipsing binary' },
            { value: 'flare', zh: '耀星', en: 'Flare star' }
          ]
        },
        { key: 'period', zh: '周期', en: 'Period', ph: '5.4 天', phEn: "5.4 days", hint: '亮度循环', hintEn: "Brightness cycle" },
        { key: 'amplitude', zh: '振幅', en: 'Amplitude', ph: '1.2 等', phEn: "1.2 mag", hint: '最亮与最暗之差', hintEn: "Gap between brightest and faintest" },
        { key: 'minimum', zh: '极小值', en: 'Minimum', ph: '6.8 等', phEn: "6.8 mag", hint: '最暗时视星等', hintEn: "Faintest apparent magnitude" },
        { key: 'spectral', zh: '光谱型', en: 'Spectral class', ph: 'F7Ib', hint: '如 M5e、G2V', hintEn: "e.g. M5e, G2V" }
      ]
    },    {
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
        { key: 'orbit', zh: '轨道高度', en: 'Orbit altitude', ph: '408 km', hint: '近地点高度', hintEn: "Perigee altitude" },
        { key: 'period', zh: '轨道周期', en: 'Orbital period', ph: '92.7 分钟', phEn: "92.7 minutes", hint: '绕地球一圈', hintEn: "One orbit of Earth" },
        { key: 'crew', zh: '常驻人数', en: 'Crew', ph: '7', hint: '长期驻留', hintEn: "Long-duration stay" },
        { key: 'operator', zh: '运营方', en: 'Operator', ph: '多国联合', phEn: "International consortium", hint: '机构名称', hintEn: "Institution name" },
        { key: 'power', zh: '供电功率', en: 'Power', ph: '120 kW', hint: '太阳能帆板', hintEn: "Solar panels" }
      ]
    }
  ];

  function typeById(id) {
    return BODY_TYPES.find((item) => item.id === id) || BODY_TYPES[0];
  }

  // Bodies whose "atmosphere" list is really bulk composition: an asteroid, a
  // star, a galaxy or a nebula has no weather-forming envelope, so the dossier
  // labels that block 主要成分 instead of 主要大气成分.
  const COMPOSITION_ONLY = new Set([
    'asteroid',
    'comet',
    'star',
    'redgiant',
    'whitedwarf',
    'neutronstar',
    'pulsar',
    'blackhole',
    'quasar',
    'nebula',
    'galaxy',
    'cluster',
    'remnant',
    'transient',
    'structure',
    'multistar',
    'variable'
  ]);

  function compositionOnly(id) {
    return COMPOSITION_ONLY.has(id);
  }

  window.XenoBodyTypes = {
    all: BODY_TYPES,
    byId: typeById,
    compositionOnly
  };
})();
