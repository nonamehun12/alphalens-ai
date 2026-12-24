const PRESETS = {
  semi: { name: "NVDA (AI Semiconductors)", peerEvFcf: 34.0, peerEvRev: 14.5, price: 135, revenue: 215, cagr: 22, fcfMargin: 47, wacc: 9.75, tgr: 3.75, shares: 24.4, netDebt: -38, expReturn: 15, vol: 36 },
  cloud: { name: "MSFT (Enterprise Cloud)", peerEvFcf: 30.5, peerEvRev: 10.2, price: 400, revenue: 295, cagr: 14, fcfMargin: 33, wacc: 8.75, tgr: 3.25, shares: 7.4, netDebt: -25, expReturn: 12, vol: 24 },
  fintech: { name: "MA (Mastercard FinTech)", peerEvFcf: 31.0, peerEvRev: 14.2, price: 460, revenue: 35, cagr: 13, fcfMargin: 48, wacc: 8.75, tgr: 3.25, shares: 0.92, netDebt: 9, expReturn: 12, vol: 23 },
  luxury: { name: "LVMH (European Luxury)", peerEvFcf: 22.5, peerEvRev: 4.4, price: 675, revenue: 92, cagr: 7.5, fcfMargin: 16, wacc: 8.75, tgr: 2.75, shares: 0.5, netDebt: 14, expReturn: 9, vol: 22 },
};

function niceAxis(rawMin, rawMax, ticks = 4) {
  const span = Math.max(10, rawMax - rawMin);
  const roughStep = span / ticks;
  const pow10 = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const frac = roughStep / pow10;
  const niceFrac = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10;
  const step = niceFrac * pow10;
  const min = Math.max(0, Math.floor(rawMin / step) * step);
  const max = Math.ceil(rawMax / step) * step;
  const values = [];
  for (let v = min; v <= max + step * 0.01; v += step) values.push(Math.round(v));
  return { min, max, step, values };
}

const FIELDS = ["price", "revenue", "cagr", "fcfMargin", "wacc", "tgr", "shares", "netDebt", "expReturn", "vol"];
let state = { ...PRESETS.semi };
let lastOutput = null;

function computeDCF(params, overrideWacc = null, overrideTgr = null) {
  const wacc = (overrideWacc ?? params.wacc) / 100;
  const tgr = Math.min(wacc - 0.01, (overrideTgr ?? params.tgr) / 100);
  const g = params.cagr / 100;
  const fcfM = params.fcfMargin / 100;

  let pvFcf = 0;
  let rev = params.revenue;
  const years = [];
  for (let yr = 1; yr <= 5; yr++) {
    rev = rev * (1 + g);
    const fcf = rev * fcfM;
    const df = 1 / Math.pow(1 + wacc, yr);
    const pv = fcf * df;
    pvFcf += pv;
    years.push({ yr, rev, fcf, df, pv });
  }

  const fcf5 = years[4].fcf;
  const terminalVal = (fcf5 * (1 + tgr)) / Math.max(0.01, wacc - tgr);
  const pvTerminal = terminalVal / Math.pow(1 + wacc, 5);
  const ev = pvFcf + pvTerminal;
  const equityVal = Math.max(0, ev - params.netDebt);
  const perShare = equityVal / Math.max(0.05, params.shares);
  const evFcf = ev / Math.max(0.01, years[0].fcf);
  const evRev = ev / Math.max(0.01, years[0].rev);

  return { years, pvFcf, terminalVal, pvTerminal, ev, equityVal, perShare, evFcf, evRev };
}

function computePeerComparison(dcf, params) {
  const peerFcf = params.peerEvFcf || 28.0;
  const peerRev = params.peerEvRev || 10.0;
  const fcfSpreadPct = ((dcf.evFcf - peerFcf) / peerFcf) * 100;
  const revSpreadPct = ((dcf.evRev - peerRev) / peerRev) * 100;
  return { peerFcf, peerRev, fcfSpreadPct, revSpreadPct };
}

