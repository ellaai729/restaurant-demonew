export const defaultGoals = {
  company: "米湘餐饮管理有限公司",
  brand: "米湘小碗菜",
  category: "湘式小碗菜 / 现炒快餐",
  storeCount: 31,
  cities: "深圳、广州、东莞",
  expansionTarget: "未来12个月从31家扩张到60家",
  preferredFormat: "社区 + 办公复合型街边店",
  concerns: "商场店租金高、外卖占比高、部分大面积店不赚钱",
  paybackTarget: 18,
  avoidFormats: "超过160㎡的大店、高租金商场店",
  expectedOutcome: "明确未来标准店面积、承租能力、投资上限和不能再开的店",
};

const cityNames = {
  深圳: ["科技园", "南山社区", "福田中心", "车公庙", "龙岗万科", "宝安中心", "龙华壹方", "前海", "蛇口", "坂田", "西丽", "罗湖国贸", "布吉", "光明", "大冲", "梅林", "红山", "欢乐海岸"],
  广州: ["天河社区", "珠江新城", "体育西", "番禺万博", "白云新城", "越秀北京路", "海珠客村", "黄埔科学城", "荔湾"],
  东莞: ["万达", "国贸", "松山湖", "南城"],
};

const classProfiles = {
  A: { area: [95, 115], seats: [38, 46], revenue: [58, 66], delivery: [28, 35], food: [34, 35.7], labor: [20, 22], rent: [7.5, 9], invest: [70, 78], payback: [13, 16], format: "社区办公街边" },
  B: { area: [102, 118], seats: [40, 49], revenue: [55, 61], delivery: [34, 40], food: [35, 36], labor: [22, 23], rent: [9.2, 10.5], invest: [76, 84], payback: [17, 20], format: "社区街边" },
  C: { area: [112, 130], seats: [44, 53], revenue: [51, 58], delivery: [40, 48], food: [35.5, 36.7], labor: [23.5, 24.8], rent: [11, 13], invest: [80, 90], payback: [21, 27], format: "混合店型" },
  D: { area: [145, 168], seats: [56, 66], revenue: [48, 56], delivery: [52, 59], food: [36.3, 37.3], labor: [26, 27.5], rent: [14.5, 16.5], invest: [105, 118], payback: [30, 38], format: "商场大店" },
  E: { area: [155, 180], seats: [58, 70], revenue: [44, 50], delivery: [58, 63], food: [37, 38], labor: [27.5, 29], rent: [16.5, 18], invest: [114, 135], payback: [40, 55], format: "高租金商场店" },
};

const classPlan = [
  "A", "A", "A", "B", "B", "C", "D", "C", "B", "C", "B", "C", "D", "C", "A", "B", "C", "D",
  "A", "B", "C", "D", "C", "B", "D", "C", "E",
  "E", "B", "C", "E",
];

const flattenedNames = Object.entries(cityNames).flatMap(([city, names]) => names.map((name) => ({ city, name })));

function interpolate([min, max], index, salt = 0) {
  const points = [0.16, 0.72, 0.4, 0.9, 0.28, 0.58, 0.06, 0.83, 0.49, 0.34];
  return min + (max - min) * points[(index + salt) % points.length];
}

