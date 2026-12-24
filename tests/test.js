const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PRESETS, FIELDS, niceAxis, computeDCF, computePeerComparison, randn, runMonteCarlo } = require("../app.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("Running AlphaLens Test Suite...");

test("computeDCF returns positive EV, Equity Value, and 5 projection years for all presets", () => {
  for (const [key, preset] of Object.entries(PRESETS)) {
    const res = computeDCF(preset);
    assert.equal(res.years.length, 5, `${key} must project 5 years`);
    assert.ok(res.ev > 0 && Number.isFinite(res.ev), `${key} EV must be positive`);
    assert.ok(res.perShare > 0 && Number.isFinite(res.perShare), `${key} perShare must be positive`);
    assert.ok(res.pvTerminal > 0, `${key} terminal PV must be positive`);
  }
});

test("higher WACC strictly lowers DCF intrinsic value per share", () => {
  const lowWacc = computeDCF(PRESETS.semi, 8.5, 3.0);
  const highWacc = computeDCF(PRESETS.semi, 12.5, 3.0);
  assert.ok(lowWacc.perShare > highWacc.perShare);
});

test("higher terminal growth rate strictly increases DCF intrinsic value per share", () => {
  const lowTgr = computeDCF(PRESETS.cloud, 9.0, 2.0);
  const highTgr = computeDCF(PRESETS.cloud, 9.0, 4.0);
  assert.ok(highTgr.perShare > lowTgr.perShare);
});

test("computeDCF stays stable even if TGR >= WACC", () => {
  const edge = computeDCF(PRESETS.semi, 6.5, 10.0);
  assert.ok(Number.isFinite(edge.perShare) && edge.perShare > 0);
});

test("randn produces finite zero-centered Gaussian samples", () => {
  let sum = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const z = randn();
    assert.ok(Number.isFinite(z));
    sum += z;
  }
  assert.ok(Math.abs(sum / N) < 0.12, "Sample mean should be close to 0");
});

test("runMonteCarlo returns ordered percentiles (p05 <= p25 <= p50 <= p75 <= p95) and valid risk metrics", () => {
  const mc = runMonteCarlo(PRESETS.semi, 1000, 52);
  assert.equal(mc.p50.length, 53);
  assert.equal(mc.finalPrices.length, 1000);
  for (let t = 0; t <= 52; t++) {
    assert.ok(mc.p05[t] <= mc.p25[t] && mc.p25[t] <= mc.p50[t] && mc.p50[t] <= mc.p75[t] && mc.p75[t] <= mc.p95[t]);
  }
  assert.ok(mc.probBeat10 >= 0 && mc.probBeat10 <= 100);
  assert.ok(mc.avgMaxDd >= 0 && mc.avgMaxDd <= 100);
  assert.ok(Number.isFinite(mc.sharpe));
});

test("DOM ID integrity: every getElementById() in app.js exists in index.html", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const js = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
  const idsInHtml = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const idsInJs = [...js.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]);
  const missing = idsInJs.filter((id) => !idsInHtml.has(id) && id !== "mcCross");
  assert.deepEqual(missing, [], `Missing DOM IDs in index.html: ${missing.join(", ")}`);
  for (const f of FIELDS) {
    assert.ok(idsInHtml.has(f), `Missing slider input id="${f}"`);
    assert.ok(idsInHtml.has(`${f}Val`), `Missing readout id="${f}Val"`);
  }
});

test("cache-busted asset links and logo exist", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  assert.ok(html.includes("styles.css?v="));
  assert.ok(html.includes("app.js?v="));
  assert.ok(fs.existsSync(path.join(__dirname, "../logo.svg")));
});

test("computePeerComparison computes finite spreads against sector peer benchmarks", () => {
  for (const [key, preset] of Object.entries(PRESETS)) {
    const dcf = computeDCF(preset);
    const comps = computePeerComparison(dcf, preset);
    assert.ok(Number.isFinite(comps.fcfSpreadPct), `${key} FCF spread finite`);
    assert.ok(Number.isFinite(comps.revSpreadPct), `${key} Rev spread finite`);
    assert.ok(dcf.evRev > 0, `${key} EV/Rev positive`);
  }
});

test("all 4 FY2026 presets are realistically calibrated within [-15%, +25%] of spot price", () => {
  for (const [key, preset] of Object.entries(PRESETS)) {
    const dcf = computeDCF(preset);
    const upsidePct = ((dcf.perShare - preset.price) / preset.price) * 100;
    assert.ok(
      upsidePct >= -15 && upsidePct <= 25,
      `${key} DCF calibration unrealistic: intrinsic=$${dcf.perShare.toFixed(2)} vs spot=$${preset.price} (${upsidePct.toFixed(1)}%)`
    );
  }
});

test("niceAxis returns clean round dollar ticks covering [min, max]", () => {
  const ax = niceAxis(67, 354, 4);
  assert.ok(ax.min <= 67 && ax.max >= 354);
  assert.ok(ax.step % 25 === 0, `Expected clean step, got ${ax.step}`);
});

console.log(`\nAll ${passed} AlphaLens tests passed!`);
