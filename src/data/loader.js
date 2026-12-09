export const FONT_SANS = '"Space Grotesk", -apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
export const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
export const FONT_DISPLAY = '"Orbitron", "Space Grotesk", -apple-system, sans-serif';

export const THEME = {
  ink: "#EEF4F2",
  sub: "#98ABA7",
  muted: "#5D706D",
  line: "rgba(226, 240, 236, 0.13)",
  split: "rgba(226, 240, 236, 0.06)",
  frost: "#E6F2EF",
  mint: "#7AD8C5",
  amber: "#E58D35",
  amberBright: "#F4AE60",
  crimson: "#D14338",
  slate: "#4B5D5B",
  mapArea: "#090E10",
  mapAreaHover: "#111A1D",
  mapBorder: "rgba(182, 212, 206, 0.2)",
};

export const DARK_TOOLTIP = {
  backgroundColor: "rgba(6, 10, 12, 0.94)",
  borderColor: "rgba(229, 141, 53, 0.42)",
  borderWidth: 1,
  padding: [10, 14],
  textStyle: {
    color: THEME.ink,
    fontSize: 12,
    lineHeight: 20,
    fontFamily: FONT_SANS,
  },
  extraCssText:
    "box-shadow:0 16px 40px rgba(0,0,0,0.72);border-radius:5px;backdrop-filter:blur(12px);",
};

export const DARK_AXIS_LABEL = {
  color: THEME.muted,
  fontSize: 10.5,
  fontFamily: FONT_MONO,
};

export const DARK_AXIS_LINE = {
  lineStyle: { color: THEME.line },
};

export const DARK_SPLIT_LINE = {
  lineStyle: { color: THEME.split, type: "dashed" },
};

export function fmtNum(n) {
  return Number(n).toLocaleString("zh-CN");
}

export function matchSpeedTier(sp, tier) {
  if (!tier || tier === "all") return true;
  if (tier === "350") return sp >= 350;
  if (tier === "300") return sp >= 300 && sp < 350;
  if (tier === "250") return sp >= 250 && sp < 300;
  if (tier === "200") return sp < 250;
  return true;
}

export function speedColor(sp) {
  if (sp >= 350) return "#7AD8C5";
  if (sp >= 250) return "#8DA29E";
  return "#465756";
}

export function speedWidth(sp) {
  if (sp >= 350) return 1.95;
  if (sp >= 300) return 1.6;
  if (sp >= 250) return 1.3;
  return 1.0;
}

// Autonomous prefectures carry one or two ethnic-group names before 自治州 (恩施土家族苗族自治州 → 恩施)
const ETHNIC_PREFECTURE_SUFFIX =
  /(?:(?:回|藏|苗|彝|壮|布依|朝鲜|侗|白|土家|哈尼|傣|傈僳|景颇|羌|纳西|拉祜|佤|瑶|柯尔克孜)族|蒙古族?|哈萨克族?)+自治州$/;

export function shortCityName(name) {
  const raw = String(name || "");
  const prefecture = raw.replace(ETHNIC_PREFECTURE_SUFFIX, "");
  if (prefecture !== raw && prefecture.length >= 2) return prefecture;
  return raw.replace(/(特别行政区|自治州|地区|市)$/, "");
}

export const DATA_VERSION = "20261209d";

export async function loadDatasets() {
  if (window.__HSR_OFFLINE_BUNDLE__) {
    const { china, data } = window.__HSR_OFFLINE_BUNDLE__;
    window.echarts.registerMap("cn", china);
    return { china, data };
  }

  const [chinaRes, dataRes] = await Promise.all([
    fetch(`./public/data/china.json?v=${DATA_VERSION}`),
    fetch(`./public/data/hsr-data.json?v=${DATA_VERSION}`),
  ]);

  if (!chinaRes.ok || !dataRes.ok) {
    throw new Error("无法加载高速铁路数据集或标准地图数据");
  }

  const [china, data] = await Promise.all([chinaRes.json(), dataRes.json()]);
  window.echarts.registerMap("cn", china);
  return { china, data };
}
