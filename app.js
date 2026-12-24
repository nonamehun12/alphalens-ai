const PRESETS = {
  semi: {
    name: "AI Semiconductor Leader",
    price: 145,
    revenue: 130,
    cagr: 24,
    fcfMargin: 44,
    wacc: 10.5,
    tgr: 3.5,
    shares: 24.5,
    netDebt: -28,
    expReturn: 18,
    vol: 42,
  },
  cloud: {
    name: "Enterprise Cloud Compounder",
    price: 425,
    revenue: 255,
    cagr: 13.5,
    fcfMargin: 33,
    wacc: 8.75,
    tgr: 3.0,
    shares: 7.4,
    netDebt: -15,
    expReturn: 12,
    vol: 24,
  },
  fintech: {
    name: "Global Payments FinTech",
    price: 155,
    revenue: 22,
    cagr: 21,
    fcfMargin: 38,
    wacc: 9.75,
    tgr: 3.25,
    shares: 0.6,
    netDebt: -6,
    expReturn: 15,
    vol: 34,
  },
  luxury: {
    name: "European Luxury House",
    price: 680,
    revenue: 92,
    cagr: 8.0,
    fcfMargin: 22,
    wacc: 8.5,
    tgr: 2.75,
    shares: 0.5,
    netDebt: 14,
    expReturn: 9,
    vol: 22,
  },
};

const FIELDS = [
  "price",
  "revenue",
  "cagr",
  "fcfMargin",
  "wacc",
  "tgr",
  "shares",
  "netDebt",
  "expReturn",
  "vol",
];

let state = { ...PRESETS.semi };
let lastOutput = null;

function computeDCF(params, overrideWacc = null, overrideTgr = null) {
  const wacc = (overrideWacc ?? params.wacc) / 100;
  const tgr = Math.min(wacc - 0.01, (overrideTgr ?? params.tgr) / 100);
  const g = params.cagr / 100;
  const fcfM = params.fcfMargin / 100;

  let pvFcf = 0;
  let rev = params.revenue;
  let fcf5 = 0;
  for (let yr = 1; yr <= 5; yr++) {
    rev = rev * (1 + g);
    const fcf = rev * fcfM;
    pvFcf += fcf / Math.pow(1 + wacc, yr);
    if (yr === 5) fcf5 = fcf;
  }

  const terminalVal = (fcf5 * (1 + tgr)) / Math.max(0.01, wacc - tgr);
  const pvTerminal = terminalVal / Math.pow(1 + wacc, 5);
  const ev = pvFcf + pvTerminal;
  const equityVal = Math.max(0, ev - params.netDebt);
  const perShare = equityVal / Math.max(0.05, params.shares);

  return { ev, equityVal, perShare, fcf5 };
}

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function runMonteCarlo(params, numPaths = 1000, steps = 52) {
  const dt = 1 / steps;
  const mu = params.expReturn / 100;
  const sigma = params.vol / 100;
  const drift = (mu - 0.5 * sigma * sigma) * dt;
  const volStep = sigma * Math.sqrt(dt);

  // Store step-by-step distributions for percentiles
  const byStep = Array.from({ length: steps + 1 }, () => new Float64Array(numPaths));
  const samplePaths = [];
  let sumMaxDd = 0;

  for (let p = 0; p < numPaths; p++) {
    let s = params.price;
    let peak = s;
    let maxDd = 0;
    byStep[0][p] = s;
    const trackSample = p < 18 ? [s] : null;

    for (let t = 1; t <= steps; t++) {
      s = s * Math.exp(drift + volStep * randn());
      byStep[t][p] = s;
      if (s > peak) peak = s;
      const dd = (peak - s) / peak;
      if (dd > maxDd) maxDd = dd;
      if (trackSample) trackSample.push(s);
    }
    sumMaxDd += maxDd;
    if (trackSample) samplePaths.push(trackSample);
  }

  const pct = (arr, q) => {
    const sorted = Array.from(arr).sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  };

  const p05 = [], p25 = [], p50 = [], p75 = [], p95 = [];
  for (let t = 0; t <= steps; t++) {
    const sorted = Array.from(byStep[t]).sort((a, b) => a - b);
    p05.push(sorted[Math.floor(0.05 * numPaths)]);
    p25.push(sorted[Math.floor(0.25 * numPaths)]);
    p50.push(sorted[Math.floor(0.50 * numPaths)]);
    p75.push(sorted[Math.floor(0.75 * numPaths)]);
    p95.push(sorted[Math.floor(0.95 * numPaths)]);
  }

  const finalPrices = Array.from(byStep[steps]);
  const medianFinal = pct(finalPrices, 0.5);
  const p05Final = pct(finalPrices, 0.05);
  const var95Pct = ((params.price - p05Final) / params.price) * 100;
  const probBeat10 = (finalPrices.filter((x) => x >= params.price * 1.1).length / numPaths) * 100;
  const avgMaxDd = (sumMaxDd / numPaths) * 100;
  const rf = 0.04;
  const sharpe = (mu - rf) / Math.max(0.01, sigma);

  return {
    steps,
    p05, p25, p50, p75, p95,
    samplePaths,
    medianFinal,
    p05Final,
    var95Pct,
    probBeat10,
    avgMaxDd,
    sharpe,
  };
}