function showToast(msg) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { t.hidden = true; }, 2600);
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

  const byStep = Array.from({ length: steps + 1 }, () => new Float64Array(numPaths));
  const samplePaths = [];
  let sumMaxDd = 0;

  for (let p = 0; p < numPaths; p++) {
    let s = params.price, peak = s, maxDd = 0;
    byStep[0][p] = s;
    const track = p < 16 ? [s] : null;
    for (let t = 1; t <= steps; t++) {
      s = s * Math.exp(drift + volStep * randn());
      byStep[t][p] = s;
      if (s > peak) peak = s;
      const dd = (peak - s) / peak;
      if (dd > maxDd) maxDd = dd;
      if (track) track.push(s);
    }
    sumMaxDd += maxDd;
    if (track) samplePaths.push(track);
  }

  const p05 = [], p25 = [], p50 = [], p75 = [], p95 = [];
  for (let t = 0; t <= steps; t++) {
    const sorted = Array.from(byStep[t]).sort((a, b) => a - b);
    p05.push(sorted[Math.floor(0.05 * numPaths)]);
    p25.push(sorted[Math.floor(0.25 * numPaths)]);
    p50.push(sorted[Math.floor(0.50 * numPaths)]);
    p75.push(sorted[Math.floor(0.75 * numPaths)]);
    p95.push(sorted[Math.floor(0.95 * numPaths)]);
  }

  const finalPrices = Array.from(byStep[steps]).sort((a, b) => a - b);
  const medianFinal = finalPrices[Math.floor(0.5 * numPaths)];
  const p05Final = finalPrices[Math.floor(0.05 * numPaths)];
  const var95Pct = ((params.price - p05Final) / params.price) * 100;
  const probBeat10 = (finalPrices.filter((x) => x >= params.price * 1.1).length / numPaths) * 100;
  const avgMaxDd = (sumMaxDd / numPaths) * 100;
  const sharpe = (mu - 0.04) / Math.max(0.01, sigma);

  return { steps, p05, p25, p50, p75, p95, samplePaths, finalPrices, medianFinal, p05Final, var95Pct, probBeat10, avgMaxDd, sharpe };
}

function syncUI() {
  for (const k of FIELDS) document.getElementById(k).value = state[k];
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

  const clamp = (v) => Math.max(5, Math.min(99, Math.round(v)));
  const valueScore = clamp(50 + upsidePct * 1.1);
  const growthScore = clamp(state.cagr * 3.1);
  const qualityScore = clamp(state.fcfMargin * 2.1);
  const riskAdjScore = clamp(45 + mc.sharpe * 42);
  const composite = Math.round(valueScore * 0.35 + growthScore * 0.25 + qualityScore * 0.2 + riskAdjScore * 0.2);

  document.getElementById("mIntrinsic").textContent = `$${dcf.perShare.toFixed(2)}`;
  document.getElementById("mEvTag").textContent = `EV $${dcf.ev.toFixed(0)}B`;
  const upEl = document.getElementById("mUpside");
  upEl.textContent = `${upsidePct >= 0 ? "+" : ""}${upsidePct.toFixed(1)}% vs. $${state.price} spot`;
  upEl.className = `m-sub ${upsidePct >= 0 ? "pos" : "neg"}`;

  document.getElementById("mMcMedian").textContent = `$${mc.medianFinal.toFixed(2)}`;
  document.getElementById("mProbBeat").textContent = `${mc.probBeat10.toFixed(1)}% prob. ≥+10% 1Y return`;

  document.getElementById("mVar95").textContent = `-${Math.max(0, mc.var95Pct).toFixed(1)}%`;
  document.getElementById("mSharpeTag").textContent = `Sharpe ${mc.sharpe.toFixed(2)}`;
  document.getElementById("mMaxDd").textContent = `Avg Max Drawdown: −${mc.avgMaxDd.toFixed(1)}%`;

  document.getElementById("mAlphaScore").textContent = `${composite} / 100`;
  document.getElementById("mMultiples").textContent = `Implied EV / NTM FCF: ${dcf.evFcf.toFixed(1)}x`;
  const badge = document.getElementById("mRatingBadge");
  if (composite >= 68 && upsidePct >= 10) {
    badge.textContent = "OVERWEIGHT";
    badge.className = "rating-pill rate-buy";
  } else if (composite >= 48) {
    badge.textContent = "NEUTRAL";
    badge.className = "rating-pill rate-hold";
  } else {
    badge.textContent = "UNDERWEIGHT";
    badge.className = "rating-pill rate-sell";
  }

  const allVals = [...mc.p05, ...mc.p95, dcf.perShare, state.price];
  const sharedAxis = niceAxis(Math.min(...allVals) * 0.9, Math.max(...allVals) * 1.04, 4);
  renderFanChart(mc, dcf.perShare, sharedAxis);
  renderHistogram(mc, sharedAxis);
  renderDcfTable(dcf);
  renderStressGrid(dcf, mc);
  renderHeatmap();
  renderFactorsAndMemo({ valueScore, growthScore, qualityScore, riskAdjScore, composite, upsidePct, dcf, mc });

  lastOutput = {
    generatedAt: new Date().toISOString(),
    inputs: { ...state },
    dcf: { intrinsicValuePerShare: Number(dcf.perShare.toFixed(2)), upsidePct: Number(upsidePct.toFixed(2)), evBillions: Number(dcf.ev.toFixed(2)) },
    monteCarlo: { paths: 1000, median1YPrice: Number(mc.medianFinal.toFixed(2)), p05Price: Number(mc.p05Final.toFixed(2)), var95Pct: Number(mc.var95Pct.toFixed(2)), sharpe: Number(mc.sharpe.toFixed(2)) },
    factors: { valueScore, growthScore, qualityScore, riskAdjScore, composite },
  };
}

