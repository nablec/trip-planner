// 天气规则库：按活动类型判断风险，与具体城市无关。
// w = { hi, lo, p(降雨概率%), mm(降雨量), g(最大阵风 km/h), c(天气) }
// 返回 [等级, 说明]：0 适合，1 注意，2 高风险
export const WET = ['drizzle', 'rain', 'heavy_rain', 'showers', 'thunderstorm', 'snow'];

export const RULES = {
  arrival: () => [0, ''],
  indoor: () => [0, '室内为主，天气影响小'],
  skydive: w =>
    w.g >= 45 || w.mm >= 5 || w.c === 'heavy_rain' || w.c === 'thunderstorm' ? [2, '阵风或降雨偏强，跳伞很可能被取消']
    : w.g >= 30 || w.p >= 40 || w.c === 'cloudy' || w.c === 'fog' ? [1, '有风或低云，跳伞可能推迟或改期，留意运营方短信']
    : [0, '适合跳伞'],
  cable_car: w => w.g >= 60 ? [1, '风大，缆车可能暂停'] : w.mm >= 5 ? [1, '有雨，户外滑车湿滑，可只坐缆车'] : [0, '适合缆车'],
  outdoor_meal: w => w.mm >= 3 || w.p >= 50 ? [1, '可能下雨，户外用餐改到室内'] : [0, '适合户外用餐'],
  fjord_cruise: w =>
    w.mm >= 40 || w.c === 'heavy_rain' ? [2, '大雨，进出公路有封闭风险，团可能取消']
    : w.mm >= 8 ? [1, '下雨，瀑布最壮观但山顶多被云遮；带好防水外套']
    : [0, '天气不错，视野清楚'],
  market: w => w.p >= 60 ? [1, '可能下雨，市集摊位会变少'] : [0, '适合逛市集'],
  bike: w =>
    w.mm >= 5 || w.g >= 45 ? [2, '雨大或风大，骑行不舒服，建议换备选']
    : w.p >= 40 || w.g >= 32 ? [1, '可能有雨或逆风，穿防水外套'] : [0, '适合骑行'],
  river_jetboat: w => w.mm >= 30 ? [2, '大雨，河水可能暴涨导致停航'] : w.p >= 50 ? [1, '可能下雨，艇上很冷，多穿一层'] : [0, '适合喷射艇'],
  scenic_tour: w => w.mm >= 15 ? [2, '大雨，沿途风景大打折扣'] : w.p >= 50 ? [1, '可能下雨，拍照效果一般'] : [0, '适合观光'],
  mountain_view: w =>
    WET.includes(w.c) || w.p >= 50 || w.c === 'cloudy' || w.c === 'fog' ? [2, '阴雨或低云，很可能看不到山顶']
    : w.p >= 30 ? [1, '可能有云，不一定看得见山顶'] : [0, '能见度可能不错'],
  fireworks: w => w.mm >= 3 || w.g >= 40 ? [1, '有雨或大风，烟花可能延迟；带雨衣和保暖层'] : [0, '适合看烟花'],
  hike: w =>
    w.mm >= 8 || w.g >= 50 ? [2, '雨大或风大，陡坡危险，今天别走']
    : w.p >= 50 || w.g >= 35 ? [1, '可能有雨或大风，走短一点，随时折返'] : [0, '适合徒步'],
  small_boat: w =>
    w.g >= 40 || w.c === 'thunderstorm' ? [2, '风大，小艇很可能停开']
    : w.g >= 30 || w.p >= 50 ? [1, '有风，可能临时停开，留意短信'] : [0, '适合坐船'],
  shooting: w => w.mm >= 5 ? [1, '下雨，有顶棚但会冷'] : [0, '适合射击'],
  steamship: w => w.g >= 55 ? [1, '湖面风浪大'] : [0, '大船，天气影响小'],
  wine_tour: () => [0, '酒庄以室内为主，天气影响小'],
};

// Open-Meteo 的 WMO 天气代码 → 内部天气
export function wmo(code) {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly_cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 61 || code === 63 || code === 66 || code === 67) return 'rain';
  if (code === 65 || code === 82) return 'heavy_rain';
  if (code >= 71 && code <= 77) return 'snow';
  if (code === 80 || code === 81) return 'showers';
  if (code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'thunderstorm';
  return 'cloudy';
}

export const CN = { clear: '晴', partly_cloudy: '多云', cloudy: '阴', fog: '雾', drizzle: '小雨', rain: '雨', heavy_rain: '大雨', showers: '阵雨', thunderstorm: '雷雨', snow: '雪' };
