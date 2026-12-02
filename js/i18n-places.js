/* XenoWeather — English names for the offline city list (province / country). */
(function () {
  'use strict';

  var ADMIN = {
    '阿联酋': 'United Arab Emirates',
    '安徽省': 'Anhui',
    '澳大利亚': 'Australia',
    '澳门特别行政区': 'Macao SAR',
    '北京市': 'Beijing',
    '德国': 'Germany',
    '俄罗斯': 'Russia',
    '法国': 'France',
    '福建省': 'Fujian',
    '甘肃省': 'Gansu',
    '广东省': 'Guangdong',
    '广西壮族自治区': 'Guangxi',
    '贵州省': 'Guizhou',
    '海南省': 'Hainan',
    '韩国': 'South Korea',
    '河北省': 'Hebei',
    '河南省': 'Henan',
    '黑龙江省': 'Heilongjiang',
    '湖北省': 'Hubei',
    '湖南省': 'Hunan',
    '吉林省': 'Jilin',
    '加拿大': 'Canada',
    '江苏省': 'Jiangsu',
    '江西省': 'Jiangxi',
    '辽宁省': 'Liaoning',
    '美国': 'United States',
    '内蒙古自治区': 'Inner Mongolia',
    '宁夏回族自治区': 'Ningxia',
    '青海省': 'Qinghai',
    '日本': 'Japan',
    '山东省': 'Shandong',
    '山西省': 'Shanxi',
    '陕西省': 'Shaanxi',
    '上海市': 'Shanghai',
    '四川省': 'Sichuan',
    '台湾省': 'Taiwan',
    '泰国': 'Thailand',
    '天津市': 'Tianjin',
    '西藏自治区': 'Tibet',
    '香港特别行政区': 'Hong Kong SAR',
    '新加坡': 'Singapore',
    '新疆维吾尔自治区': 'Xinjiang',
    '英国': 'United Kingdom',
    '云南省': 'Yunnan',
    '浙江省': 'Zhejiang',
    '重庆市': 'Chongqing'
  };

  var COUNTRY = {
    '阿联酋': 'United Arab Emirates',
    '澳大利亚': 'Australia',
    '德国': 'Germany',
    '俄罗斯': 'Russia',
    '法国': 'France',
    '韩国': 'South Korea',
    '加拿大': 'Canada',
    '美国': 'United States',
    '日本': 'Japan',
    '泰国': 'Thailand',
    '新加坡': 'Singapore',
    '英国': 'United Kingdom',
    '中国': 'China'
  };

  function isEnglish() {
    return Boolean(
      window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en'
    );
  }

  // Unconditional English variants: results keep both languages so the UI can
  // switch later without re-searching.
  function adminEn(value) {
    return ADMIN[value] || value || '';
  }

  function countryEn(value) {
    return COUNTRY[value] || value || '';
  }

  function cityNameEn(pinyin, fallback, explicit) {
    if (explicit) return explicit;
    if (!pinyin) return fallback || '';
    return String(pinyin)
      .split(/[\s-]+/)
      .filter(Boolean)
      .map(function (part) {
        return part.charAt(0).toUpperCase() + part.slice(1);
      })
      .join(' ');
  }

  function admin(value) {
    return isEnglish() ? ADMIN[value] || value : value;
  }

  function country(value) {
    return isEnglish() ? COUNTRY[value] || value : value;
  }

  // "beijing" -> "Beijing", "hong kong" -> "Hong Kong"
  function cityName(value, pinyin) {
    if (!isEnglish()) return value;
    if (!pinyin) return value;
    return String(pinyin)
      .split(/[\s-]+/)
      .filter(Boolean)
      .map(function (part) {
        return part.charAt(0).toUpperCase() + part.slice(1);
      })
      .join(' ');
  }

  window.XenoPlaces = {
    admin: admin,
    country: country,
    cityName: cityName,
    adminEn: adminEn,
    countryEn: countryEn,
    cityNameEn: cityNameEn,
    isEnglish: isEnglish
  };
})();