function syncUI() {
  for (const k of FIELDS) {
    document.getElementById(k).value = state[k];
  }
  document.getElementById("priceVal").textContent = `$${state.price}`;
  document.getElementById("revenueVal").textContent = `$${state.revenue}B`;
  document.getElementById("cagrVal").textContent = `${state.cagr.toFixed(1)}%`;
  document.getElementById("fcfMarginVal").textContent = `${state.fcfMargin}%`;
  document.getElementById("waccVal").textContent = `${state.wacc.toFixed(2)}%`;
  document.getElementById("tgrVal").textContent = `${state.tgr.toFixed(2)}%`;
  document.getElementById("sharesVal").textContent = `${state.shares.toFixed(1)}B`;
  document.getElementById("netDebtVal").textContent = `${state.netDebt >= 0 ? "$" + state.netDebt : "-$" + Math.abs(state.netDebt)}B`;
  document.getElementById("expReturnVal").textContent = `${state.expReturn >= 0 ? "+" : ""}${state.expReturn}%`;
  document.getElementById("volVal").textContent = `${state.vol}%`;
}

function renderAll() {
  const dcf = computeDCF(state);
  const mc = runMonteCarlo(state);
  const upsidePct = ((dcf.perShare - state.price) / state.price) * 100;

  // Factor scores (0-100)
  const clamp = (v) => Math.max(5, Math.min(99, Math.round(v)));
  const valueScore = clamp(50 + upsidePct * 1.1);
  const growthScore = clamp(state.cagr * 3.1);
  const qualityScore = clamp(state.fcfMargin * 2.1);
  const riskAdjScore = clamp(45 + mc.sharpe * 42);
  const composite = Math.round(valueScore * 0.35 + growthScore * 0.25 + qualityScore * 0.2 + riskAdjScore * 0.2);

  // Top KPI strip
  document.getElementById("mIntrinsic").textContent = `$${dcf.perShare.toFixed(2)}`;
  const upEl = document.getElementById("mUpside");
  upEl.textContent = `${upsidePct >= 0 ? "+" : ""}${upsidePct.toFixed(1)}% vs. $${state.price} market price`;
  upEl.className = `m-sub ${upsidePct >= 0 ? "pos" : "neg"}`;

  document.getElementById("mMcMedian").textContent = `$${mc.medianFinal.toFixed(2)}`;
  document.getElementById("mProbBeat").textContent = `${mc.probBeat10.toFixed(1)}% prob. of ≥+10% 1Y return`;

  document.getElementById("mVar95").textContent = `-${Math.max(0, mc.var95Pct).toFixed(1)}%`;
  document.getElementById("mMaxDd").textContent = `Avg Max Drawdown: -${mc.avgMaxDd.toFixed(1)}% · Sharpe: ${mc.sharpe.toFixed(2)}`;

  document.getElementById("mAlphaScore").textContent = `${composite} / 100`;
  const badge = document.getElementById("mRatingBadge");
  if (composite >= 68 && upsidePct >= 10) {
    badge.textContent = "OVERWEIGHT / BUY";
    badge.className = "rating-pill rate-buy";
  } else if (composite >= 48) {
    badge.textContent = "NEUTRAL / HOLD";
    badge.className = "rating-pill rate-hold";
  } else {
    badge.textContent = "UNDERWEIGHT / TRIM";
    badge.className = "rating-pill rate-sell";
  }

  renderFanChart(mc, dcf.perShare);
  renderHeatmap();
  renderFactorsAndMemo({ valueScore, growthScore, qualityScore, riskAdjScore, composite, upsidePct, dcf, mc });

  lastOutput = {
    generatedAt: new Date().toISOString(),
    inputs: { ...state },
    dcf: {
      intrinsicValuePerShare: Number(dcf.perShare.toFixed(2)),
      upsidePct: Number(upsidePct.toFixed(2)),
      enterpriseValueBillions: Number(dcf.ev.toFixed(2)),
    },
    monteCarlo: {
      paths: 1000,
      median1YPrice: Number(mc.medianFinal.toFixed(2)),
      p05Price: Number(mc.p05Final.toFixed(2)),
      var95Pct: Number(mc.var95Pct.toFixed(2)),
      avgMaxDrawdownPct: Number(mc.avgMaxDd.toFixed(2)),
      sharpeRatio: Number(mc.sharpe.toFixed(2)),
    },
    factors: { valueScore, growthScore, qualityScore, riskAdjScore, composite },
  };
}

