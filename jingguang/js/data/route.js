/**
 * 京广高铁线路数据（北京西 → 广州南）。
 * km 为自北京西起算的营业里程（约值），lon/lat 为车站中心坐标（约值）。
 * tier：1 枢纽站 / 2 区域重点站 / 3 一般站。
 */
export const LINE = Object.freeze({
  name: '京广高铁',
  en: 'BEIJING WEST → GUANGZHOU SOUTH',
  trainNo: 'G79',
  vehicle: 'CR400AF 复兴号',
  lengthKm: 2298,
  designSpeed: 350,
  stations: 36,
  provinces: ['北京', '河北', '河南', '湖北', '湖南', '广东'],
  opened: [
    ['2009-12-26', '武广段开通'],
    ['2012-09-28', '郑武段开通'],
    ['2012-12-26', '京郑段开通，全线贯通'],
  ],
});

export const STATIONS = [
  { name: '北京西', en: 'Beijing West', lon: 116.3225, lat: 39.894, km: 0, tier: 1, prov: '北京', dwell: 0 },
  { name: '涿州东', en: 'Zhuozhou East', lon: 116.006, lat: 39.492, km: 59, tier: 3, prov: '河北', dwell: 2 },
  { name: '高碑店东', en: 'Gaobeidian East', lon: 115.908, lat: 39.318, km: 84, tier: 3, prov: '河北', dwell: 2 },
  { name: '保定东', en: 'Baoding East', lon: 115.575, lat: 38.874, km: 148, tier: 2, prov: '河北', dwell: 3 },
  { name: '定州东', en: 'Dingzhou East', lon: 115.012, lat: 38.543, km: 201, tier: 3, prov: '河北', dwell: 2 },
  { name: '正定机场', en: 'Zhengding Airport', lon: 114.699, lat: 38.28, km: 262, tier: 3, prov: '河北', dwell: 2 },
  { name: '石家庄', en: 'Shijiazhuang', lon: 114.4793, lat: 38.0094, km: 281, tier: 1, prov: '河北', dwell: 4 },
  { name: '高邑西', en: 'Gaoyi West', lon: 114.598, lat: 37.626, km: 316, tier: 3, prov: '河北', dwell: 2 },
  { name: '邢台东', en: 'Xingtai East', lon: 114.563, lat: 37.072, km: 396, tier: 2, prov: '河北', dwell: 3 },
  { name: '邯郸东', en: 'Handan East', lon: 114.5532, lat: 36.6198, km: 452, tier: 2, prov: '河北', dwell: 3 },
  { name: '安阳东', en: 'Anyang East', lon: 114.448, lat: 36.0841, km: 502, tier: 2, prov: '河南', dwell: 3 },
  { name: '鹤壁东', en: 'Hebi East', lon: 114.317, lat: 35.735, km: 543, tier: 3, prov: '河南', dwell: 2 },
  { name: '新乡东', en: 'Xinxiang East', lon: 114.01, lat: 35.309, km: 594, tier: 2, prov: '河南', dwell: 3 },
  { name: '郑州东', en: 'Zhengzhou East', lon: 113.7925, lat: 34.7364, km: 693, tier: 1, prov: '河南', dwell: 5 },
  { name: '许昌东', en: 'Xuchang East', lon: 113.887, lat: 34.031, km: 780, tier: 3, prov: '河南', dwell: 2 },
  { name: '漯河西', en: 'Luohe West', lon: 113.97, lat: 33.573, km: 846, tier: 3, prov: '河南', dwell: 2 },
  { name: '驻马店西', en: 'Zhumadian West', lon: 113.976, lat: 33.013, km: 910, tier: 2, prov: '河南', dwell: 3 },
  { name: '明港东', en: 'Minggang East', lon: 114.068, lat: 32.481, km: 964, tier: 3, prov: '河南', dwell: 2 },
  { name: '信阳东', en: 'Xinyang East', lon: 114.14, lat: 32.146, km: 1016, tier: 2, prov: '河南', dwell: 3 },
  { name: '孝感北', en: 'Xiaogan North', lon: 114.216, lat: 31.5882, km: 1105, tier: 3, prov: '湖北', dwell: 2 },
  { name: '武汉', en: 'Wuhan', lon: 114.4189, lat: 30.6099, km: 1229, tier: 1, prov: '湖北', dwell: 5 },
  { name: '咸宁北', en: 'Xianning North', lon: 114.332, lat: 29.889, km: 1311, tier: 2, prov: '湖北', dwell: 3 },
  { name: '岳阳东', en: 'Yueyang East', lon: 113.409, lat: 29.369, km: 1434, tier: 2, prov: '湖南', dwell: 3 },
  { name: '汨罗东', en: 'Miluo East', lon: 113.15, lat: 28.813, km: 1503, tier: 3, prov: '湖南', dwell: 2 },
  { name: '长沙南', en: 'Changsha South', lon: 113.0599, lat: 28.1501, km: 1591, tier: 1, prov: '湖南', dwell: 5 },
  { name: '株洲西', en: 'Zhuzhou West', lon: 113.013, lat: 27.8149, km: 1640, tier: 2, prov: '湖南', dwell: 3 },
  { name: '衡山西', en: 'Hengshan West', lon: 112.68, lat: 27.322, km: 1705, tier: 3, prov: '湖南', dwell: 2 },
  { name: '衡阳东', en: 'Hengyang East', lon: 112.7045, lat: 26.8997, km: 1760, tier: 2, prov: '湖南', dwell: 3 },
  { name: '耒阳西', en: 'Leiyang West', lon: 112.593, lat: 26.43, km: 1841, tier: 3, prov: '湖南', dwell: 2 },
  { name: '郴州西', en: 'Chenzhou West', lon: 112.9645, lat: 25.7391, km: 1942, tier: 2, prov: '湖南', dwell: 3 },
  { name: '乐昌东', en: 'Lechang East', lon: 113.3907, lat: 25.1162, km: 1995, tier: 3, prov: '广东', dwell: 2 },
  { name: '韶关', en: 'Shaoguan', lon: 113.337, lat: 24.827, km: 2047, tier: 2, prov: '广东', dwell: 3 },
  { name: '英德西', en: 'Yingde West', lon: 113.41, lat: 24.18, km: 2136, tier: 3, prov: '广东', dwell: 2 },
  { name: '清远', en: 'Qingyuan', lon: 113.057, lat: 23.688, km: 2213, tier: 2, prov: '广东', dwell: 3 },
  { name: '广州北', en: 'Guangzhou North', lon: 113.1973, lat: 23.3792, km: 2267, tier: 3, prov: '广东', dwell: 2 },
  { name: '广州南', en: 'Guangzhou South', lon: 113.2639, lat: 22.9915, km: 2298, tier: 1, prov: '广东', dwell: 0 },
];

