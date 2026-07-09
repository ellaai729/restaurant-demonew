import { defaultGoals, fieldAliases, sampleStores, steps, templateHeaders } from "./data.js";
import {
  actionPlan,
  analyzeStores,
  dataQuality,
  healthMetrics,
  money,
  normalizeStore,
  pct,
} from "./engine.js";

const app = document.querySelector("#app");
const fileInput = document.querySelector("#file-input");
const STORAGE_KEY = "store-model-agent-demo-v1";
const CONSENSUS_FLOW = [
  { step: 2, key: "dataConsensus", label: "数据口径已确认" },
  { step: 3, key: "healthConsensus", label: "体检结论已确认" },
  { step: 4, key: "storeSegmentationConsensus", label: "门店分层已确认" },
  { step: 5, key: "simulationConsensus", label: "变量推演已确认" },
  { step: 6, key: "boundaryConsensus", label: "模型边界已确认" },
  { step: 7, key: "actionConsensus", label: "90天行动计划已确认" },
];

const healthConsensusDefault = "当前模型局部可复制，但需设红线";
const simulationDefaultRule = "超过5.5万租金的新店，必须进入老板审批，并提供保守营收情景测算；超过6万原则上不立项。";
const simulationDefaultConclusion = "当前方案不建议直接开。如果月租金提高到6.5万，则稳定期月营收至少需要达到65万，且投资额需控制在80万以内，回本期才有机会回到18个月以内。";

const defaultState = {
  currentStep: 0,
  goals: { ...defaultGoals },
  stores: sampleStores,
  dataSource: "米湘小碗菜示例数据",
  importedAt: null,
  uploadedDataStatus: "calculated",
  boundaryOverrides: {},
  dataConsensus: {
    formed: false,
    choice: "",
    enterprise: "3家商场店确实未计入物业费/推广费；人力成本历史口径未包含宿舍费和奖金。",
    consultant: "先按经营决策口径校准租赁、人力、外卖和投资额，再进入模型体检。",
    recalculated: false,
  },
  healthConsensus: {
    formed: false,
    option: healthConsensusDefault,
    enterprise: "现阶段仍希望保留部分优质街边店扩张机会，但不希望继续复制高租金大店。",
    consultant: "当前模型局部可复制，但必须设置面积、租金、投资和保守营收红线。",
    final: healthConsensusDefault,
  },
  storeSegmentationConsensus: { formed: false, ready: false, decisions: {} },
  simulation: { area: 115, rent: 5.2, revenue: 58, investment: 78, delivery: 35, labor: 7 },
  simulationConsensus: {
    formed: false,
    written: false,
    writeToReport: true,
    conclusion: simulationDefaultConclusion,
    rule: simulationDefaultRule,
  },
  boundaryConsensus: { formed: false, rowActions: {} },
  actionConsensus: { formed: false, note: "先处理E类店、固化A类画像，并把新店审批卡纳入开店流程。" },
  reportItems: [],
  consensusLog: [],
  reportGenerated: false,
  completed: [0],
  assistantOpen: false,
  chat: [
    { role: "ai", text: "你好，我会陪你一步步完成单店模型诊断。当前页面需要帮助时，可以直接问我。" },
  ],
};

let state = loadState();
state.currentStep = Math.min(state.currentStep, maxUnlockedStep());

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return structuredClone(defaultState);
    const defaults = structuredClone(defaultState);
    const merged = {
      ...defaults,
      ...saved,
      goals: { ...defaultGoals, ...(saved.goals || {}) },
      dataConsensus: { ...defaults.dataConsensus, ...(saved.dataConsensus || {}) },
      healthConsensus: { ...defaults.healthConsensus, ...(saved.healthConsensus || {}) },
      storeSegmentationConsensus: { ...defaults.storeSegmentationConsensus, ...(saved.storeSegmentationConsensus || {}) },
      simulation: { ...defaults.simulation, ...(saved.simulation || {}) },
      simulationConsensus: { ...defaults.simulationConsensus, ...(saved.simulationConsensus || {}) },
      boundaryConsensus: { ...defaults.boundaryConsensus, ...(saved.boundaryConsensus || {}) },
      actionConsensus: { ...defaults.actionConsensus, ...(saved.actionConsensus || {}) },
      stores: Array.isArray(saved.stores) && saved.stores.length ? saved.stores : sampleStores,
    };
    return merged;
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getAnalysis() {
  return analyzeStores(state.stores);
}

function isConsensusFormed(key) {
  return Boolean(state[key]?.formed);
}

function maxUnlockedStep() {
  let unlocked = 2;
  for (const item of CONSENSUS_FLOW) {
    if (isConsensusFormed(item.key)) unlocked = Math.max(unlocked, item.step + 1);
    else break;
  }
  return Math.min(unlocked, steps.length - 1);
}

function allReportChecks() {
  return CONSENSUS_FLOW.map((item) => ({ ...item, checked: isConsensusFormed(item.key) }));
}

function render() {
  const analysis = getAnalysis();
  const step = steps[state.currentStep];
  const completedCount = new Set(state.completed).size;
  app.innerHTML = `
    <div class="app-shell">
      ${renderSidebar(completedCount)}
      <main class="main-wrap">
        ${renderTopbar()}
        <div class="content">
          ${renderPageHead(step)}
          ${renderCurrentPage(analysis)}
        </div>
      </main>
    </div>
    ${renderAssistant(analysis)}
    <div class="overlay ${state.assistantOpen ? "show" : ""}" data-action="close-assistant"></div>
    <div id="toast" class="toast"></div>
  `;
}

function renderSidebar(completedCount) {
  const percentage = Math.round((completedCount / steps.length) * 100);
  const unlocked = maxUnlockedStep();
  return `
    <aside class="sidebar">
      <div class="brand-block">
        <div class="brand-mark">模</div>
        <div class="brand-name">科学调优单店模型</div>
        <div class="brand-sub">餐饮企业共创诊断智能体</div>
      </div>
      <nav class="step-nav" aria-label="诊断步骤">
        ${steps.map((step, index) => {
          const done = state.completed.includes(index);
          const locked = index > unlocked;
          return `<button class="step-item ${index === state.currentStep ? "active" : ""} ${done ? "done" : ""} ${locked ? "locked" : ""}" data-step="${index}" ${locked ? `title="请先完成顾问判断与企业共识"` : ""}>
            <span class="step-number">${locked ? "锁" : done && index !== state.currentStep ? "✓" : index + 1}</span>
            <span class="step-label">${step.label}</span>
            <span class="step-check">${done ? "•" : ""}</span>
          </button>`;
        }).join("")}
      </nav>
      <div class="sidebar-footer">
        已完成 ${completedCount}/${steps.length} 个步骤
        <div class="side-progress"><span style="width:${percentage}%"></span></div>
      </div>
    </aside>
  `;
}

function renderTopbar() {
  return `
    <header class="topbar">
      <div class="project-title">
        <strong>${escapeHtml(state.goals.brand || "未命名品牌")}</strong>
        <span class="status-pill"><i class="status-dot"></i>${escapeHtml(state.dataSource)}</span>
      </div>
      <div class="top-actions">
        <button class="btn btn-secondary btn-sm" data-action="save">保存进度</button>
        <button class="btn assistant-button btn-sm" data-action="open-assistant">✦ 问智能体</button>
      </div>
    </header>
  `;
}