function renderFanChart(mc, dcfTarget) {
  const svg = document.getElementById("mcChart");
  const W = 820, H = 285;
  const padL = 62, padR = 24, padT = 18, padB = 32;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = [...mc.p05, ...mc.p95, dcfTarget, state.price];
  const minV = Math.min(...allVals) * 0.92;
  const maxV = Math.max(...allVals) * 1.06;
  const range = Math.max(1, maxV - minV);

  const xOf = (t) => padL + (t / mc.steps) * plotW;
  const yOf = (v) => padT + plotH - ((v - minV) / range) * plotH;

  const polyArea = (upper, lower) => {
    const top = upper.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    const bot = lower
      .slice()
      .reverse()
      .map((v, idx) => `L${xOf(mc.steps - idx).toFixed(1)},${yOf(v).toFixed(1)}`)
      .join(" ");
    return `${top} ${bot} Z`;
  };

  const linePath = (arr) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");

  let grid = "";
  for (let g = 0; g <= 4; g++) {
    const v = minV + (range * g) / 4;
    const y = yOf(v);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1e332b" stroke-dasharray="3,4"/>`;
    grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#86a399" font-size="11">$${Math.round(v)}</text>`;
  }

  let xAxis = "";
  [0, 13, 26, 39, 52].forEach((wk, i) => {
    const labels = ["Now", "3M", "6M", "9M", "12M"];
    xAxis += `<text x="${xOf(wk)}" y="${H - 10}" text-anchor="middle" fill="#86a399" font-size="11">${labels[i]}</text>`;
  });

  const sampleSvg = mc.samplePaths
    .map((path) => `<path d="${linePath(path)}" fill="none" stroke="rgba(45,212,191,0.16)" stroke-width="1"/>`)
    .join("");

  const dcfY = yOf(dcfTarget);

  svg.innerHTML = `
    ${grid}
    <path d="${polyArea(mc.p95, mc.p05)}" fill="rgba(16,185,129,0.15)"/>
    <path d="${polyArea(mc.p75, mc.p25)}" fill="rgba(16,185,129,0.22)"/>
    ${sampleSvg}
    <line x1="${padL}" y1="${dcfY}" x2="${W - padR}" y2="${dcfY}" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="6,4"/>
    <text x="${W - padR - 4}" y="${dcfY - 6}" text-anchor="end" fill="#f59e0b" font-size="11" font-weight="700">DCF Target: $${dcfTarget.toFixed(0)}</text>
    <path d="${linePath(mc.p50)}" fill="none" stroke="#2dd4bf" stroke-width="2.6"/>
    ${xAxis}
  `;
}

