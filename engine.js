const pct = (n, digits = 1) => `${(Number(n || 0) * 100).toFixed(digits)}%`;
const num = (n, digits = 1) => Number(n || 0).toFixed(digits);
const money = (n, digits = 1) => `${num(n, digits)}万`;

export { pct, num, money };

export function normalizeStore(raw, index = 0) {
  const asRate = (v, fallback) => {
    if (v === null || v === undefined || v === "") return fallback;
    const parsed = Number(String(v).replace("%", ""));
    if (!Number.isFinite(parsed)) return fallback;
    return parsed > 1 ? parsed / 100 : parsed;
  };
  const asNumber = (v, fallback) => {
    const parsed = Number(String(v ?? "").replace(/[万,元㎡个月]/g, ""));
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const deliveryRate = asRate(raw.deliveryRate, 0.42);
  const investment = asNumber(raw.investment, 86);
  const revenue = asNumber(raw.revenue, 54.8);
  return {
    id: raw.id || `IMP${String(index + 1).padStart(3, "0")}`,
    storeName: raw.storeName || `导入门店${index + 1}`,
    city: raw.city || "未标注",
    storeType: raw.storeType || "未标注",
    area: asNumber(raw.area, 123),
    seats: asNumber(raw.seats, 48),
    openDate: raw.openDate || "未提供",
    revenue,
    dineInRate: asRate(raw.dineInRate, 1 - deliveryRate),
    deliveryRate,
    foodRate: asRate(raw.foodRate, 0.359),
    laborRate: asRate(raw.laborRate, 0.248),
    rentRate: asRate(raw.rentRate, 0.118),
    investment,
    expectedPayback: asNumber(raw.expectedPayback, 23),
    utilityRate: asRate(raw.utilityRate, 0.025),
    materialRate: asRate(raw.materialRate, 0.02),
    marketingRate: asRate(raw.marketingRate, 0.015),
    otherStoreRate: asRate(raw.otherStoreRate, 0.02),
    managementRate: asRate(raw.managementRate, 0.04),
    depreciationRate: asRate(raw.depreciationRate, investment / 60 / Math.max(revenue, 1)),
  };
}

export function evaluateStore(store) {
  const deliveryFeeRate = store.deliveryRate * 0.22;
  const variableRate = store.foodRate + store.materialRate + deliveryFeeRate;
  const fixedOperatingRate = store.laborRate + store.rentRate + store.utilityRate + store.marketingRate + store.otherStoreRate;
  const breakEvenFixedRate = store.laborRate + store.rentRate + store.utilityRate * .3 + store.marketingRate * .3 + store.otherStoreRate * .3;
  const safetyProfitRate = 1 - variableRate - fixedOperatingRate;
  const cashProfitRate = safetyProfitRate - store.managementRate;
  const preTaxProfitRate = cashProfitRate - store.depreciationRate;
  const fixedOperatingAmount = store.revenue * breakEvenFixedRate;
  const profitBreakEven = (fixedOperatingAmount + store.revenue * store.depreciationRate) / Math.max(1 - variableRate, 0.05);
  const cashBreakEven = fixedOperatingAmount / Math.max(1 - variableRate, 0.05);
  const calculatedPayback = cashProfitRate > 0 ? store.investment / (store.revenue * cashProfitRate) : 99;
  let classification = "E";
  if (safetyProfitRate <= 0) classification = "E";
  else if (cashProfitRate < 0) classification = "D";
  else if (cashProfitRate < 0.08) classification = "C";
  else if (cashProfitRate < 0.16) classification = "B";
  else classification = "A";
  return {
    ...store,
    deliveryFeeRate,
    variableRate,
    fixedOperatingRate,
    breakEvenFixedRate,
    safetyProfitRate,
    cashProfitRate,
    preTaxProfitRate,
    profitBreakEven,
    cashBreakEven,
    breakEvenRate: profitBreakEven / Math.max(store.revenue, 1),
    calculatedPayback,
    classification,
    flr: store.foodRate + store.laborRate + store.rentRate,
    laborCost: store.revenue * store.laborRate,
    rentCost: store.revenue * store.rentRate,
    monthlyCashProfit: store.revenue * cashProfitRate,
    monthlyPreTaxProfit: store.revenue * preTaxProfitRate,
    revenuePerSqm: store.revenue / Math.max(store.area, 1),
    revenuePerLaborWan: store.revenue / Math.max(store.laborCost, .1),
  };
}

const avg = (items, key) => items.length ? items.reduce((sum, item) => sum + Number(item[key] || 0), 0) / items.length : 0;
const range = (items, key, digits = 0) => {
  if (!items.length) return "暂无样本";
  const values = items.map((item) => Number(item[key] || 0)).sort((a, b) => a - b);
  const low = values[0];
  const high = values[values.length - 1];
  return `${low.toFixed(digits)}-${high.toFixed(digits)}`;
};

export function analyzeStores(rawStores) {
  const stores = rawStores.map((store, index) => evaluateStore(normalizeStore(store, index)));
  const byClass = Object.fromEntries(["A", "B", "C", "D", "E"].map((key) => [key, stores.filter((s) => s.classification === key)]));
  const totalRevenue = stores.reduce((sum, store) => sum + store.revenue, 0);
  const weighted = (key) => totalRevenue ? stores.reduce((sum, store) => sum + store.revenue * Number(store[key] || 0), 0) / totalRevenue : 0;
  const summary = {
    count: stores.length,
    revenue: avg(stores, "revenue"),
    area: avg(stores, "area"),
    investment: avg(stores, "investment"),
    deliveryRate: weighted("deliveryRate"),
    foodRate: weighted("foodRate"),
    laborRate: weighted("laborRate"),
    rentRate: weighted("rentRate"),
    flr: weighted("flr"),
    safetyProfitRate: weighted("safetyProfitRate"),
    cashProfitRate: weighted("cashProfitRate"),
    preTaxProfitRate: weighted("preTaxProfitRate"),
    profitBreakEven: avg(stores, "profitBreakEven"),
    cashBreakEven: avg(stores, "cashBreakEven"),
    breakEvenRate: avg(stores, "breakEvenRate"),
    payback: avg(stores, "expectedPayback"),
    calculatedPayback: avg(stores.filter((s) => s.calculatedPayback < 99), "calculatedPayback"),
  };
  const a = byClass.A;
  const de = [...byClass.D, ...byClass.E];
  const aProfile = {
    storeType: mostCommon(a.map((s) => s.storeType)) || "待形成",
    area: range(a, "area"),
    seats: range(a, "seats"),
    revenue: range(a, "revenue", 1),
    rent: range(a.map((s) => ({ value: s.rentCost })), "value", 1),
    delivery: rateRange(a, "deliveryRate"),
    labor: rateRange(a, "laborRate"),
    rentRate: rateRange(a, "rentRate"),
    investment: range(a, "investment", 1),
    payback: range(a, "expectedPayback", 0),
  };
  const deProfile = {
    storeType: mostCommon(de.map((s) => s.storeType)) || "暂无",
    area: range(de, "area"),
    revenue: range(de, "revenue", 1),
    rent: range(de.map((s) => ({ value: s.rentCost })), "value", 1),
    delivery: rateRange(de, "deliveryRate"),
    labor: rateRange(de, "laborRate"),
    rentRate: rateRange(de, "rentRate"),
    investment: range(de, "investment", 1),
    payback: range(de, "expectedPayback", 0),
  };
  const aMax = (key, fallback) => a.length ? Math.max(...a.map((s) => Number(s[key]))) : fallback;
  const aMin = (key, fallback) => a.length ? Math.min(...a.map((s) => Number(s[key]))) : fallback;
  const recommendedRevenue = round(aMin("revenue", summary.revenue), 1);
  const boundaries = [
    { key: "area", label: "标准面积", current: `${summary.area.toFixed(0)}㎡`, recommendation: `${Math.round(aMin("area", 95))}-${Math.round(aMax("area", 115))}㎡`, redline: `>${Math.round(aMax("area", 115) + 20)}㎡慎开`, use: "控制投资与最低人员配置" },
    { key: "seats", label: "座位数", current: `${avg(stores, "seats").toFixed(0)}个`, recommendation: `${Math.round(aMin("seats", 38))}-${Math.round(aMax("seats", 46))}个`, redline: `>${Math.round(aMax("seats", 46) + 9)}个需重算`, use: "控制堂食承接效率" },
    { key: "revenue", label: "稳定期月营收", current: money(summary.revenue), recommendation: `≥${money(recommendedRevenue)}`, redline: `<${money(Math.max(recommendedRevenue - 8, 0))}不建议开`, use: "新店收入底线" },
    { key: "profitBreakEven", label: "利润保本点", current: money(summary.profitBreakEven), recommendation: `≤${money(recommendedRevenue * .6)}`, redline: `>${money(recommendedRevenue * .66)}高风险`, use: "开店安全线" },
    { key: "cashBreakEven", label: "现金流保本点", current: money(summary.cashBreakEven), recommendation: `≤${money(recommendedRevenue * .52)}`, redline: `>${money(recommendedRevenue * .59)}需观察`, use: "续租与止损判断" },
    { key: "rent", label: "月租赁成本", current: money(avg(stores, "rentCost")), recommendation: `≤${money(aMax("rentCost", 5.2))}`, redline: `>${money(aMax("rentCost", 5.2) + .8)}高风险`, use: "承租能力上限" },
    { key: "labor", label: "人力成本率", current: pct(summary.laborRate), recommendation: `${pct(aMin("laborRate", .20), 0)}-${pct(aMax("laborRate", .22), 0)}`, redline: ">25%专项优化", use: "排班与岗位效率" },
    { key: "flr", label: "FLR合计", current: pct(summary.flr), recommendation: "≤67%", redline: ">70%暂停复制", use: "判断模型整体健康度" },
    { key: "delivery", label: "外卖占比", current: pct(summary.deliveryRate), recommendation: `${pct(aMin("deliveryRate", .25), 0)}-${pct(aMax("deliveryRate", .35), 0)}`, redline: ">45%重审模型", use: "评估渠道对利润的影响" },
    { key: "investment", label: "总投资额", current: money(summary.investment), recommendation: `≤${money(aMax("investment", 78))}`, redline: `>${money(Math.max(aMax("investment", 78) + 12, 90))}重算`, use: "控制资金使用效率" },
    { key: "payback", label: "投资回收期", current: `${summary.payback.toFixed(0)}个月`, recommendation: `${Math.round(aMin("expectedPayback", 13))}-${Math.round(Math.max(aMax("expectedPayback", 18), 18))}个月`, redline: ">24个月慎开", use: "判断是否适合复制" },
  ];
  return { stores, byClass, summary, aProfile, deProfile, boundaries };
}

function rateRange(items, key) {
  if (!items.length) return "暂无样本";
  return `${pct(Math.min(...items.map((s) => Number(s[key]))), 0)}-${pct(Math.max(...items.map((s) => Number(s[key]))), 0)}`;
}

function mostCommon(values) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function dataQuality(stores) {
  const required = ["storeName", "city", "storeType", "area", "revenue", "deliveryRate", "foodRate", "laborRate", "rentRate", "investment"];
  const total = Math.max(stores.length * required.length, 1);
  let valid = 0;
  required.forEach((key) => stores.forEach((store) => {
    if (store[key] !== null && store[key] !== undefined && store[key] !== "" && !Number.isNaN(store[key])) valid++;
  }));
  const completeness = valid / total;
  const issues = [
    { item: "收入口径", status: "可用", level: "good", treatment: "以近6个月月均实收作为稳定期收入" },
    { item: "租赁成本", status: "需校准", level: "mid", treatment: "确认物业费、推广费与提成租金均已计入" },
    { item: "人力成本", status: "需校准", level: "mid", treatment: "确认社保、公积金、宿舍和外包费用口径" },
    { item: "投资额", status: "基本可用", level: "good", treatment: "现金投入视角建议计入押金与开业前支出" },
    { item: "外卖数据", status: "需谨慎", level: "mid", treatment: "平台补贴、满减、配送费需按实收拆分" },
  ];
  const score = Math.round(completeness * 78 + 8);
  const grade = score >= 90 ? "A级" : score >= 75 ? "B级" : "C级";
  return { completeness, score, grade, issues };
}

export function healthMetrics(summary) {
  return [
    metric("平均月营收", money(summary.revenue), "收入不是当前最大的结构性问题", summary.revenue >= 58 ? "good" : "mid", 70),
    metric("利润保本点", money(summary.profitBreakEven), "越低，模型抗波动能力越强", summary.breakEvenRate <= .6 ? "good" : summary.breakEvenRate <= .72 ? "mid" : "bad", Math.min(summary.breakEvenRate * 100, 100)),
    metric("保本点 / 营收", pct(summary.breakEvenRate), "课程参考：成熟模型争取控制在60%左右", summary.breakEvenRate <= .6 ? "good" : summary.breakEvenRate <= .72 ? "mid" : "bad", Math.min(summary.breakEvenRate * 100, 100)),
    metric("人力成本率", pct(summary.laborRate), "检查最低编制、通岗和兼职弹性", summary.laborRate <= .22 ? "good" : summary.laborRate <= .25 ? "mid" : "bad", summary.laborRate * 300),
    metric("房租成本率", pct(summary.rentRate), "商场店与街边店需分别建模", summary.rentRate <= .09 ? "good" : summary.rentRate <= .11 ? "mid" : "bad", summary.rentRate * 500),
    metric("FLR", pct(summary.flr), "食材、人力、租赁共同决定模型空间", summary.flr <= .67 ? "good" : summary.flr <= .70 ? "mid" : "bad", Math.min(summary.flr * 100, 100)),
    metric("外卖占比", pct(summary.deliveryRate), "必须结合外卖独立损益判断", summary.deliveryRate <= .35 ? "good" : summary.deliveryRate <= .45 ? "mid" : "bad", summary.deliveryRate * 150),
    metric("投资回收期", `${summary.payback.toFixed(0)}个月`, "同时检查投资额与稳定期现金贡献", summary.payback <= 18 ? "good" : summary.payback <= 24 ? "mid" : "bad", Math.min(summary.payback / 36 * 100, 100)),
  ];
}

function metric(label, value, note, health, bar) { return { label, value, note, health, bar }; }

export function actionPlan(analysis) {
  const eCount = analysis.byClass.E.length;
  const dCount = analysis.byClass.D.length;
  return [
    { priority: "P0", title: "重建新店测算与审批标准", owner: "财务 + 开发", output30: "新店测算模板 V1", target90: "所有新店统一通过模型测算" },
    { priority: "P0", title: `处理 ${eCount} 家 E 类失血门店`, owner: "运营负责人", output30: "一店一策止损方案", target90: "完成关停、重谈或改造决策" },
    { priority: "P1", title: `优化 ${dCount} 家 D 类鸡肋门店`, owner: "运营 + 人力", output30: "人力与租金优化表", target90: "至少2家转为 C/B 类" },
    { priority: "P1", title: "建立外卖独立损益", owner: "外卖负责人", output30: "外卖损益表", target90: "明确不同渠道的真实贡献" },
    { priority: "P1", title: "固化 A 类店复制画像", owner: "开发负责人", output30: "标准店型画像", target90: "新开店按画像筛选与复盘" },
  ];
}