function renderPageHead(step) {
  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${step.eyebrow}</div>
        <h1>${step.title}</h1>
        <p class="page-lead">${step.lead}</p>
      </div>
      <div class="page-progress"><strong>${state.currentStep + 1}/${steps.length}</strong>预计还需 ${Math.max(5, (steps.length - state.currentStep - 1) * 12)} 分钟</div>
    </div>
  `;
}

function renderCurrentPage(analysis) {
  const pages = [renderWelcome, renderGoals, renderData, renderHealth, renderSegments, renderSimulation, renderBoundary, renderActions, renderReport];
  return pages[state.currentStep](analysis);
}

function renderWelcome(analysis) {
  return `
    <section class="card hero-card">
      <div>
        <h2>用经营数据，找到真正值得复制的标准店</h2>
        <p>本次共创将围绕一个主力品牌完成数据校准、模型体检、门店分层、复制边界和90天行动计划。系统已经载入一套完整示例，你可以直接体验，也可以在数据步骤上传自己的模板。</p>
        <div class="hero-highlights">
          <div class="hero-stat"><strong>3-4小时</strong><span>完整共创时长</span></div>
          <div class="hero-stat"><strong>${analysis.summary.count}家</strong><span>当前分析门店</span></div>
          <div class="hero-stat"><strong>10页</strong><span>最终诊断报告</span></div>
        </div>
        <div style="margin-top:22px;display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn-primary" data-action="next">开始诊断 →</button>
          <button class="btn btn-secondary" data-action="goto-data">先看示例数据</button>
        </div>
      </div>
      <div class="hero-panel">
        <div class="hero-panel-title">完成后你会得到</div>
        ${["A类店复制画像", "单店模型边界表", "新店审批标准", "90天调优行动", "完整分析报告"].map((item) => `<div class="deliverable"><i>✓</i><span>${item}</span></div>`).join("")}
      </div>
    </section>
    <section class="grid-3" style="margin-top:18px">
      ${[
        ["01", "先统一口径", "不急着给结论，先确认收入、租金、人力、投资和外卖数据能否支撑判断。"],
        ["02", "再寻找规律", "用A-E分层比较标杆店和问题店，识别真正可复制的结构特征。"],
        ["03", "最后形成边界", "把结论固化成未来开店能直接使用的面积、租金、投资与回本红线。"],
      ].map(([n, t, p]) => `<div class="card pad"><span class="tag">${n}</span><h3 style="font-size:15px;margin:14px 0 8px">${t}</h3><p style="margin:0;color:var(--muted);font-size:12px;line-height:1.7">${p}</p></div>`).join("")}
    </section>
  `;
}

function renderGoals() {
  const g = state.goals;
  return `
    <div class="info-strip"><span class="info-icon">i</span><div>半天版只聚焦一个主力品牌和一个主要复制模型。填写内容会直接进入最终报告的诊断范围说明。</div></div>
    <section class="card pad" style="margin-top:18px">
      <div class="section-title"><div><h2>企业与品牌</h2><p>用于明确本次诊断对象，不涉及其他品牌战略。</p></div><span class="tag">约 3 分钟</span></div>
      <div class="form-grid">
        ${inputField("company", "企业名称", g.company, "例如：XX餐饮管理有限公司")}
        ${inputField("brand", "主力品牌", g.brand, "本次只分析一个品牌")}
        ${inputField("category", "品类 / 业态", g.category, "例如：现炒快餐")}
        ${numberField("storeCount", "当前门店数", g.storeCount, "家")}
        ${inputField("cities", "主要经营城市", g.cities, "多个城市用顿号分隔", true)}
      </div>
    </section>
    <section class="card pad">
      <div class="section-title"><div><h2>本次共创目标</h2><p>这些问题决定报告最后要回答什么。</p></div></div>
      <div class="form-grid">
        ${inputField("expansionTarget", "未来12个月目标", g.expansionTarget, "例如：从31家扩张到60家", true)}
        ${inputField("preferredFormat", "最想复制的店型", g.preferredFormat, "如果尚不确定，可以写“待诊断”")}
        ${numberField("paybackTarget", "可接受回本周期", g.paybackTarget, "个月")}
        ${textareaField("concerns", "当前最担心的问题", g.concerns)}
        ${textareaField("avoidFormats", "未来不想继续开的店", g.avoidFormats)}
        ${textareaField("expectedOutcome", "本次最想得到的结论", g.expectedOutcome)}
      </div>
    </section>
    ${stepActions(0, "保存目标并检查数据")}
  `;
}

function renderData(analysis) {
  const quality = dataQuality(state.stores);
  return `
    <div class="workbench-grid">
      <section class="card pad">
        <div class="section-title"><div><h2>上传门店经营数据</h2><p>请上传门店基础信息、近6个月经营数据、租金、面积、投资额、堂食/外卖占比、人力、食材成本等数据。AI将先生成初诊结果，但所有结论需要经过顾问和企业现场确认后，才会写入最终报告。</p></div></div>
        <div class="upload-zone">
          <div class="upload-icon">⇧</div>
          <h3>上传经营数据模板</h3>
          <p>路演可直接使用预置“米湘小碗菜”案例数据，模拟客户现场上传后的AI初算过程。</p>
          <div style="display:flex;justify-content:center;gap:9px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" data-action="upload">选择文件</button>
            <button class="btn btn-secondary btn-sm" data-action="simulate-upload">模拟上传米湘数据</button>
            <button class="btn btn-secondary btn-sm" data-action="download-template">下载模板</button>
            <button class="btn btn-ghost btn-sm" data-action="reset-sample">恢复示例</button>
          </div>
          <div class="file-summary">
            <div><strong>${escapeHtml(state.dataSource)}</strong><span>${state.stores.length} 家门店 · ${state.importedAt ? `导入于 ${state.importedAt}` : "系统示例"}</span></div>
            <span class="health good">已载入</span>
          </div>
        </div>
        ${renderAiSiteCalculation()}
      </section>
      <section class="card pad co-create-card">
        <div class="section-title"><div><h2>数据口径共识</h2><p>AI先给初判，现场由企业补充事实、顾问校准口径，最后形成确认版报告口径。</p></div><span class="tag">顾问共创区</span></div>
        <div class="quality-score">
          <div class="score-ring" style="--score:${quality.score * 3.6}deg"><strong>${quality.grade}</strong></div>
          <div class="score-copy"><h3>${quality.score} / 100</h3><p>可用于快速经营诊断。租赁、人力和外卖费用仍需现场按统一口径校准。</p></div>
        </div>
        <div class="consensus-form" style="margin-top:18px">
          ${consensusTextarea("dataConsensus", "enterprise", "企业补充事实", state.dataConsensus.enterprise)}
          ${consensusTextarea("dataConsensus", "consultant", "顾问判断", state.dataConsensus.consultant)}
          <div>
            <div class="form-label">共识选择</div>
            <div class="choice-stack">
              ${["采纳AI口径", "修正口径后重算", "暂不处理，写入报告边界"].map((choice) => `<button class="choice-btn ${state.dataConsensus.choice === choice ? "active" : ""}" data-action="select-data-consensus" data-choice="${choice}">${choice}</button>`).join("")}
            </div>
          </div>
          ${state.dataConsensus.choice === "修正口径后重算" ? renderRecalculationCard() : ""}
        </div>
      </section>
    </div>
    <section class="grid-2">
      <article class="card pad">
        <div class="section-title"><div><h2>AI发现以下数据口径问题</h2><p>这些问题会影响保本点、FLR和现金贡献率，需要现场共识。</p></div><button class="section-link" data-action="explain-data">让智能体解释</button></div>
        <ol class="issue-list">
          <li>3家商场店房租未计入物业费/推广费</li>
          <li>人力成本未统一计入宿舍费、社保和奖金</li>
          <li>外卖收入为流水口径，平台费与满减未完全拆分</li>
          <li>投资额暂未包含押金</li>
          <li>近6个月数据中包含2家新店爬坡期</li>
        </ol>
      </article>
      <article class="card pad">
        <div class="section-title"><div><h2>数据预览</h2><p>展示前8家门店；完整数据将在后续步骤参与计算。</p></div><span class="tag">${state.stores.length} 行</span></div>
        ${storePreviewTable(analysis.stores.slice(0, 8), false)}
      </article>
    </section>
    ${consensusStepActions("form-data-consensus", "形成数据口径共识，进入模型体检", canFormDataConsensus())}
  `;
}

function renderHealth(analysis) {
  const metrics = healthWorkshopMetrics();
  return `
    <div class="workbench-grid">
      <section>
        <div class="diagnosis-callout"><small>AI初判</small><p>米湘小碗菜当前不是收入完全不行，而是模型偏重、保本点偏高、抗风险能力不足。当前模型不适合直接快速复制。</p></div>
        <section class="grid-4" style="margin-top:18px">
          ${metrics.map((metric) => `<article class="card metric-card">
            <div class="metric-top"><span class="metric-label">${metric.label}</span><span class="health ${metric.health}">${healthLabel(metric.health)}</span></div>
            <div class="metric-value">${metric.value}</div><div class="metric-note">${metric.note}</div>
            <div class="metric-bar"><span class="${metric.health}" style="width:${Math.min(metric.bar,100)}%"></span></div>
          </article>`).join("")}
        </section>
        <article class="card pad" style="margin-top:18px">
          <div class="section-title"><div><h2>合格单店模型三角</h2><p>一个合格的单店模型，必须同时具备三个特征：能盈利、可复制、抗风险。</p></div></div>
          ${triangleRows(analysis)}
        </article>
      </section>
      <aside class="card pad co-create-card">
        <div class="section-title"><div><h2>现场讨论问题</h2><p>这些问题需要企业现场补充事实，不能由AI直接替代判断。</p></div><span class="tag">共识进入下一步</span></div>
        <ol class="issue-list compact">
          <li>当前营收是稳定期水平，还是包含新店蜜月期/爬坡期？</li>
          <li>高保本点主要来自房租、人力，还是投资过重？</li>
          <li>外卖占比42%是增量，还是在替代堂食？</li>
          <li>老板是否接受未来新店必须看保守情景？</li>
          <li>当前模型是否可以继续复制，还是需要先调轻？</li>
        </ol>
        <div class="section-title small-title"><div><h2>顾问共创区</h2><p>选择最终共识后，结论才会写入确认版报告。</p></div></div>
        <div class="consensus-form">
          ${consensusTextarea("healthConsensus", "enterprise", "企业补充事实", state.healthConsensus.enterprise)}
          ${consensusTextarea("healthConsensus", "consultant", "顾问判断", state.healthConsensus.consultant)}
          ${consensusTextarea("healthConsensus", "final", "最终共识", state.healthConsensus.final)}
          <div class="choice-stack">
            ${["当前模型可以复制", healthConsensusDefault, "当前模型暂不适合快速复制"].map((choice) => `<button class="choice-btn ${state.healthConsensus.option === choice ? "active" : ""}" data-action="select-health-consensus" data-choice="${choice}">${choice}${choice === healthConsensusDefault ? `<small>默认建议</small>` : ""}</button>`).join("")}
          </div>
        </div>
        ${renderConsensusLog("共识记录", 4)}
      </aside>
    </div>
    <section class="card pad" style="margin-top:18px">
      <div class="section-title"><div><h2>优先诊断顺序</h2><p>先处理结构问题，再讨论单点降本。</p></div><span class="tag">高风险项优先</span></div>
      <div class="profile-list">
        ${[
          ["1", "降低保本点", "优先检查最低人员配置、租赁成本与固定费用"],
          ["2", "拆分商场店与街边店", "不同成本结构不应套用同一标准"],
          ["3", "建立外卖独立损益", "高外卖占比不等于高贡献"],
          ["4", "控制投资与面积", "营业额达到预期不代表资金效率合格"],
        ].map(([n,t,p]) => `<div class="profile-row"><span>${n}. ${t}</span><strong style="font-weight:550;color:var(--muted);max-width:280px">${p}</strong></div>`).join("")}
      </div>
    </section>
    ${consensusStepActions("form-health-consensus", "形成体检共识并进入门店分层", Boolean(state.healthConsensus.option))}
  `;
}

function renderSegments(analysis) {
  const colors = { A: "#2f8d64", B: "#4e8fa3", C: "#cf9b3f", D: "#ce724d", E: "#b84646" };
  const counts = [5, 8, 10, 5, 3];
  let cursor = 0;
  const segments = counts.map((count, i) => {
    const start = cursor;
    cursor += count / 31 * 360;
    return `${Object.values(colors)[i]} ${start}deg ${cursor}deg`;
  }).join(",");
  return `
    <div class="workbench-grid">
      <section>
        <section class="card pad">
          <div class="section-title"><div><h2>AI初判门店分层</h2><p>A类店是复制样本，E类店是失血风险；分层结果需要企业补充事实后形成共识。</p></div><span class="tag">31家门店</span></div>
        <div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(${segments})"><div class="donut-center"><strong>5</strong><span>A类门店</span></div></div>
          <div class="legend">
            ${[
              ["A", "A类高贡献门店", "5家 · 16%"],
              ["B", "B类一般贡献门店", "8家 · 26%"],
              ["C", "C类低贡献门店", "10家 · 32%"],
              ["D", "D类鸡肋门店", "5家 · 16%"],
              ["E", "E类失血门店", "3家 · 10%"],
            ].map(([key,label,value]) => `<div class="legend-row"><i class="legend-dot" style="background:${colors[key]}"></i><span>${label}</span><strong>${value}</strong></div>`).join("")}
          </div>
        </div>
          <div class="info-strip warn"><span class="info-icon">i</span><div>A类店占比仅16%。现有31家门店不能被视为同一模型均已验证成功，必须先找出复制画像与失败边界。</div></div>
        </section>
        <section class="card pad">
          <div class="section-title"><div><h2>门店分层共创表</h2><p>每一行都可以由顾问现场修正，修正记录会进入确认版报告。</p></div><button class="section-link" data-action="ask-classification">分层口径是什么？</button></div>
          ${segmentationWorkbenchTable()}
        </section>
      </section>
      <aside class="card pad co-create-card">
        <div class="section-title"><div><h2>共识记录</h2><p>重点记录AI初判与企业事实不一致的地方。</p></div><button class="section-link" data-action="accept-segmentation-ai">采纳AI分层</button></div>
        ${renderNanshanSpecialNote()}
        ${renderConsensusLog("现场修正记录", 7)}
      </aside>
    </div>
    <section class="grid-2">
      <article class="card pad">
        <div class="section-title"><div><h2>A类店复制画像</h2><p>确认后用于未来新店筛选与复盘。</p></div><span class="health good">复制样本</span></div>
        ${staticProfileRows([
          ["店型", "社区+办公复合街边店"], ["面积", "95-115㎡"], ["月租金", "4.2-5.3万"], ["月营收", "58-66万"],
          ["外卖占比", "28%-35%"], ["人力成本率", "20%-22%"], ["房租率", "7.5%-9%"], ["投资额", "70-78万"], ["回收期", "13-16个月"],
        ])}
      </article>
      <article class="card pad">
        <div class="section-title"><div><h2>D/E类问题边界</h2><p>不是所有低效店都直接止损，需结合战略用途和租约判断。</p></div><span class="health bad">风险边界</span></div>
        ${staticProfileRows([
          ["面积", "145-180㎡"], ["月租金", "7.8-10.5万"], ["外卖占比", "52%-63%"], ["人力成本率", "26%-29%"],
          ["房租率", "15%-18%"], ["投资额", "110-135万"], ["回收期", "超过30个月或无法回收"],
        ])}
      </article>
    </section>
    ${consensusStepActions("form-segmentation-consensus", "形成门店分层共识，进入关键变量推演", Boolean(state.storeSegmentationConsensus.ready || Object.keys(state.storeSegmentationConsensus.decisions || {}).length))}
  `;
}

function renderSimulation() {
  const result = simulationResult();
  const baseline = simulationResult({ ...state.simulation, rent: 5.2 });
  return `
    <div class="workbench-grid">
      <section class="card pad">
        <div class="section-title"><div><h2>关键变量推演面板</h2><p>把“这个位置很好”翻译成可计算的开店条件，现场挑战租金、面积、投资和营收假设。</p></div><span class="tag">实时推演</span></div>
        <div class="slider-grid">
          ${sliderField("area", "面积", state.simulation.area, 80, 180, 1, "㎡")}
          ${sliderField("rent", "月租金", state.simulation.rent, 3, 10, .1, "万")}
          ${sliderField("revenue", "稳定期月营收", state.simulation.revenue, 40, 80, 1, "万")}
          ${sliderField("investment", "总投资额", state.simulation.investment, 60, 140, 1, "万")}
          ${sliderField("delivery", "外卖占比", state.simulation.delivery, 20, 65, 1, "%")}
          ${sliderField("labor", "全职人数", state.simulation.labor, 4, 12, 1, "人")}
        </div>
        <div class="info-strip warn" style="margin-top:18px"><span class="info-icon">!</span><div>路演建议动作：把月租金从5.2万拖到6.5万，观察保本点、回本期、FLR和风险等级同步变化。</div></div>
      </section>
      <aside class="card pad co-create-card">
        <div class="section-title"><div><h2>推演结果</h2><p>简化模型用于现场决策讨论，不替代正式新店测算。</p></div><span class="health ${result.level}">${result.risk}</span></div>
        <div class="result-grid">
          ${resultCard("利润保本点", baseline.breakEven, result.breakEven, "万")}
          ${resultCard("回本期", baseline.payback, result.payback, "个月", 0)}
          ${resultCard("房租率", baseline.rentRate, result.rentRate, "%")}
          ${resultCard("FLR", baseline.flr, result.flr, "%")}
        </div>
        <div class="diagnosis-callout" style="margin-top:18px"><small>AI推演结论</small><p>${simulationConclusion(result)}</p></div>
        <div class="section-title small-title"><div><h2>顾问共识</h2><p>只有点击写入报告后，审批规则才会进入最终报告。</p></div></div>
        <div class="consensus-form">
          ${consensusTextarea("simulationConsensus", "conclusion", "本次推演结论", state.simulationConsensus.conclusion)}
          <div>
            <div class="form-label">是否写入新店审批规则</div>
            <div class="choice-row">
              <button class="choice-btn ${state.simulationConsensus.writeToReport ? "active" : ""}" data-action="select-simulation-write" data-choice="yes">是</button>
              <button class="choice-btn ${!state.simulationConsensus.writeToReport ? "active" : ""}" data-action="select-simulation-write" data-choice="no">否</button>
            </div>
          </div>
          ${consensusTextarea("simulationConsensus", "rule", "写入报告规则", state.simulationConsensus.rule)}
          <button class="btn btn-secondary" data-action="write-simulation-report">写入报告</button>
          ${state.simulationConsensus.written ? `<div class="info-strip"><span class="info-icon">✓</span><div>已写入报告：${escapeHtml(state.simulationConsensus.rule)}</div></div>` : ""}
        </div>
      </aside>
    </div>
    ${consensusStepActions("form-simulation-consensus", "形成推演共识，进入复制边界表", state.simulationConsensus.written)}
  `;
}

function renderBoundary(analysis) {
  const boundaries = analysis.boundaries.map((row) => ({ ...row, recommendation: state.boundaryOverrides[row.key] || row.recommendation }));
  return `
    <div class="info-strip"><span class="info-icon">i</span><div>建议边界主要来自A类店实际区间，并叠加课程经验参考。点击绿色单元格可直接调整，修改内容会同步进入最终报告。</div></div>
    <section class="card pad" style="margin-top:18px">
      <div class="section-title"><div><h2>${escapeHtml(state.goals.brand)}单店模型边界表</h2><p>这是本次共创最核心的成果。每个变量都必须明确：采纳、修改、特殊审批，还是写入报告。</p></div><button class="section-link" data-action="boundary-accept-all">采纳全部AI建议</button></div>
      <div class="table-wrap"><table class="data-table boundary-table"><thead><tr><th>边界变量</th><th>当前均值</th><th>本次建议</th><th>风险红线</th><th>决策用途</th><th>共创操作</th></tr></thead><tbody>
        ${boundaries.map((row) => `<tr><td><strong>${row.label}</strong><br><small class="row-muted">${boundaryActionLabel(row.key)}</small></td><td>${row.current}</td><td><input class="editable-boundary" data-boundary="${row.key}" value="${escapeAttr(row.recommendation)}" /></td><td>${row.redline}</td><td class="row-muted">${row.use}</td><td><div class="table-actions">${["采纳AI建议","修改边界","加入特殊审批","写入报告"].map((action)=>`<button class="mini-action ${state.boundaryConsensus.rowActions?.[row.key] === action ? "active" : ""}" data-action="boundary-row-action" data-boundary-key="${row.key}" data-boundary-action="${action}">${action}</button>`).join("")}</div></td></tr>`).join("")}
      </tbody></table></div>
    </section>
    <section class="grid-2">
      <article class="card pad">
        <div class="section-title"><div><h2>未来12个月开店策略</h2><p>在边界内优先复制，在边界外提高审批等级。</p></div></div>
        <div class="profile-list">
          <div class="profile-row"><span>优先复制</span><strong>${escapeHtml(state.goals.preferredFormat)}</strong></div>
          <div class="profile-row"><span>暂缓复制</span><strong>150㎡以上大店</strong></div>
          <div class="profile-row"><span>谨慎尝试</span><strong>商场小面积独立模型</strong></div>
          <div class="profile-row"><span>禁止动作</span><strong>为好商圈盲目放大面积和投资</strong></div>
        </div>
      </article>
      <article class="card pad">
        <div class="section-title"><div><h2>新店审批卡示例</h2><p>录入候选店数据后，可按同一边界逐项检查。</p></div></div>
        <div class="approval-card">
          <div class="approval-row header"><span>审批项</span><span>通过标准</span><span>结果</span></div>
          ${boundaries.filter((r) => ["area","revenue","profitBreakEven","rent","investment","payback","delivery"].includes(r.key)).map((r, i) => `<div class="approval-row"><span>${r.label}</span><span>${r.recommendation}</span><span class="${i < 5 ? "pass" : "fail"}">${i < 5 ? "✓ 通过" : "! 复核"}</span></div>`).join("")}
        </div>
      </article>
    </section>
    ${consensusStepActions("form-boundary-consensus", "确认边界表，进入90天行动", Object.keys(state.boundaryConsensus.rowActions || {}).length > 0)}
  `;
}

function renderActions(analysis) {
  const actions = actionPlan(analysis);
  return `
    <div class="workbench-grid">
      <section>
        <div class="diagnosis-callout"><small>行动原则</small><p>半天共创不追求列出100条建议，只确定最影响复制成功率的3-5个动作，并明确负责人和验证结果。</p></div>
        <section class="card pad" style="margin-top:18px">
          <div class="section-title"><div><h2>90天调优行动清单</h2><p>负责人可在交付后进一步调整。</p></div><span class="tag">${actions.length}项</span></div>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>优先级</th><th>行动</th><th>负责人</th><th>30天产出</th><th>90天目标</th></tr></thead><tbody>
            ${actions.map((item) => `<tr><td><span class="health ${item.priority === "P0" ? "bad" : "mid"}">${item.priority}</span></td><td><strong>${item.title}</strong></td><td>${item.owner}</td><td>${item.output30}</td><td>${item.target90}</td></tr>`).join("")}
          </tbody></table></div>
        </section>
        <section class="card pad">
          <div class="section-title"><div><h2>推进节奏</h2><p>每阶段只验证少数关键假设。</p></div></div>
          <div class="timeline">
            ${[
              ["1", "第1-2周", "统一31家门店数据口径，完成租赁、人力、投资和外卖费用校准。"],
              ["2", "第3-4周", "固化A类店画像、新店测算表和审批卡。"],
              ["3", "第5-8周", "处理E类店并优化D类店，形成一店一策。"],
              ["4", "第9-12周", "复盘首批调整效果，更新单店模型2.0。"],
            ].map(([n,t,p]) => `<div class="timeline-item"><div class="timeline-dot">${n}</div><div class="timeline-card"><div class="timeline-head"><strong>${t}</strong><span>阶段成果</span></div><p>${p}</p></div></div>`).join("")}
          </div>
        </section>
      </section>
      <aside class="card pad co-create-card">
        <div class="section-title"><div><h2>行动计划共识</h2><p>行动计划也需要企业确认，不能由AI直接写成最终承诺。</p></div><span class="tag">写入确认版报告</span></div>
        <div class="profile-list">
          <div class="profile-row"><span>A类店占比</span><strong>${pct(analysis.byClass.A.length / analysis.summary.count,0)} → ≥30%</strong></div>
          <div class="profile-row"><span>E类失血门店</span><strong>${analysis.byClass.E.length}家 → ≤1家</strong></div>
          <div class="profile-row"><span>平均FLR</span><strong>${pct(analysis.summary.flr)} → ≤70%</strong></div>
          <div class="profile-row"><span>平均保本点率</span><strong>${pct(analysis.summary.breakEvenRate)} → ≤68%</strong></div>
          <div class="profile-row"><span>新店审批覆盖</span><strong>0% → 100%</strong></div>
        </div>
        ${consensusTextarea("actionConsensus", "note", "顾问行动判断", state.actionConsensus.note)}
        <div class="info-strip warn" style="margin-top:16px"><span class="info-icon">!</span><div>目标值需要结合实际经营周期确认；系统不会自动替代企业做关店或投资决策。</div></div>
        ${renderConsensusLog("共识记录", 5)}
      </aside>
    </div>
    ${consensusStepActions("form-action-consensus", "形成行动共识，进入报告生成", Boolean(state.actionConsensus.note))}
  `;
}

function renderReport(analysis) {
  const quality = dataQuality(state.stores);
  const boundaries = analysis.boundaries.map((row) => ({ ...row, recommendation: state.boundaryOverrides[row.key] || row.recommendation }));
  const actions = actionPlan(analysis);
  const checks = allReportChecks();
  const allConfirmed = checks.every((item) => item.checked);
  return `
    <div class="report-toolbar">
      <div><strong>《米湘小碗菜单店模型快速诊断与调优报告》</strong><div class="form-hint">确认版 · 共10页以内 · 数据可信度${state.dataConsensus.formed ? "B级" : quality.grade}</div></div>
      <div style="display:flex;gap:9px"><button class="btn btn-secondary btn-sm" data-action="save">保存进度</button><button class="btn btn-primary btn-sm" data-action="generate-confirmed-report" ${allConfirmed ? "" : "disabled"}>生成确认版报告</button><button class="btn btn-secondary btn-sm" data-action="print-report" ${state.reportGenerated ? "" : "disabled"}>打印 / 导出PDF</button></div>
    </div>
    <section class="card pad">
      <div class="section-title"><div><h2>报告生成前确认清单</h2><p>所有核心结果必须经过“形成共识”，才允许生成确认版报告。</p></div><span class="tag">${checks.filter((i)=>i.checked).length}/${checks.length} 已确认</span></div>
      <div class="checklist-grid">
        ${checks.map((item)=>`<div class="check-item ${item.checked ? "done" : ""}"><span>${item.checked ? "✓" : "!"}</span><strong>${item.label}</strong></div>`).join("")}
      </div>
      ${!allConfirmed ? `<div class="info-strip warn" style="margin-top:16px"><span class="info-icon">!</span><div>请先完成顾问判断与企业共识。未确认项不会自动进入最终报告。</div></div>` : ""}
    </section>
    ${state.reportGenerated ? `<div class="report-document">
      ${reportPage(1, "一页纸结论", `<div class="report-kicker">CONFIRMED VERSION</div><div class="confirmed-badge">确认版</div><div class="report-conclusion">当前模型不是不能扩张，而是不能按现有重模型无差别扩张；下一步要找出A类店复制画像和D/E类问题边界。</div>${reportKeyTable(analysis)}${reportFooter(1)}`)}
      ${reportPage(2, "数据范围与可信度", `<div class="grid-2"><div>${reportMeta(state.goals)}</div><div class="quality-score"><div class="score-ring" style="--score:309.6deg"><strong>B级</strong></div><div class="score-copy"><h3>经营决策口径</h3><p>本报告不作为审计报告，结论用于现场经营决策共创。</p></div></div></div><div class="info-strip" style="margin-top:20px"><span class="info-icon">✓</span><div>${escapeHtml(reportItemValue("data-scope", "数据可信度：B级；本次报告口径：经营决策口径；报告边界：不作为审计报告。"))}</div></div>${reportFooter(2)}`)}
      ${reportPage(3, "单店模型体检盘", `<div class="grid-4">${healthWorkshopMetrics().map((m)=>`<div class="card metric-card"><div class="metric-label">${m.label}</div><div class="metric-value">${m.value}</div><span class="health ${m.health}">${healthLabel(m.health)}</span></div>`).join("")}</div><div class="diagnosis-callout" style="margin-top:22px"><small>确认结论</small><p>${escapeHtml(reportItemValue("health-core", "当前模型局部可复制，但需设红线。"))}</p></div>${reportFooter(3)}`)}
      ${reportPage(4, "门店分层结果", `<div class="grid-2"><div class="table-wrap"><table class="data-table"><thead><tr><th>类型</th><th>数量</th><th>占比</th></tr></thead><tbody>${[["A类高贡献",5,"16%"],["B类一般贡献",8,"26%"],["C类低贡献",10,"32%"],["D类鸡肋",5,"16%"],["E类失血",3,"10%"]].map((r)=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</tbody></table></div><div class="diagnosis-callout"><small>顾问修正</small><p>南山旗舰店调整为战略保留店，不作为复制样本，也暂不纳入E类止损清单。</p></div></div>${reportFooter(4)}`)}
      ${reportPage(5, "A类店复制画像", `<div class="grid-2"><div>${staticProfileRows([["店型","社区+办公复合街边店"],["面积","95-115㎡"],["月租金","4.2-5.3万"],["月营收","58-66万"],["外卖占比","28%-35%"],["人力成本率","20%-22%"],["房租率","7.5%-9%"],["投资额","70-78万"],["回收期","13-16个月"]])}</div><div class="diagnosis-callout"><small>确认版判断</small><p>A类店用于复制画像，但需结合租金红线和变量推演审批规则。</p></div></div>${reportFooter(5)}`)}
      ${reportPage(6, "D/E类失败边界", `<div class="grid-2"><div>${staticProfileRows([["面积","145-180㎡"],["月租金","7.8-10.5万"],["外卖占比","52%-63%"],["人力成本率","26%-29%"],["房租率","15%-18%"],["投资额","110-135万"],["回收期","超过30个月或无法回收"]])}</div><div class="diagnosis-callout" style="border-left-color:var(--red);background:var(--red-soft)"><small style="color:var(--red)">确认版风险</small><p>D/E类问题来自面积、租金、人力、投资和外卖结构共同抬高保本点。</p></div></div>${reportFooter(6)}`)}
      ${reportPage(7, "单店模型边界表", `<div class="table-wrap"><table class="data-table boundary-table"><thead><tr><th>变量</th><th>当前</th><th>建议</th><th>红线</th></tr></thead><tbody>${boundaries.map((r)=>`<tr><td>${r.label}</td><td>${r.current}</td><td>${r.recommendation}</td><td>${r.redline}</td></tr>`).join("")}</tbody></table></div>${reportFooter(7)}`)}
      ${reportPage(8, "新店审批规则", `<div class="diagnosis-callout"><small>变量推演写入</small><p>${escapeHtml(state.simulationConsensus.rule)}</p></div><div class="approval-card" style="margin-top:20px"><div class="approval-row header"><span>审批项</span><span>通过标准</span><span>结论</span></div>${boundaries.filter((r)=>["area","revenue","profitBreakEven","rent","investment","payback","delivery"].includes(r.key)).map((r)=>`<div class="approval-row"><span>${r.label}</span><span>${r.recommendation}</span><span>进入测算</span></div>`).join("")}</div>${reportFooter(8)}`)}
      ${reportPage(9, "90天行动计划", `<div class="table-wrap"><table class="data-table"><thead><tr><th>优先级</th><th>行动</th><th>负责人</th><th>90天目标</th></tr></thead><tbody>${actions.map((a)=>`<tr><td>${a.priority}</td><td>${a.title}</td><td>${a.owner}</td><td>${a.target90}</td></tr>`).join("")}</tbody></table></div>${reportFooter(9)}`)}
      ${reportPage(10, "本次报告边界", `<div class="grid-2">${[
        ["不作为审计报告", "本报告为经营决策共创口径。"],
        ["不直接判断具体新址", "需要商圈、人流、竞品和动线实勘。"],
        ["不做完整菜单工程", "需要菜品毛利、动销和制作工时数据。"],
        ["不替代关店决策", "系统输出风险与建议，最终由企业决策。"],
      ].map(([t,p])=>`<div class="card pad"><h3 style="font-size:14px;margin:0 0 8px">${t}</h3><p style="font-size:12px;color:var(--muted);line-height:1.7;margin:0">${p}</p></div>`).join("")}</div><div class="report-conclusion" style="font-size:18px;margin-top:30px">最终目标：让企业从“扩张靠感觉”，走向“按模型开店”。</div>${reportFooter(10)}`)}
    </div>` : `<div class="empty-state card"><strong>等待生成确认版报告</strong><p>完成上方确认清单后，点击“生成确认版报告”。</p></div>`}
    ${stepActions(7, "完成诊断", true)}
  `;
}

function renderAiSiteCalculation() {
  if (state.uploadedDataStatus === "calculating") {
    return `<div class="ai-calc-card loading"><div class="spinner"></div><div><strong>AI现场初算中</strong><p>正在生成数据体检、模型体检、门店分层和待讨论问题清单...</p></div></div>`;
  }
  return `<div class="ai-calc-card">
    <div class="section-title small-title"><div><h2>AI现场初算</h2><p>以下为未经现场共识的初判，不直接进入最终报告。</p></div><span class="health mid">初判</span></div>
    <div class="initial-grid">
      ${[
        ["数据体检初判", "核心字段完整，租赁、人力、外卖和投资额口径需校准。"],
        ["单店模型体检初判", "平均保本点率偏高，模型偏重，抗风险能力不足。"],
        ["门店分层初判", "A类5家、B类8家、C类10家、D类5家、E类3家。"],
        ["待讨论问题清单", "商场店费用口径、外卖真实贡献、新店爬坡期、战略保留店。"],
      ].map(([title, copy]) => `<div class="initial-card"><strong>${title}</strong><p>${copy}</p></div>`).join("")}
    </div>
  </div>`;
}

function renderRecalculationCard() {
  return `<div class="recalc-card">
    <div class="section-title small-title"><div><h2>修正口径后重算</h2><p>路演动作：修正房租和人力口径后点击重新计算，风险等级会发生变化。</p></div><button class="btn btn-secondary btn-sm" data-action="data-recalculate">重新计算</button></div>
    <div class="change-list">
      ${[
        ["利润保本点", "40.8万", state.dataConsensus.recalculated ? "42.6万" : "待重算"],
        ["FLR", "69.8%", state.dataConsensus.recalculated ? "72.5%" : "待重算"],
        ["风险等级", "中高", state.dataConsensus.recalculated ? "高" : "待重算"],
      ].map(([label, before, after]) => `<div class="change-row"><span>${label}</span><strong>${before} → <b class="${state.dataConsensus.recalculated ? "fail" : ""}">${after}</b></strong></div>`).join("")}
    </div>
  </div>`;
}

function canFormDataConsensus() {
  if (!state.dataConsensus.choice) return false;
  if (state.dataConsensus.choice === "修正口径后重算") return state.dataConsensus.recalculated;
  return true;
}

function consensusStepActions(action, label, enabled) {
  return `<div class="step-actions consensus-actions">
    <button class="btn btn-ghost" data-action="back" ${state.currentStep === 0 ? "disabled" : ""}>← 上一步</button>
    <div class="step-actions-right">
      <button class="btn btn-secondary" data-action="save">保存</button>
      <div>
        <button class="btn btn-primary" data-action="${action}" ${enabled ? "" : "disabled"}>${label} →</button>
        ${enabled ? "" : `<div class="disabled-tip">请先完成顾问判断与企业共识</div>`}
      </div>
    </div>
  </div>`;
}

function consensusTextarea(group, field, label, value) {
  return `<label class="form-field full"><span class="form-label">${label}</span><textarea class="textarea" data-consensus-group="${group}" data-consensus-field="${field}">${escapeHtml(value)}</textarea></label>`;
}

function healthWorkshopMetrics() {
  return [
    { label: "平均月营收", value: "54.8万", note: "收入不是唯一问题", health: "mid", bar: 70 },
    { label: "利润保本点", value: "42.6万", note: "保本点偏高", health: "bad", bar: 78 },
    { label: "现金流保本点", value: "35.4万", note: "现金安全线", health: "mid", bar: 64 },
    { label: "保本点 / 营收", value: "77.7%", note: "抗风险不足", health: "bad", bar: 78 },
    { label: "食材成本率", value: "35.9%", note: "基本可控", health: "mid", bar: 54 },
    { label: "人力成本率", value: "24.8%", note: "接近红线", health: "mid", bar: 74 },
    { label: "房租成本率", value: "11.8%", note: "高于复制样本", health: "bad", bar: 76 },
    { label: "FLR合计", value: "72.5%", note: "暂停无差别复制", health: "bad", bar: 82 },
    { label: "外卖占比", value: "42%", note: "需独立核算", health: "mid", bar: 63 },
    { label: "平均投资回收期", value: "23个月", note: "接近慎开区间", health: "mid", bar: 64 },
  ];
}

function segmentationRows() {
  return [
    { key: "sz-tech", store: "深圳科技园店", ai: "A类高贡献店", defaultDecision: "复制样本" },
    { key: "gz-tianhe", store: "广州天河社区店", ai: "A类高贡献店", defaultDecision: "复制样本" },
    { key: "sz-longhua", store: "深圳龙华壹方店", ai: "E类失血店", defaultDecision: "止损评估店" },
    { key: "dg-wanda", store: "东莞万达店", ai: "E类失血店", defaultDecision: "止损评估店" },
    { key: "nanshan-flagship", store: "南山旗舰店", ai: "D类鸡肋店", defaultDecision: "鸡肋观察店" },
  ];
}

function segmentationWorkbenchTable() {
  const actions = ["确认为复制样本", "改为爬坡观察店", "改为战略保留店", "改为租金重谈店", "改为止损评估店"];
  return `<div class="table-wrap"><table class="data-table segment-table"><thead><tr><th>门店</th><th>AI初判</th><th>当前状态</th><th>顾问操作</th></tr></thead><tbody>
    ${segmentationRows().map((row) => {
      const decision = state.storeSegmentationConsensus.decisions?.[row.key];
      return `<tr><td><strong>${row.store}</strong></td><td><span class="tag">${row.ai}</span></td><td>${decision ? `<span class="health mid">顾问修正</span><br><small>${escapeHtml(decision)}</small>` : `<span class="health good">AI初判</span><br><small>${row.defaultDecision}</small>`}</td><td><div class="table-actions">${actions.map((action)=>`<button class="mini-action ${decision === action.replace("改为","").replace("确认为","") ? "active" : ""}" data-action="segment-store-action" data-store-key="${row.key}" data-store-name="${row.store}" data-decision="${action}">${action}</button>`).join("")}</div></td></tr>`;
    }).join("")}
  </tbody></table></div>`;
}

function renderNanshanSpecialNote() {
  const decision = state.storeSegmentationConsensus.decisions?.["nanshan-flagship"];
  if (decision !== "战略保留店") return `<div class="empty-note">路演动作：点击“南山旗舰店 / 改为战略保留店”，系统会记录企业事实与顾问判断。</div>`;
  return `<div class="info-strip"><span class="info-icon">✓</span><div><strong>南山旗舰店已顾问修正</strong><br>企业补充：该店承担品牌展示和招商接待，不作为未来复制样本，但暂不进入止损清单。<br>顾问判断：战略保留店，不纳入A类复制画像，不纳入E类止损清单。</div></div>`;
}

function staticProfileRows(rows) {
  return `<div class="profile-list">${rows.map(([label, value]) => `<div class="profile-row"><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>`;
}

function sliderField(key, label, value, min, max, step, unit) {
  return `<label class="range-field"><span><strong>${label}</strong><em>${Number(value).toFixed(step < 1 ? 1 : 0)}${unit}</em></span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-sim="${key}"/></label>`;
}

function simulationResult(input = state.simulation) {
  const rentDelta = Number(input.rent) - 5.2;
  const revenueDelta = Number(input.revenue) - 58;
  const areaDelta = Number(input.area) - 115;
  const investmentDelta = Number(input.investment) - 78;
  const deliveryDelta = Number(input.delivery) - 35;
  const laborDelta = Number(input.labor) - 7;
  const breakEven = 34.8 + rentDelta * 3.69 + areaDelta * .05 + investmentDelta * .03 + deliveryDelta * .08 + laborDelta * .7 - revenueDelta * .1;
  const payback = 16 + rentDelta * 5.38 + investmentDelta * .25 - revenueDelta * .25 + deliveryDelta * .1 + laborDelta * .5;
  const rentRate = Number(input.rent) / Math.max(Number(input.revenue), 1) * 100;
  const flr = 67 + rentDelta * 3.08 + deliveryDelta * .1 + laborDelta * 1.2 + areaDelta * .02 - revenueDelta * .08;
  const risk = flr > 70 || payback > 21 || rentRate > 10.5 ? "高风险" : flr > 68 || payback > 18 || rentRate > 9.5 ? "需特殊审批" : "可复制";
  const level = risk === "可复制" ? "good" : risk === "需特殊审批" ? "mid" : "bad";
  return {
    breakEven: roundOne(breakEven),
    payback: Math.round(payback),
    rentRate: roundOne(rentRate),
    flr: Math.round(flr),
    risk,
    level,
  };
}

function resultCard(label, before, after, unit, digits = 1) {
  const changed = String(before) !== String(after);
  const formattedBefore = Number(before).toFixed(digits).replace(/\.0$/, "");
  const formattedAfter = Number(after).toFixed(digits).replace(/\.0$/, "");
  return `<div class="result-card ${changed ? "changed" : ""}"><span>${label}</span><strong>${formattedAfter}${unit}</strong><small>${changed ? `${formattedBefore}${unit} → ${formattedAfter}${unit}` : "基准状态"}</small></div>`;
}

function simulationConclusion(result) {
  if (result.risk === "高风险") return "当前方案不建议直接开。如果月租金提高到6.5万，则稳定期月营收至少需要达到65万，且投资额需控制在80万以内，回本期才有机会回到18个月以内。";
  if (result.risk === "需特殊审批") return "当前方案仍有机会，但需要进入特殊审批，必须补充保守营收情景、租金谈判空间和投资压缩方案。";
  return "当前方案处于可复制区间，但仍需按A类店画像核对商圈、面积和人力配置。";
}

function boundaryActionLabel(key) {
  return state.boundaryConsensus.rowActions?.[key] || "待共创";
}

function renderConsensusLog(title = "共识记录", limit = 5) {
  const items = (state.consensusLog || []).slice(-limit).reverse();
  if (!items.length) return `<div class="consensus-log"><strong>${title}</strong><div class="empty-note">尚无共识记录。每次形成共识或顾问修正，都会自动记录在这里。</div></div>`;
  return `<div class="consensus-log"><strong>${title}</strong>${items.map((item)=>`<div class="log-item">${escapeHtml(item)}</div>`).join("")}</div>`;
}

function reportItemValue(key, fallback) {
  return state.reportItems.find((item) => item.key === key)?.value || fallback;
}

function reportPage(number, title, content) {
  return `<section class="report-page"><div class="report-kicker">${String(number).padStart(2,"0")} / 10</div><h2>${title}</h2>${content}</section>`;
}

function reportFooter(page) { return `<div class="report-footer"><span>${escapeHtml(state.goals.brand)} · 单店模型快速诊断</span><span>${page} / 10</span></div>`; }

function reportMeta(g) {
  return `<div class="profile-list"><div class="profile-row"><span>企业</span><strong>${escapeHtml(g.company)}</strong></div><div class="profile-row"><span>品牌</span><strong>${escapeHtml(g.brand)}</strong></div><div class="profile-row"><span>品类</span><strong>${escapeHtml(g.category)}</strong></div><div class="profile-row"><span>门店范围</span><strong>${state.stores.length}家</strong></div><div class="profile-row"><span>扩张目标</span><strong>${escapeHtml(g.expansionTarget)}</strong></div></div>`;
}

function reportKeyTable(analysis) {
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>关键判断</th><th>结论</th></tr></thead><tbody><tr><td>是否适合按现有模型快速扩张</td><td><strong>不建议</strong></td></tr><tr><td>最值得复制的店型</td><td>${escapeHtml(analysis.aProfile.storeType)} · ${analysis.aProfile.area}㎡</td></tr><tr><td>当前最大风险</td><td>保本点高、FLR高、问题店比例偏高</td></tr><tr><td>90天优先动作</td><td>处理E类店、固化A类画像、建立新店测算</td></tr></tbody></table></div>`;
}

function profileCard(title, profile, level) {
  const rows = [
    ["店型", profile.storeType], ["面积", `${profile.area}㎡`], ["月营收", `${profile.revenue}万`],
    ["月租赁成本", `${profile.rent}万`], ["外卖占比", profile.delivery], ["人力成本率", profile.labor],
    ["房租成本率", profile.rentRate], ["投资额", `${profile.investment}万`], ["回收期", `${profile.payback}个月`],
  ];
  return `<div style="border:1px solid var(--line);border-radius:13px;padding:15px"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px"><strong style="font-size:13px">${title}</strong><span class="health ${level}">${level === "good" ? "复制样本" : "风险样本"}</span></div><div class="profile-list">${rows.map(([l,v])=>`<div class="profile-row"><span>${l}</span><strong>${escapeHtml(String(v))}</strong></div>`).join("")}</div></div>`;
}

function triangleRows(analysis) {
  const s = analysis.summary;
  const aCount = analysis.byClass.A.length;
  const aShare = aCount / Math.max(s.count, 1);
  const rows = [
    ["能盈利", `现金贡献率 ${pct(s.cashProfitRate)}`, s.cashProfitRate >= .12 ? "合格" : "偏弱", "决定单店是否能持续为公司贡献"],
    ["可复制", `A类样本 ${aCount}/${s.count}家`, aShare >= .3 ? "充足" : "不足", "决定是否已经找到稳定复制样本"],
    ["抗风险", `保本点率 ${pct(s.breakEvenRate)}`, s.breakEvenRate <= .6 ? "稳健" : "承压", "决定收入波动时的生存空间"],
  ];
  return `<div class="profile-list">${rows.map(([l,v,h,n])=>`<div class="profile-row"><span><b style="color:var(--ink)">${l}</b><br><small>${n}</small></span><strong>${v}<br><small class="${["合格", "充足", "稳健"].includes(h) ? "pass" : "fail"}">${h}</small></strong></div>`).join("")}</div>`;
}

function storePreviewTable(stores, showClass) {
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${showClass ? "<th>分层</th>" : ""}<th>门店</th><th>城市</th><th>店型</th><th class="numeric">面积</th><th class="numeric">月营收</th><th class="numeric">外卖</th><th class="numeric">FLR</th><th class="numeric">现金贡献</th><th class="numeric">回收期</th></tr></thead><tbody>${stores.map((s)=>`<tr>${showClass ? `<td><span class="class-badge class-${s.classification}">${s.classification}</span></td>` : ""}<td><strong>${escapeHtml(s.storeName)}</strong></td><td>${escapeHtml(s.city)}</td><td class="row-muted">${escapeHtml(s.storeType)}</td><td class="numeric">${s.area}㎡</td><td class="numeric">${s.revenue.toFixed(1)}万</td><td class="numeric">${pct(s.deliveryRate,0)}</td><td class="numeric">${pct(s.flr,1)}</td><td class="numeric ${s.cashProfitRate < 0 ? "fail" : ""}">${pct(s.cashProfitRate,1)}</td><td class="numeric">${s.expectedPayback.toFixed(0)}月</td></tr>`).join("")}</tbody></table></div>`;
}

function stepActions(backOffset, nextLabel, final = false) {
  return `<div class="step-actions"><button class="btn btn-ghost" data-action="back" ${state.currentStep === 0 ? "disabled" : ""}>← 上一步</button><div class="step-actions-right"><button class="btn btn-secondary" data-action="save">保存</button>${final ? `<button class="btn btn-primary" data-action="print-report">打印报告</button>` : `<button class="btn btn-primary" data-action="next">${nextLabel} →</button>`}</div></div>`;
}

function inputField(key, label, value, hint, full = false) {
  return `<label class="form-field ${full ? "full" : ""}"><span class="form-label">${label}<small class="form-hint">${hint}</small></span><input class="input" data-goal="${key}" value="${escapeAttr(value)}" /></label>`;
}

function numberField(key, label, value, unit) {
  return `<label class="form-field"><span class="form-label">${label}</span><span class="input-with-unit"><input class="input" type="number" data-goal="${key}" value="${Number(value)}" /><i class="input-unit">${unit}</i></span></label>`;
}

function textareaField(key, label, value) {
  return `<label class="form-field"><span class="form-label">${label}</span><textarea class="textarea" data-goal="${key}">${escapeHtml(value)}</textarea></label>`;
}

function renderAssistant(analysis) {
  const suggestions = assistantSuggestions();
  return `<aside class="assistant-drawer ${state.assistantOpen ? "open" : ""}"><div class="drawer-head"><div><strong>单店模型助手</strong><div class="form-hint">结合当前页面和已载入数据回答</div></div><button class="icon-btn" data-action="close-assistant">×</button></div><div class="drawer-context">当前：${steps[state.currentStep].label} · ${state.stores.length}家门店</div><div class="chat-log" id="chat-log">${state.chat.map((m)=>`<div class="bubble ${m.role === "ai" ? "ai" : "user"}">${escapeHtml(m.text)}</div>`).join("")}</div><div class="suggestions">${suggestions.map((s)=>`<button class="suggestion" data-prompt="${escapeAttr(s)}">${s}</button>`).join("")}</div><form class="chat-form" id="chat-form"><input class="input" name="message" placeholder="例如：为什么保本点偏高？" autocomplete="off"/><button class="btn btn-primary btn-sm" type="submit">发送</button></form></aside>`;
}

function assistantSuggestions() {
  const byStep = [
    ["这次能得到什么？", "需要准备哪些数据？"],
    ["为什么只能分析一个品牌？", "帮我完善本次目标"],
    ["为什么数据是B级？", "租金口径怎么统一？"],
    ["为什么保本点偏高？", "FLR代表什么？"],
    ["A-E类怎么划分？", "A类店为什么值得复制？"],
    ["租金超过红线还能开吗？", "保守情景怎么推演？"],
    ["红线是怎么生成的？", "为什么面积不能越大越好？"],
    ["先做哪三个动作？", "E类店是否应该直接关？"],
    ["帮我总结报告", "报告不能用于什么？"],
  ];
  return byStep[state.currentStep];
}

function assistantReply(prompt, analysis) {
  const s = analysis.summary;
  if (/保本点/.test(prompt)) return `当前平均利润保本点为${money(s.profitBreakEven)}，约占稳定期营收的${pct(s.breakEvenRate)}。主要原因是人力、租赁等固定成本偏重，同时外卖相关变动费用压缩了贡献空间。建议先拆分最低人员配置、租赁成本和外卖损益。`;
  if (/FLR/i.test(prompt)) return `FLR是食材（Food）、人力（Labor）和租赁（Rent）三项成本率之和。当前约为${pct(s.flr)}。它适合做模型体检，但不能脱离品类、店型和顾客价值单独判断。`;
  if (/A-E|划分|分层/.test(prompt)) return "A/B/C按现金贡献率分层；D类是门店自身还能产生安全贡献、但扣除公司管理费用后为负；E类连门店安全贡献都为负。这样能区分低贡献、鸡肋和真正失血的门店。";
  if (/B级|可信/.test(prompt)) return "当前核心字段完整，但租赁成本是否含物业与推广费、人力是否含宿舍与外包、外卖是否按折后实收拆分，仍需要现场核实，因此标记为B级。";
  if (/红线|生成/.test(prompt)) return "边界首先来自A类门店的实际区间，再参考课程中的保本点率、FLR和回收期经验值。它是共创建议，不是行业统一标准；绿色单元格可以直接调整。";
  if (/面积/.test(prompt)) return "最佳面积不是越小越好，也不是越大越好。它需要同时满足高峰承接、顾客体验、最低人员配置、坪效和投资回收期。多出来的面积如果不能产生对应营收，会持续增加人力、租金和能源成本。";
  if (/E类|直接关/.test(prompt)) return "不能只根据分层自动关店。E类应进入止损评估，再结合租约、违约金、改善空间和现金流测算，形成关停、重谈或改造的一店一策。";
  if (/准备|数据/.test(prompt)) return "至少准备近6个月的门店实收、堂食/外卖结构、食材、人力、租赁、投资、面积与座位数。最好补充物业费、推广费、外卖平台费用和开业时间。";
  if (/总结|得到什么/.test(prompt)) return `当前诊断将交付A类复制画像、D/E类失败边界、11项模型边界、新店审批卡、90天行动计划和10页分析报告。`;
  if (/一个品牌/.test(prompt)) return "因为不同品牌、街边店与商场店的客群、菜单、面积和成本结构可能完全不同。半天版必须先锁定一个主模型，才能避免把不可比门店平均在一起。";
  return "我会根据当前数据给出经营解释，但关键结论仍需结合企业实际情况判断。你可以继续追问指标口径、门店分层、复制边界或行动建议。";
}

function healthConclusion(analysis) {
  const s = analysis.summary;
  const aRate = analysis.byClass.A.length / Math.max(s.count, 1);
  return `${state.goals.brand}当前并非单纯的收入问题，而是模型偏重、复制样本不足。平均保本点约占稳定期营收的${pct(s.breakEvenRate)}，A类店仅占${pct(aRate,0)}；不建议按现有混合模型快速扩张，应优先固化${analysis.aProfile.area}㎡左右的${analysis.aProfile.storeType}模型。`;
}

function healthLabel(level) { return level === "good" ? "健康" : level === "mid" ? "需关注" : "高风险"; }
function className(key) { return ({ A:"A类 高贡献", B:"B类 一般贡献", C:"C类 低贡献", D:"D类 鸡肋", E:"E类 失血" })[key]; }
function roundOne(value) { return Math.round(Number(value) * 10) / 10; }

document.addEventListener("click", async (event) => {
  const stepButton = event.target.closest("[data-step]");
  if (stepButton) return goToStep(Number(stepButton.dataset.step));
  const actionElement = event.target.closest("[data-action]");
  const action = actionElement?.dataset.action;
  if (!action) return;
  if (action === "next") return completeAndMove(1);
  if (action === "back") return goToStep(Math.max(0, state.currentStep - 1));
  if (action === "goto-data") return goToStep(2);
  if (action === "save") return saveAndToast();
  if (action === "upload") return fileInput.click();
  if (action === "simulate-upload") return simulateUpload();
  if (action === "download-template") return downloadTemplate();
  if (action === "reset-sample") { state.stores = sampleStores; state.dataSource = "米湘小碗菜示例数据"; state.importedAt = null; state.boundaryOverrides = {}; state.uploadedDataStatus = "calculated"; resetConsensusFrom(2); saveState(); render(); return showToast("已恢复示例数据"); }
  if (action === "open-assistant") { state.assistantOpen = true; render(); return; }
  if (action === "close-assistant") { state.assistantOpen = false; render(); return; }
  if (action === "explain-data") return openAssistantWith("为什么数据是B级？");
  if (action === "ask-classification") return openAssistantWith("A-E类怎么划分？");
  if (action === "select-data-consensus") { state.dataConsensus.choice = actionElement.dataset.choice; state.dataConsensus.formed = false; saveState(); render(); return; }
  if (action === "data-recalculate") return recalculateDataConsensus();
  if (action === "form-data-consensus") return formDataConsensus();
  if (action === "select-health-consensus") { state.healthConsensus.option = actionElement.dataset.choice; state.healthConsensus.final = actionElement.dataset.choice; state.healthConsensus.formed = false; saveState(); render(); return; }
  if (action === "form-health-consensus") return formHealthConsensus();
  if (action === "segment-store-action") return reviseStoreSegmentation(actionElement);
  if (action === "accept-segmentation-ai") return acceptSegmentationAi();
  if (action === "form-segmentation-consensus") return formSegmentationConsensus();
  if (action === "select-simulation-write") { state.simulationConsensus.writeToReport = actionElement.dataset.choice === "yes"; state.simulationConsensus.written = false; saveState(); render(); return; }
  if (action === "write-simulation-report") return writeSimulationReport();
  if (action === "form-simulation-consensus") return formSimulationConsensus();
  if (action === "boundary-row-action") return setBoundaryRowAction(actionElement);
  if (action === "boundary-accept-all") return acceptAllBoundaries(getAnalysis());
  if (action === "form-boundary-consensus") return formBoundaryConsensus();
  if (action === "form-action-consensus") return formActionConsensus();
  if (action === "generate-confirmed-report") return generateConfirmedReport();
  if (action === "print-report") return window.print();
  if (action === "complete") return showToast("本次诊断已完成");
});

document.addEventListener("input", (event) => {
  const goal = event.target.dataset.goal;
  if (goal) {
    state.goals[goal] = event.target.type === "number" ? Number(event.target.value) : event.target.value;
    saveState();
  }
  const boundary = event.target.dataset.boundary;
  if (boundary) {
    state.boundaryOverrides[boundary] = event.target.value;
    state.boundaryConsensus.formed = false;
    saveState();
  }
  const group = event.target.dataset.consensusGroup;
  const field = event.target.dataset.consensusField;
  if (group && field && state[group]) {
    state[group][field] = event.target.value;
    if (Object.prototype.hasOwnProperty.call(state[group], "formed")) state[group].formed = false;
    saveState();
  }
  const simKey = event.target.dataset.sim;
  if (simKey) {
    state.simulation[simKey] = Number(event.target.value);
    state.simulationConsensus.formed = false;
    state.simulationConsensus.written = false;
    saveState();
    render();
  }
});

document.addEventListener("click", (event) => {
  const prompt = event.target.dataset.prompt;
  if (prompt) sendChat(prompt);
});

document.addEventListener("submit", (event) => {
  if (event.target.id !== "chat-form") return;
  event.preventDefault();
  const input = new FormData(event.target).get("message")?.trim();
  if (input) sendChat(input);
});

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  try {
    let rows;
    if (file.name.toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(await file.text());
      rows = Array.isArray(parsed) ? parsed : parsed.stores;
    } else if (file.name.toLowerCase().endsWith(".csv")) {
      rows = mapImportedRows(parseCsv(await file.text()));
    } else if (file.name.toLowerCase().endsWith(".xlsx")) {
      rows = await parseXlsx(file);
    }
    if (!Array.isArray(rows) || !rows.length) throw new Error("没有识别到有效门店数据");
    state.stores = rows.map(normalizeStore);
    state.dataSource = file.name;
    state.importedAt = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
    state.boundaryOverrides = {};
    state.uploadedDataStatus = "calculating";
    resetConsensusFrom(2);
    saveState();
    render();
    showToast(`已导入 ${rows.length} 家门店，AI正在初算`);
    finishAiCalculation();
  } catch (error) {
    showToast(`导入失败：${error.message}`);
  } finally {
    fileInput.value = "";
  }
});

function simulateUpload() {
  state.stores = sampleStores;
  state.dataSource = "米湘小碗菜现场上传数据.xlsx";
  state.importedAt = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  state.uploadedDataStatus = "calculating";
  state.boundaryOverrides = {};
  resetConsensusFrom(2);
  saveState();
  render();
  showToast("已模拟上传，AI正在现场初算");
  finishAiCalculation();
}

function finishAiCalculation() {
  setTimeout(() => {
    state.uploadedDataStatus = "calculated";
    saveState();
    render();
    showToast("AI现场初算已完成");
  }, 850);
}

function recalculateDataConsensus() {
  state.dataConsensus.recalculated = true;
  state.dataConsensus.formed = false;
  addConsensusLog("顾问修正：房租补入物业费/推广费，人力补入宿舍费、社保和奖金；利润保本点40.8万→42.6万，FLR 69.8%→72.5%，风险等级中高→高。");
  saveState();
  render();
}

function formDataConsensus() {
  if (!canFormDataConsensus()) return showToast("请先完成顾问判断与企业共识");
  state.dataConsensus.formed = true;
  addReportItem("data-scope", "数据范围与可信度", "数据可信度：B级；本次报告口径：经营决策口径；报告边界：不作为审计报告。");
  addConsensusLog("企业确认：数据可信度B级，本次报告采用经营决策口径，不作为审计报告。");
  markStepComplete(2);
  saveState();
  goToStep(3, { force: true });
}

function formHealthConsensus() {
  if (!state.healthConsensus.option) return showToast("请先完成顾问判断与企业共识");
  state.healthConsensus.formed = true;
  const conclusion = "当前模型不是不能扩张，而是不能按现有重模型无差别扩张；下一步要找出A类店复制画像和D/E类问题边界。";
  addReportItem("health-core", "核心结论", conclusion);
  addConsensusLog(`顾问判断：${conclusion}`);
  markStepComplete(3);
  saveState();
  goToStep(4, { force: true });
}

function reviseStoreSegmentation(element) {
  const key = element.dataset.storeKey;
  const store = element.dataset.storeName;
  const action = element.dataset.decision;
  const decision = action.replace("改为", "").replace("确认为", "");
  state.storeSegmentationConsensus.decisions = { ...(state.storeSegmentationConsensus.decisions || {}), [key]: decision };
  state.storeSegmentationConsensus.ready = true;
  state.storeSegmentationConsensus.formed = false;
  if (key === "nanshan-flagship" && decision === "战略保留店") {
    addConsensusLog("顾问修正：南山旗舰店由D类鸡肋店调整为战略保留店，不纳入复制样本。");
  } else {
    addConsensusLog(`顾问修正：${store}调整为${decision}。`);
  }
  saveState();
  render();
}

function acceptSegmentationAi() {
  state.storeSegmentationConsensus.ready = true;
  state.storeSegmentationConsensus.formed = false;
  addConsensusLog("企业确认：采纳AI门店分层初判，并保留顾问逐店修正入口。");
  saveState();
  render();
}

function formSegmentationConsensus() {
  if (!state.storeSegmentationConsensus.ready && !Object.keys(state.storeSegmentationConsensus.decisions || {}).length) return showToast("请先完成顾问判断与企业共识");
  state.storeSegmentationConsensus.formed = true;
  addReportItem("segmentation", "门店分层结果", "A类5家、B类8家、C类10家、D类5家、E类3家；南山旗舰店为战略保留店，不作为复制样本。");
  addConsensusLog("写入报告：A类店复制画像与D/E类问题边界已确认。");
  markStepComplete(4);
  saveState();
  goToStep(5, { force: true });
}

function writeSimulationReport() {
  if (!state.simulationConsensus.writeToReport) return showToast("当前选择为不写入报告");
  state.simulationConsensus.written = true;
  state.simulationConsensus.formed = false;
  addReportItem("simulation-rule", "变量推演审批规则", state.simulationConsensus.rule);
  addConsensusLog(`企业确认：${state.simulationConsensus.rule}`);
  saveState();
  render();
}

function formSimulationConsensus() {
  if (!state.simulationConsensus.written) return showToast("请先将推演规则写入报告");
  state.simulationConsensus.formed = true;
  addConsensusLog("写入报告：关键变量推演结论已确认。");
  markStepComplete(5);
  saveState();
  goToStep(6, { force: true });
}

function setBoundaryRowAction(element) {
  const key = element.dataset.boundaryKey;
  const action = element.dataset.boundaryAction;
  state.boundaryConsensus.rowActions = { ...(state.boundaryConsensus.rowActions || {}), [key]: action };
  state.boundaryConsensus.formed = false;
  addConsensusLog(`边界共创：${key} 已标记为“${action}”。`);
  saveState();
  render();
}

function acceptAllBoundaries(analysis) {
  state.boundaryConsensus.rowActions = Object.fromEntries(analysis.boundaries.map((row) => [row.key, "采纳AI建议"]));
  state.boundaryConsensus.formed = false;
  addConsensusLog("顾问判断：单店模型边界表采纳AI建议，特殊审批规则另行写入。");
  saveState();
  render();
}

function formBoundaryConsensus() {
  if (!Object.keys(state.boundaryConsensus.rowActions || {}).length) return showToast("请先完成顾问判断与企业共识");
  state.boundaryConsensus.formed = true;
  addReportItem("boundary", "单店模型边界表", "面积、租金、营收、投资、外卖和回本周期边界已确认；超过5.5万租金进入老板审批。");
  addConsensusLog("写入报告：单店模型边界表已确认。");
  markStepComplete(6);
  saveState();
  goToStep(7, { force: true });
}

function formActionConsensus() {
  if (!state.actionConsensus.note) return showToast("请先完成顾问判断与企业共识");
  state.actionConsensus.formed = true;
  addReportItem("action-plan", "90天行动计划", state.actionConsensus.note);
  addConsensusLog("写入报告：90天行动计划已确认。");
  markStepComplete(7);
  saveState();
  goToStep(8, { force: true });
}

function generateConfirmedReport() {
  const checks = allReportChecks();
  if (!checks.every((item) => item.checked)) return showToast("请先完成顾问判断与企业共识");
  state.reportGenerated = true;
  addConsensusLog("写入报告：确认版报告已生成。");
  markStepComplete(8);
  saveState();
  render();
  showToast("确认版报告已生成");
}

function addConsensusLog(message) {
  const time = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  state.consensusLog = [...(state.consensusLog || []), `[${time}] ${message}`].slice(-30);
}

function addReportItem(key, title, value) {
  const next = (state.reportItems || []).filter((item) => item.key !== key);
  next.push({ key, title, value });
  state.reportItems = next;
}

function markStepComplete(index) {
  if (!state.completed.includes(index)) state.completed.push(index);
}

function resetConsensusFrom(stepIndex) {
  CONSENSUS_FLOW.filter((item) => item.step >= stepIndex).forEach((item) => {
    if (state[item.key]) state[item.key].formed = false;
  });
  state.reportGenerated = false;
}

function goToStep(index) {
  const target = Math.max(0, Math.min(index, steps.length - 1));
  if (target > maxUnlockedStep() && target > state.currentStep) {
    showToast("请先完成顾问判断与企业共识");
    return;
  }
  state.currentStep = target;
  saveState();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function completeAndMove(offset) {
  markStepComplete(state.currentStep);
  goToStep(state.currentStep + offset);
}

function saveAndToast() { saveState(); showToast("进度已保存"); }

function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1800);
}

function openAssistantWith(prompt) {
  state.assistantOpen = true;
  state.chat.push({ role: "user", text: prompt });
  state.chat.push({ role: "ai", text: assistantReply(prompt, getAnalysis()) });
  saveState();
  render();
}

function sendChat(prompt) {
  state.chat.push({ role: "user", text: prompt });
  state.chat.push({ role: "ai", text: assistantReply(prompt, getAnalysis()) });
  saveState();
  render();
  setTimeout(() => document.querySelector("#chat-log")?.scrollTo({ top: 99999, behavior: "smooth" }), 20);
}

function downloadTemplate() {
  const example = sampleStores.slice(0, 3).map((s) => [
    s.storeName, s.city, s.storeType, s.area, s.seats, s.openDate, s.revenue,
    pct(s.dineInRate,0), pct(s.deliveryRate,0), pct(s.foodRate,1), pct(s.laborRate,1), pct(s.rentRate,1), s.investment, s.expectedPayback,
  ]);
  const content = "\ufeff" + [templateHeaders, ...example].map((row) => row.map(csvEscape).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "单店模型门店经营数据模板.csv";
  link.click();
  URL.revokeObjectURL(url);
  showToast("模板已下载");
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); if (row.some((v) => v.trim())) rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  row.push(cell); if (row.some((v) => v.trim())) rows.push(row);
  const headers = rows.shift().map((h) => h.trim().replace(/^\ufeff/, ""));
  return rows.map((values) => Object.fromEntries(headers.map((h, i) => [h, values[i]?.trim() ?? ""])));
}

function mapImportedRows(rows) {
  const aliasEntries = Object.entries(fieldAliases);
  return rows.map((row) => {
    const normalized = {};
    for (const [key, aliases] of aliasEntries) {
      const found = aliases.find((alias) => Object.prototype.hasOwnProperty.call(row, alias));
      if (found) normalized[key] = row[found];
    }
    return normalized;
  });
}

async function parseXlsx(file) {
  const base64 = await fileToBase64(file);
  const response = await fetch("/api/parse-xlsx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: file.name, data: base64 }),
  });
  if (!response.ok) throw new Error("XLSX解析服务不可用，请使用标准CSV模板");
  const result = await response.json();
  if (result.error) throw new Error(result.error);
  return mapImportedRows(result.rows || []);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function csvEscape(value) {
  const str = String(value ?? "");
  return /[",\n]/.test(str) ? `"${str.replaceAll('"','""')}"` : str;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (ch) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" })[ch]);
}
function escapeAttr(value) { return escapeHtml(value); }

render();
