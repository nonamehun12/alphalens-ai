# AlphaLens — Quantitative Equity Valuation & Stochastic Risk Terminal

**Built for FRONTIER//26 (SHIP — Buildathon Track)**  
- **Live Demo:** https://nonamehun12.github.io/alphalens-ai/
- **Automated Tests:** `node tests/test.js` (**11 / 11 passing**)

## Overview
**AlphaLens** bridges the gap between static DCF spreadsheets and institutional terminals by unifying **5-year fundamental valuation**, **FY2026 peer multiples**, **1,000-path stochastic Monte Carlo risk modeling**, and **macroeconomic regime stress testing** in one browser-native terminal.

## Key Features
- **5-Year DCF Valuation & Peer Multiples:** Projects Year 1–5 revenue, FCF, discount factors, terminal value, and compares Implied EV/NTM FCF and EV/NTM Revenue against FY2026 sector peers across 4 calibrated benchmarks (`NVDA`, `MSFT`, `MA`, `LVMH`).
- **Clickable 5×5 WACC × Terminal Growth Sensitivity Matrix:** Color-coded valuation grid where clicking any cell immediately locks those assumptions into the live model.
- **1,000-Path Monte Carlo GBM Simulator:** Runs 1,000 weekly Geometric Brownian Motion paths (Box-Muller Gaussian sampling, `Float64Array`) to compute 12M Median Price, 95% Value-at-Risk (VaR), Average Max Drawdown, and Sharpe Ratio — plotted with a synchronized 12M Terminal Distribution Histogram (5% VaR tail shaded).
- **Macro Regime Stress Tester:** Evaluates simultaneous valuation & VaR impact across Base Case, Fed +150bps Rate Shock, Macro Recession, and AI Productivity Boom.
- **Multi-Factor Alpha Scorecard & Exports:** Scores Value, Growth, Quality, and Risk-Adjusted Return (0–100) and generates a copy-ready Investment Committee brief + full JSON model export.

## Run Locally & Test
```bash
node tests/test.js
python3 -m http.server 8080
```