function renderFanChart(mc, dcfTarget, axis) {
  const svg = document.getElementById("mcChart");
  const W = 600, H = 280;
  const padL = 56, padR = 16, padT = 18, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const minV = axis.min;
  const maxV = axis.max;
  const range = Math.max(1, maxV - minV);
  const xOf = (t) => padL + (t / mc.steps) * plotW;
  const yOf = (v) => padT + plotH - ((v - minV) / range) * plotH;

  const polyArea = (u, l) =>
    u.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ") +
    " " +
    l.slice().reverse().map((v, i) => `L${xOf(mc.steps - i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ") +
    " Z";
  const linePath = (arr) => arr.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");

  let grid = "";
  for (const v of axis.values) {
    const y = yOf(v);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1e2f29" stroke-dasharray="3,4"/>`;
    grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#849f96" font-size="10.5">$${v}</text>`;
  }

  let xAxis = "";
  [0, 13, 26, 39, 52].forEach((wk, i) => {
    xAxis += `<text x="${xOf(wk)}" y="${H - 9}" text-anchor="middle" fill="#849f96" font-size="10.5">${["Now", "3M", "6M", "9M", "12M"][i]}</text>`;
  });

  const samples = mc.samplePaths.map((p) => `<path d="${linePath(p)}" fill="none" stroke="rgba(45,212,191,0.14)" stroke-width="1"/>`).join("");
  const dcfY = yOf(dcfTarget);

  let hoverZones = "";
  for (let t = 4; t <= 52; t += 4) {
    const x = xOf(t);
    const zw = (plotW / 13);
    hoverZones += `<rect class="mc-hover" data-step="${t}" x="${x - zw / 2}" y="${padT}" width="${zw}" height="${plotH}" fill="transparent" style="cursor:crosshair"/>`;
  }

  svg.innerHTML = `
    ${grid}
    <path d="${polyArea(mc.p95, mc.p05)}" fill="rgba(16,185,129,0.14)"/>
    <path d="${polyArea(mc.p75, mc.p25)}" fill="rgba(16,185,129,0.22)"/>
    ${samples}
    <line x1="${padL}" y1="${dcfY}" x2="${W - padR}" y2="${dcfY}" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="5,4"/>
    <text x="${W - padR - 4}" y="${dcfY - 5}" text-anchor="end" fill="#f59e0b" font-size="10.5" font-weight="700">DCF: $${dcfTarget.toFixed(0)}</text>
    <path d="${linePath(mc.p50)}" fill="none" stroke="#2dd4bf" stroke-width="2.5"/>
    <line id="mcCross" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#849f96" stroke-dasharray="2,3" opacity="0"/>
    ${xAxis}
    ${hoverZones}
  `;

  const tip = document.getElementById("mcTooltip");
  const cross = document.getElementById("mcCross");
  svg.querySelectorAll(".mc-hover").forEach((r) => {
    r.addEventListener("mouseenter", (e) => {
      const t = Number(e.target.dataset.step);
      cross.setAttribute("x1", xOf(t));
      cross.setAttribute("x2", xOf(t));
      cross.setAttribute("opacity", "0.75");
      tip.hidden = false;
      tip.innerHTML = `
        <strong>Week ${t} Distribution</strong><br/>
        95th Pct: <span class="pos">$${mc.p95[t].toFixed(0)}</span><br/>
        75th Pct: $${mc.p75[t].toFixed(0)}<br/>
        <strong>Median: $${mc.p50[t].toFixed(0)}</strong><br/>
        25th Pct: $${mc.p25[t].toFixed(0)}<br/>
        5th Pct (VaR): <span class="neg">$${mc.p05[t].toFixed(0)}</span>
      `;
    });
    r.addEventListener("mousemove", (e) => {
      const box = svg.getBoundingClientRect();
      tip.style.left = `${Math.min(box.width - 195, Math.max(8, e.clientX - box.left + 12))}px`;
      tip.style.top = `${Math.max(8, e.clientY - box.top - 20)}px`;
    });
    r.addEventListener("mouseleave", () => {
      tip.hidden = true;
      cross.setAttribute("opacity", "0");
    });
  });
}

