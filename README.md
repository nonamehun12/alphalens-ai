# AlphaLens AI — Quantitative Equity Valuation & Monte Carlo Risk Engine

**Built for FRONTIER//26 (SHIP Buildathon Track — Machine Learning / AI & Quantitative Finance)**  
Live Demo: https://nonamehun12.github.io/alphalens-ai/

## Problem
Retail investors, finance students, and junior equity analysts face a gap between **static valuation spreadsheets** (which ignore volatility and tail risk) and **$25,000/yr institutional terminals**. Even when someone builds a DCF model, they rarely stress-test WACC/growth sensitivity alongside stochastic return distributions.

## Solution
**AlphaLens AI** unifies **fundamental intrinsic valuation** and **stochastic Monte Carlo risk modeling** in one real-time, zero-dependency browser application.

### Key Features
- **5-Year DCF Valuation Engine:** Calculates Enterprise Value, Equity Value, Intrinsic Value per Share, and Margin of Safety in real time across 4 institutional sector presets (AI Semiconductors, Cloud Software, Global FinTech, European Luxury).
- **5×5 WACC vs. Terminal Growth Sensitivity Heatmap:** Instantly color-codes implied share prices across 25 discount-rate and perpetual-growth combinations relative to current market price.
- **1,000-Path Monte Carlo GBM Simulator:** Runs 1,000 weekly Geometric Brownian Motion paths (Box-Muller Gaussian sampling) in-browser to compute **12M Median Target**, **95% Value-at-Risk (VaR)**, **Average Max Drawdown**, **Sharpe Ratio**, and **Probability of ≥+10% Return**, rendered as a percentile fan chart.
- **AI Multi-Factor Scorecard & IC Memo:** Decomposes Value, Growth, Quality, and Risk-Adjusted Return into a 0–100 Composite Alpha Score and generates a copy-ready Investment Committee brief + JSON model export.

## Run Locally
Open `index.html` in any modern browser or serve locally:
```bash
python3 -m http.server 8080
```