export const sampleStores = flattenedNames.map((item, index) => {
  const cls = classPlan[index];
  const p = classProfiles[cls];
  const revenue = interpolate(p.revenue, index, 1);
  const area = Math.round(interpolate(p.area, index, 3));
  const deliveryRate = interpolate(p.delivery, index, 2) / 100;
  const foodRate = interpolate(p.food, index, 4) / 100;
  const laborRate = interpolate(p.labor, index, 5) / 100;
  const rentRate = interpolate(p.rent, index, 6) / 100;
  const investment = interpolate(p.invest, index, 7);
  const payback = interpolate(p.payback, index, 8);
  const seats = Math.round(interpolate(p.seats, index, 0));
  const month = String((index % 12) + 1).padStart(2, "0");
  const year = 2022 + (index % 3);
  return {
    id: `MX${String(index + 1).padStart(3, "0")}`,
    storeName: `${item.city}${item.name}店`,
    city: item.city,
    storeType: p.format,
    area,
    seats,
    openDate: `${year}-${month}`,
    revenue: Number(revenue.toFixed(1)),
    dineInRate: Number((1 - deliveryRate).toFixed(4)),
    deliveryRate: Number(deliveryRate.toFixed(4)),
    foodRate: Number(foodRate.toFixed(4)),
    laborRate: Number(laborRate.toFixed(4)),
    rentRate: Number(rentRate.toFixed(4)),
    investment: Number(investment.toFixed(1)),
    expectedPayback: Number(payback.toFixed(1)),
    utilityRate: 0.025,
    materialRate: 0.02,
    marketingRate: 0.015,
    otherStoreRate: 0.02,
    managementRate: 0.04,
    depreciationRate: Number((investment / 60 / revenue).toFixed(4)),
    sourceClass: cls,
  };
});

export const steps = [
  { id: "welcome", label: "诊断准备", eyebrow: "开始", title: "先看清这次诊断要解决什么", lead: "了解交付成果、所需数据和完整流程，随后开始填写企业经营目标。" },
  { id: "goals", label: "经营目标", eyebrow: "步骤 1", title: "锁定本次诊断任务", lead: "用一张经营目标卡约束分析范围，避免半天共创被日常经营问题带散。" },
  { id: "data", label: "数据体检", eyebrow: "步骤 2", title: "先确认数据能不能支撑判断", lead: "统一收入、租金、人力、投资和外卖口径，再进入模型分析。" },
  { id: "health", label: "模型体检", eyebrow: "步骤 3", title: "判断当前模型是否能盈利、可复制、抗风险", lead: "围绕经营贡献、A类样本占比和保本点，判断这套单店模型是否具备规模化复制条件。" },
  { id: "segments", label: "门店分层", eyebrow: "步骤 4", title: "找到值得复制的门店与失败边界", lead: "把门店分为 A-E 类，比较标杆店与问题店的结构性差异。" },
  { id: "simulation", label: "变量推演", eyebrow: "步骤 5", title: "如果这个位置很好，但租金超过红线，还能不能开？", lead: "现场调节面积、租金、营收、投资和外卖结构，推演候选新店是否还能进入可复制区间。" },
  { id: "boundary", label: "复制边界", eyebrow: "步骤 6", title: "把经验变成可执行的开店边界", lead: "沉淀面积、租金、营收、投资、外卖和回本周期的建议区间与风险红线。" },
  { id: "actions", label: "调优行动", eyebrow: "步骤 7", title: "把结论变成未来90天的动作", lead: "聚焦最关键的存量店处置、模型固化和新店决策机制。" },
  { id: "report", label: "分析报告", eyebrow: "最终成果", title: "生成单店模型快速诊断与调优报告", lead: "检查最终结论，并打印或另存为 PDF 交付。" },
];

export const fieldAliases = {
  storeName: ["门店", "门店名称", "店名", "storeName"],
  city: ["城市", "city"],
  storeType: ["店型", "门店类型", "storeType"],
  area: ["面积", "门店面积", "area"],
  seats: ["座位数", "餐位数", "seats"],
  openDate: ["开业时间", "开业日期", "openDate"],
  revenue: ["月均营收", "月均营业额", "实收营业额", "revenue"],
  dineInRate: ["堂食占比", "dineInRate"],
  deliveryRate: ["外卖占比", "外送占比", "deliveryRate"],
  foodRate: ["食材率", "食材成本率", "foodRate"],
  laborRate: ["人力率", "人力成本率", "laborRate"],
  rentRate: ["房租率", "租赁费用率", "rentRate"],
  investment: ["总投资", "投资额", "investment"],
  expectedPayback: ["投资回收期", "回收期", "expectedPayback"],
};

export const templateHeaders = [
  "门店名称", "城市", "店型", "面积", "座位数", "开业时间", "月均营收", "堂食占比", "外卖占比",
  "食材成本率", "人力成本率", "房租成本率", "总投资", "投资回收期",
];