function renderHistogram(mc, axis) {
  const svg = document.getElementById("histChart");
  const W = 240, H = 280;
  const padL = 44, padR = 10, padT = 18, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const lo = axis.min;
  const hi = axis.max;
  const range = Math.max(1, hi - lo);
  const yOf = (v) => padT + plotH - ((v - lo) / range) * plotH;
  const bins = 18;
  const step = range / bins;
  const counts = new Array(bins).fill(0);
  for (const p of mc.finalPrices) {
    if (p < lo || p > hi) continue;
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((p - lo) / step)));
    counts[idx]++;
  }
  const maxC = Math.max(1, ...counts);
  const barH = plotH / bins - 2;

  let html = `<text x="${padL}" y="12" fill="#849f96" font-size="10.5" font-weight="700">12M Terminal Distribution</text>`;
  for (const v of axis.values) {
    const y = yOf(v);
    html += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1e2f29" stroke-dasharray="2,3"/>`;
    html += `<text x="${padL - 6}" y="${y + 4}" text-anchor="end" fill="#849f96" font-size="9.5">$${v}</text>`;
  }
  counts.forEach((c, i) => {
    const priceMid = lo + (i + 0.5) * step;
    const y = padT + plotH - ((i + 1) / bins) * plotH;
    const w = (c / maxC) * plotW;
    const isTail = priceMid <= mc.p05Final;
    const fill = isTail ? "#fb7185" : priceMid >= state.price ? "#10b981" : "#2dd4bf";
    html += `<rect x="${padL}" y="${y}" width="${w.toFixed(1)}" height="${barH.toFixed(1)}" rx="2" fill="${fill}" opacity="${isTail ? 0.88 : 0.68}"/>`;
  });
  html += `<text x="${padL + plotW / 2}" y="${H - 9}" text-anchor="middle" fill="#fb7185" font-size="10">Rose = 5% VaR Tail</text>`;
  svg.innerHTML = html;
}

function renderDcfTable(dcf) {
  const tbody = document.querySelector("#dcfTable tbody");
  const rows = dcf.years.map(
    (y) => `
    <tr>
      <td><strong>Year ${y.yr}</strong></td>
      <td>$${y.rev.toFixed(2)}B</td>
      <td>$${y.fcf.toFixed(2)}B</td>
      <td>${y.df.toFixed(3)}x</td>
      <td>$${y.pv.toFixed(2)}B</td>
      <td>${((y.pv / dcf.ev) * 100).toFixed(1)}%</td>
    </tr>`
  );
  rows.push(`
    <tr style="background:rgba(16,185,129,0.08)">
      <td><strong>Terminal Value</strong></td>
      <td>—</td>
      <td>$${dcf.terminalVal.toFixed(1)}B</td>
      <td>${(1 / Math.pow(1 + state.wacc / 100, 5)).toFixed(3)}x</td>
      <td><strong>$${dcf.pvTerminal.toFixed(2)}B</strong></td>
      <td><strong>${((dcf.pvTerminal / dcf.ev) * 100).toFixed(1)}%</strong></td>
    </tr>
    <tr>
      <td><strong>Implied EV / Equity</strong></td>
      <td colspan="2">EV: <strong>$${dcf.ev.toFixed(2)}B</strong> ${state.netDebt < 0 ? `+ Net Cash: $${Math.abs(state.netDebt)}B` : `− Net Debt: $${state.netDebt}B`}</td>
      <td colspan="2">Equity: <strong>$${dcf.equityVal.toFixed(2)}B</strong></td>
      <td class="pos"><strong>$${dcf.perShare.toFixed(2)}/sh</strong></td>
    </tr>
  `);
  tbody.innerHTML = rows.join("");
  const comps = computePeerComparison(dcf, state);
  const peerEl = document.getElementById("peerComps");
  if (peerEl) {
    peerEl.innerHTML = `
      <div class="peer-card">
        <span class="peer-lbl">Implied EV / NTM FCF vs. Peers</span>
        <strong class="peer-val">${dcf.evFcf.toFixed(1)}x <span class="${comps.fcfSpreadPct <= 0 ? "pos" : "neg"}">(${comps.fcfSpreadPct >= 0 ? "+" : ""}${comps.fcfSpreadPct.toFixed(1)}% vs ${comps.peerFcf.toFixed(1)}x)</span></strong>
      </div>
      <div class="peer-card">
        <span class="peer-lbl">Implied EV / NTM Rev vs. Peers</span>
        <strong class="peer-val">${dcf.evRev.toFixed(1)}x <span class="${comps.revSpreadPct <= 0 ? "pos" : "neg"}">(${comps.revSpreadPct >= 0 ? "+" : ""}${comps.revSpreadPct.toFixed(1)}% vs ${comps.peerRev.toFixed(1)}x)</span></strong>
      </div>
      <div class="peer-card">
        <span class="peer-lbl">Terminal Value Share of EV</span>
        <strong class="peer-val">${((dcf.pvTerminal / dcf.ev) * 100).toFixed(1)}% <span class="m-sub">(5Y FCF: ${((dcf.pvFcf / dcf.ev) * 100).toFixed(1)}%)</span></strong>
      </div>
    `;
  }
}