/** 列车主要系统：拆解页的标注与说明。anchor 指向(车厢序号, 图层, 车内局部坐标/米)。 */
export const SYSTEMS = [
  { id: 'pantograph', name: '受电弓', car: 1, layer: 'roof', at: [0, 6.4, 0.85], tag: '受流', text: '气动升降受电弓从 25 kV / 50 Hz 接触网取电，经高压设备箱向全列供电。' },
  { id: 'hvac', name: '空调机组', car: 3, layer: 'roof', at: [0.3, 5.2, -0.3], tag: '环控', text: '车顶单元式空调机组，配合废排与新风系统维持客室恒温恒湿。' },
  { id: 'shell', name: '车体', car: 0, layer: 'shell', at: [1.2, 3.2, 6], tag: '结构', text: '低阻力流线型头型与轻量化铝合金车体，兼顾气动性能与强度。' },
  { id: 'cab', name: '司机室', car: 0, layer: 'interior', at: [0, 2.4, 9.2], tag: '驾驶', text: '头车司机室集成操纵台与安全监控装置，单人驾驶，网络化控制。' },
  { id: 'skeleton', name: '车体骨架', car: 4, layer: 'skeleton', at: [1.5, 2.6, -2], tag: '承载', text: '环形骨架与型材板共同承载，把纵向冲击与垂向载荷传到底架。' },
  { id: 'interior', name: '客室内装', car: 5, layer: 'interior', at: [-0.4, 2.0, 1], tag: '乘坐', text: '二等座 3+2 布局，8 编组定员 576 人；行李架、照明与信息屏一体化布置。' },
  { id: 'coupler', name: '车钩缓冲装置', car: 2, layer: 'frame', at: [0, 1.0, 12.9], tag: '连挂', text: '密接式车钩缓冲装置实现车间机械、电气与风路的同步连挂。' },
  { id: 'equipment', name: '车下设备', car: 6, layer: 'equip', at: [1.2, 0.4, -6.5], tag: '牵引', text: '牵引变流器、辅助变流器与制动装置吊挂于车底，采用交—直—交传动。' },
  { id: 'bogie', name: '转向架', car: 7, layer: 'bogie', at: [1.1, 1.0, 8.0], tag: '走行', text: '高速转向架：轮对、轴箱、空气弹簧与抗蛇形减振器，保障 350 km/h 平稳运行。' },
  { id: 'motor', name: '牵引电机', car: 7, layer: 'bogie', at: [0.6, 0.6, 6.85], tag: '动力', text: '架悬式牵引电机悬挂于转向架，经齿轮传动驱动轮对。' },
];