function renderHeatmap() {
  const waccSteps = [-1.0, -0.5, 0, 0.5, 1.0].map((d) => Number((state.wacc + d).toFixed(2)));
  const tgrSteps = [-0.5, -0.25, 0, 0.25, 0.5].map((d) => Number((state.tgr + d).toFixed(2)));

  let html = `<table class="hm-table"><thead><tr><th>WACC \\ TGR</th>`;
  tgrSteps.forEach((t) => (html += `<th>${t.toFixed(2)}%</th>`));
  html += `</tr></thead><tbody>`;

  waccSteps.forEach((w, rIdx) => {
    html += `<tr><th>${w.toFixed(2)}%</th>`;
    tgrSteps.forEach((t, cIdx) => {
      const val = computeDCF(state, w, t).perShare;
      const diff = (val - state.price) / state.price;
      let bg = "rgba(245, 158, 11, 0.18)";
      let color = "#fde68a";
      if (diff >= 0.15) {
        bg = "rgba(16, 185, 129, 0.34)";
        color = "#a7f3d0";
      } else if (diff >= 0.02) {
        bg = "rgba(16, 185, 129, 0.18)";
        color = "#d1fae5";
      } else if (diff <= -0.1) {
        bg = "rgba(251, 113, 133, 0.3)";
        color = "#fecdd3";
      }
      const centerCls = rIdx === 2 && cIdx === 2 ? "hm-center" : "";
      html += `<td class="hm-cell ${centerCls}" style="background:${bg};color:${color}">$${val.toFixed(0)}</td>`;
    });
    html += `</tr>`;
  });
  html += `</tbody></table>`;
  document.getElementById("heatmapWrap").innerHTML = html;
}

function renderFactorsAndMemo({ valueScore, growthScore, qualityScore, riskAdjScore, composite, upsidePct, dcf, mc }) {
  const items = [
    { name: "Valuation (DCF Margin of Safety)", score: valueScore, color: "#10b981" },
    { name: "Top-Line Growth (5Y CAGR)", score: growthScore, color: "#2dd4bf" },
    { name: "Quality (FCF Conversion Margin)", score: qualityScore, color: "#38bdf8" },
    { name: "Risk-Adjusted Return (Sharpe)", score: riskAdjScore, color: "#f59e0b" },
  ];

  document.getElementById("factorBars").innerHTML = items
    .map(
      (it) => `
      <div class="f-row">
        <div class="f-top"><span>${it.name}</span><strong>${it.score}/100</strong></div>
        <div class="f-track"><div class="f-fill" style="width:${it.score}%;background:${it.color}"></div></div>
      </div>`
    )
    .join("");

  const stance =
    composite >= 68 && upsidePct >= 10
      ? "Asymmetric upside profile"
      : composite >= 48
      ? "Balanced risk-reward"
      : "Stretched valuation relative to risk";

  document.getElementById("aiMemo").innerHTML = `
    <strong>AI Investment Committee Brief (${state.name}):</strong><br/>
    ${stance}. At a ${state.wacc.toFixed(2)}% WACC and ${state.tgr.toFixed(2)}% terminal growth, the 5-year DCF implies an Enterprise Value of <strong>$${dcf.ev.toFixed(1)}B</strong> (<strong>$${dcf.perShare.toFixed(2)}/sh</strong>, ${upsidePct >= 0 ? "+" : ""}${upsidePct.toFixed(1)}% vs. spot). Across 1,000 GBM paths (σ=${state.vol}%), median 12M price reaches <strong>$${mc.medianFinal.toFixed(2)}</strong> with a 95% VaR of <strong>-${Math.max(0, mc.var95Pct).toFixed(1)}%</strong> and Sharpe of <strong>${mc.sharpe.toFixed(2)}</strong>.
  `;
}

// Listeners
FIELDS.forEach((k) => {
  document.getElementById(k).addEventListener("input", (e) => {
    state[k] = Number(e.target.value);
    syncUI();
    renderAll();
  });
});

document.getElementById("companyPreset").addEventListener("change", (e) => {
  state = { ...PRESETS[e.target.value] };
  syncUI();
  renderAll();
});

document.getElementById("rerunMcBtn").addEventListener("click", () => renderAll());

document.getElementById("copyMemoBtn").addEventListener("click", () => {
  const txt = document.getElementById("aiMemo").innerText;
  navigator.clipboard?.writeText(txt);
  const btn = document.getElementById("copyMemoBtn");
  btn.textContent = "Copied!";
  setTimeout(() => (btn.textContent = "Copy IC Memo"), 1500);
});

document.getElementById("exportJsonBtn").addEventListener("click", () => {
  if (!lastOutput) return;
  const blob = new Blob([JSON.stringify(lastOutput, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "alphalens-valuation-model.json";
  a.click();
});

syncUI();
renderAll();