function renderStressGrid(baseDcf, baseMc) {
  const regimes = [
    { name: "Base Case (Current)", desc: "Current WACC, CAGR, and volatility inputs", dWacc: 0, dCagr: 0, dVol: 0, dMu: 0 },
    { name: "Fed +150bps Rate Shock", desc: "Higher cost of capital (+1.5% WACC), mild multiple compression", dWacc: 1.5, dCagr: -1.5, dVol: 8, dMu: -3 },
    { name: "Macro Recession", desc: "Demand slowdown (−40% CAGR), volatility spike (+18% σ)", dWacc: 1.0, dCagr: -state.cagr * 0.4, dVol: 18, dMu: -8 },
    { name: "AI Productivity Boom", desc: "Accelerated growth (+5% CAGR), lower discount rate (−0.75% WACC)", dWacc: -0.75, dCagr: 5, dVol: -3, dMu: 5 },
  ];

  document.getElementById("stressGrid").innerHTML = regimes
    .map((r) => {
      const p = {
        ...state,
        wacc: Math.max(6, state.wacc + r.dWacc),
        cagr: Math.max(1, state.cagr + r.dCagr),
        vol: Math.max(10, state.vol + r.dVol),
        expReturn: state.expReturn + r.dMu,
      };
      const d = r.dWacc === 0 ? baseDcf : computeDCF(p);
      const up = ((d.perShare - state.price) / state.price) * 100;
      const approxVar = Math.max(0, (1 - Math.exp((p.expReturn / 100 - 0.5 * Math.pow(p.vol / 100, 2)) - 1.645 * (p.vol / 100))) * 100);
      return `
        <article class="stress-card">
          <div class="stress-title">
            <span>${r.name}</span>
            <span class="${up >= 0 ? "pos" : "neg"}">${up >= 0 ? "+" : ""}${up.toFixed(1)}%</span>
          </div>
          <div class="stress-meta">${r.desc}</div>
          <div class="stress-nums">
            <span>DCF: <strong>$${d.perShare.toFixed(2)}</strong></span>
            <span>WACC: ${p.wacc.toFixed(2)}%</span>
            <span>95% VaR: <strong class="neg">−${approxVar.toFixed(1)}%</strong></span>
          </div>
        </article>`;
    })
    .join("");
}

function renderHeatmap() {
  const waccSteps = [-1.0, -0.5, 0, 0.5, 1.0].map((d) => Number(Math.max(6.5, Math.min(15, state.wacc + d)).toFixed(2)));
  const tgrSteps = [-0.5, -0.25, 0, 0.25, 0.5].map((d) => Number(Math.max(1.5, Math.min(4.5, state.tgr + d)).toFixed(2)));

  let html = `<table class="hm-table"><thead><tr><th>WACC \\ TGR</th>`;
  tgrSteps.forEach((t) => (html += `<th>${t.toFixed(2)}%</th>`));
  html += `</tr></thead><tbody>`;

  waccSteps.forEach((w, rIdx) => {
    html += `<tr><th>${w.toFixed(2)}%</th>`;
    tgrSteps.forEach((t, cIdx) => {
      const val = computeDCF(state, w, t).perShare;
      const diff = (val - state.price) / state.price;
      let bg = "rgba(245, 158, 11, 0.16)", color = "#fde68a";
      if (diff >= 0.15) { bg = "rgba(16, 185, 129, 0.34)"; color = "#a7f3d0"; }
      else if (diff >= 0.02) { bg = "rgba(16, 185, 129, 0.17)"; color = "#d1fae5"; }
      else if (diff <= -0.1) { bg = "rgba(251, 113, 133, 0.28)"; color = "#fecdd3"; }
      const centerCls = rIdx === 2 && cIdx === 2 ? "hm-center" : "";
      html += `<td class="hm-cell ${centerCls}" data-wacc="${w}" data-tgr="${t}" style="background:${bg};color:${color}" title="Click to apply WACC ${w}% / TGR ${t}%">$${val.toFixed(0)}</td>`;
    });
    html += `</tr>`;
  });
  html += `</tbody></table>`;
  const wrap = document.getElementById("heatmapWrap");
  wrap.innerHTML = html;

  wrap.querySelectorAll(".hm-cell").forEach((td) => {
    td.addEventListener("click", () => {
      state.wacc = Number(td.dataset.wacc);
      state.tgr = Number(td.dataset.tgr);
      syncUI();
      renderAll();
      showToast(`Applied WACC ${state.wacc.toFixed(2)}% / TGR ${state.tgr.toFixed(2)}% from matrix`);
    });
  });
}

function renderFactorsAndMemo({ valueScore, growthScore, qualityScore, riskAdjScore, composite, upsidePct, dcf, mc }) {
  const items = [
    { name: "Valuation (DCF Margin of Safety)", score: valueScore, color: "#10b981" },
    { name: "Top-Line Growth (5Y CAGR)", score: growthScore, color: "#2dd4bf" },
    { name: "Quality (FCF Margin)", score: qualityScore, color: "#38bdf8" },
    { name: "Risk-Adjusted Return (Sharpe)", score: riskAdjScore, color: "#f59e0b" },
  ];
  document.getElementById("factorBars").innerHTML = items
    .map((it) => `<div class="f-row"><div class="f-top"><span>${it.name}</span><strong>${it.score}/100</strong></div><div class="f-track"><div class="f-fill" style="width:${it.score}%;background:${it.color}"></div></div></div>`)
    .join("");

  const stance = composite >= 68 && upsidePct >= 10 ? "Asymmetric upside profile" : composite >= 48 ? "Balanced risk-reward" : "Stretched valuation vs. tail risk";
  document.getElementById("aiMemo").innerHTML = `
    <strong>IC Quant Brief (${state.name}):</strong> ${stance}. At ${state.wacc.toFixed(2)}% WACC and ${state.tgr.toFixed(2)}% terminal growth, intrinsic EV is <strong>$${dcf.ev.toFixed(1)}B</strong> (<strong>$${dcf.perShare.toFixed(2)}/sh</strong>, ${upsidePct >= 0 ? "+" : ""}${upsidePct.toFixed(1)}% vs. spot, ${dcf.evFcf.toFixed(1)}x NTM FCF). Across 1,000 GBM paths (σ=${state.vol}%), median 12M price is <strong>$${mc.medianFinal.toFixed(2)}</strong> with 95% VaR of <strong>−${Math.max(0, mc.var95Pct).toFixed(1)}%</strong> and Sharpe <strong>${mc.sharpe.toFixed(2)}</strong>.
  `;
}

function initApp() {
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

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
      document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
      document.getElementById("mcLegend").style.display = btn.dataset.tab === "mc" ? "flex" : "none";
    });
  });

  document.getElementById("copyMemoBtn").addEventListener("click", () => {
    const text = document.getElementById("aiMemo").innerText;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast("Copied Investment Committee Memo to clipboard");
  });

  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    if (!lastOutput) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(lastOutput, null, 2)], { type: "application/json" }));
    a.download = "alphalens-quant-model.json";
    a.click();
    showToast("Exported alphalens-quant-model.json");
  });

  syncUI();
  renderAll();
}

if (typeof document !== "undefined") {
  initApp();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { PRESETS, FIELDS, niceAxis, computeDCF, computePeerComparison, randn, runMonteCarlo };
}
