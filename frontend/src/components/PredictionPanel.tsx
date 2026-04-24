import React from "react";
import { TrendingUp, TrendingDown, Minus, Target } from "lucide-react";
import { useT } from "../i18n";

interface Prediction {
  symbol: string;
  name: string;
  current_price: number;
  currency: string;
  avg_cost: number;
  direction: string;
  direction_color: string;
  target_low: number;
  target_high: number;
  timeframe: string;
  confidence: number;
  quantity: number;
  current_value: number;
  pnl: number;
  pnl_pct: number;
  target_value_low: number;
  target_value_high: number;
  indicators: {
    trend: string;
    momentum_4w: number;
    momentum_52w: number;
    momentum_5y: number;
    momentum_10y: number;
    rsi: number;
    volatility_pct: number;
    ma5: number;
    ma20: number;
    ma50: number;
    ma200: number;
    high_52w: number;
    low_52w: number;
    pct_from_52w_high: number;
    pct_from_52w_low: number;
    max_drawdown: number;
    cagr_10y: number;
    golden_cross: boolean;
  };
  data_points: number;
  news_headlines: string[];
  total_score: number;
}

interface PortfolioSummary {
  total_value: number;
  cash_balance: number;
  total_invested: number;
  total_pnl: number;
  total_pnl_pct: number;
  predicted_low: number;
  predicted_high: number;
}

interface Props {
  portfolio: PortfolioSummary;
  predictions: Prediction[];
  watchlistPredictions?: Prediction[];
  loading: boolean;
}

const fmt = (n: number, d = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

function DirectionIcon({ direction }: { direction: string }) {
  if (direction === "BULLISH") return <TrendingUp size={15} />;
  if (direction === "BEARISH") return <TrendingDown size={15} />;
  return <Minus size={15} />;
}

function ConfidenceBar({ value }: { value: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 4, background: "#1e2235", borderRadius: 2, overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${value}%`,
            background: value >= 70 ? "#4ade80" : value >= 50 ? "#facc15" : "#f87171",
            borderRadius: 2,
            transition: "width 0.6s ease",
          }}
        />
      </div>
      <span style={{ color: "#64748b", fontSize: 11, minWidth: 28 }}>{value}%</span>
    </div>
  );
}

export default function PredictionPanel({ portfolio, predictions, watchlistPredictions = [], loading }: Props) {
  const { t } = useT();

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "60px 0", color: "#64748b" }}>
        {t("predCalculating")}
      </div>
    );
  }

  const pnlUp = portfolio.total_pnl >= 0;
  const invested = portfolio.total_invested;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

      {/* ── Portfolio Overview ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        {[
          {
            label: t("predTotalPortfolio"), value: `$${fmt(portfolio.total_value)}`,
            sub: "virtual USD", color: "#818cf8", bg: "#6366f115",
          },
          {
            label: t("predTotalInvested"), value: `$${fmt(invested)}`,
            sub: `${fmt((invested / 100000) * 100, 1)}% of capital`, color: "#60a5fa", bg: "#3b82f615",
          },
          {
            label: t("predCashReserve"), value: `$${fmt(portfolio.cash_balance)}`,
            sub: `${fmt((portfolio.cash_balance / 100000) * 100, 1)}% available`, color: "#34d399", bg: "#10b98115",
          },
          {
            label: t("predTotalPnl"), value: `${pnlUp ? "+" : ""}$${fmt(Math.abs(portfolio.total_pnl))}`,
            sub: `${pnlUp ? "+" : ""}${fmt(portfolio.total_pnl_pct, 4)}%`,
            color: pnlUp ? "#4ade80" : "#f87171",
            bg: pnlUp ? "#4ade8015" : "#f8717115",
          },
        ].map((c) => (
          <div key={c.label} style={{
            background: c.bg, border: `1px solid ${c.color}30`,
            borderRadius: 12, padding: "18px 20px",
          }}>
            <p style={{ color: "#64748b", fontSize: 12, marginBottom: 6 }}>{c.label}</p>
            <p style={{ color: c.color, fontSize: 22, fontWeight: 800, letterSpacing: "-0.5px" }}>{c.value}</p>
            <p style={{ color: "#475569", fontSize: 12, marginTop: 3 }}>{c.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Near-Future Forecast ── */}
      <div style={{
        background: "linear-gradient(135deg, #1a1d2e 0%, #131620 100%)",
        border: "1px solid #2d3148", borderRadius: 12, padding: "20px 24px",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <Target size={18} style={{ color: "#818cf8" }} />
          <span style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 15 }}>{t("predForecastTitle")}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20 }}>
          <div>
            <p style={{ color: "#64748b", fontSize: 12, marginBottom: 6 }}>{t("predCurrentValue")}</p>
            <p style={{ color: "#e2e8f0", fontSize: 28, fontWeight: 800 }}>${fmt(portfolio.total_value)}</p>
          </div>
          <div>
            <p style={{ color: "#64748b", fontSize: 12, marginBottom: 6 }}>{t("predConservative")}</p>
            <p style={{ color: "#facc15", fontSize: 22, fontWeight: 700 }}>
              ${fmt(portfolio.predicted_low)}
            </p>
            <p style={{ color: "#475569", fontSize: 12, marginTop: 2 }}>
              {portfolio.predicted_low >= portfolio.total_value ? "+" : ""}
              ${fmt(portfolio.predicted_low - portfolio.total_value)}
            </p>
          </div>
          <div>
            <p style={{ color: "#64748b", fontSize: 12, marginBottom: 6 }}>{t("predOptimistic")}</p>
            <p style={{ color: "#4ade80", fontSize: 22, fontWeight: 700 }}>
              ${fmt(portfolio.predicted_high)}
            </p>
            <p style={{ color: "#475569", fontSize: 12, marginTop: 2 }}>
              +${fmt(portfolio.predicted_high - portfolio.total_value)}
            </p>
          </div>
        </div>

        {/* Forecast bar */}
        <div style={{ marginTop: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 11, color: "#475569" }}>
            <span>Now: ${fmt(portfolio.total_value)}</span>
            <span>{t("predConservative")}: ${fmt(portfolio.predicted_low)}</span>
            <span>{t("predOptimistic")}: ${fmt(portfolio.predicted_high)}</span>
          </div>
          <div style={{ position: "relative", height: 12, background: "#0f1117", borderRadius: 6, overflow: "hidden" }}>
            <div style={{
              position: "absolute", left: 0, top: 0, bottom: 0,
              width: "35%",
              background: "linear-gradient(90deg, #334155, #475569)",
              borderRadius: "6px 0 0 6px",
            }} />
            <div style={{
              position: "absolute", left: "35%", top: 0, bottom: 0,
              width: "35%",
              background: "linear-gradient(90deg, #facc1560, #facc1590)",
            }} />
            <div style={{
              position: "absolute", left: "70%", top: 0, bottom: 0, right: 0,
              background: "linear-gradient(90deg, #4ade8050, #4ade8090)",
              borderRadius: "0 6px 6px 0",
            }} />
          </div>
          <p style={{ color: "#475569", fontSize: 11, marginTop: 8 }}>
            {t("predDisclaimer")}
          </p>
        </div>
      </div>

      {/* ── Per-Holding Predictions ── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p style={{ color: "#64748b", fontSize: 13 }}>{t("predBreakdown")}</p>
        {predictions.map((p) => {
          const isJP = p.currency === "JPY";
          const pnlUp = p.pnl >= 0;
          const priceStr = isJP
            ? `¥${p.current_price.toLocaleString("ja-JP", { maximumFractionDigits: 0 })}`
            : `$${fmt(p.current_price)}`;
          const targetLowStr = isJP ? `¥${p.target_low.toLocaleString()}` : `$${fmt(p.target_low)}`;
          const targetHighStr = isJP ? `¥${p.target_high.toLocaleString()}` : `$${fmt(p.target_high)}`;
          const ind = p.indicators;

          return (
            <div key={p.symbol} style={{
              background: "#131620", border: `1px solid ${p.direction_color}25`,
              borderLeft: `3px solid ${p.direction_color}`,
              borderRadius: 10, padding: "16px 20px",
            }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "180px 1fr 220px 220px", gap: 16, alignItems: "start" }}>

                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 15 }}>{p.symbol}</span>
                      {isJP && <span style={{ fontSize: 12 }}>🇯🇵</span>}
                    </div>
                    {p.name !== p.symbol && (
                      <p style={{ color: "#64748b", fontSize: 12 }}>{p.name}</p>
                    )}
                    <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 3 }}>{priceStr}</p>
                    <p style={{ color: pnlUp ? "#4ade80" : "#f87171", fontSize: 12, marginTop: 2 }}>
                      P&L: {pnlUp ? "+" : ""}${fmt(p.pnl)} ({pnlUp ? "+" : ""}{fmt(p.pnl_pct)}%)
                    </p>
                    <p style={{ color: "#475569", fontSize: 11, marginTop: 4 }}>
                      {p.data_points} {t("predWkBars")}
                    </p>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <p style={{ color: "#475569", fontSize: 10, marginBottom: 2 }}>SHORT-TERM</p>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[
                        { label: "Trend", value: ind.trend, color: ind.trend === "uptrend" ? "#4ade80" : ind.trend === "downtrend" ? "#f87171" : "#94a3b8" },
                        { label: "RSI", value: `${ind.rsi}`, color: ind.rsi < 35 ? "#4ade80" : ind.rsi > 75 ? "#f87171" : "#94a3b8" },
                        { label: "4w", value: `${ind.momentum_4w > 0 ? "+" : ""}${ind.momentum_4w}%`, color: ind.momentum_4w > 0 ? "#4ade80" : "#f87171" },
                        { label: "Vol/yr", value: `${ind.volatility_pct}%`, color: "#94a3b8" },
                      ].map((badge) => (
                        <div key={badge.label} style={{ background: "#0f1117", borderRadius: 6, padding: "3px 8px" }}>
                          <span style={{ color: "#475569", fontSize: 10 }}>{badge.label}: </span>
                          <span style={{ color: badge.color, fontSize: 11, fontWeight: 600 }}>{badge.value}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 2 }}>
                      {p.news_headlines.slice(0, 2).map((h, i) => (
                        <p key={i} style={{ color: "#475569", fontSize: 11, lineHeight: 1.4 }}>• {h}</p>
                      ))}
                    </div>
                  </div>

                  <div style={{ textAlign: "center" }}>
                    <div style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      background: p.direction_color + "20",
                      border: `1px solid ${p.direction_color}50`,
                      color: p.direction_color,
                      padding: "6px 14px", borderRadius: 20, fontWeight: 700, fontSize: 13,
                      marginBottom: 8,
                    }}>
                      <DirectionIcon direction={p.direction} />
                      {p.direction}
                    </div>
                    <p style={{ color: "#475569", fontSize: 11 }}>within {p.timeframe}</p>
                    <div style={{ marginTop: 6 }}>
                      <p style={{ color: "#64748b", fontSize: 11, marginBottom: 4 }}>{t("predConfidence")}</p>
                      <ConfidenceBar value={p.confidence} />
                    </div>
                  </div>

                  <div style={{ background: "#0f1117", borderRadius: 8, padding: "10px 14px" }}>
                    <p style={{ color: "#64748b", fontSize: 11, marginBottom: 6 }}>{t("predPriceTarget")}</p>
                    <p style={{ color: "#facc15", fontSize: 13, fontWeight: 600 }}>
                      {targetLowStr} – {targetHighStr}
                    </p>
                    <p style={{ color: "#64748b", fontSize: 11, marginTop: 6, marginBottom: 3 }}>Position Value</p>
                    <p style={{ color: "#64748b", fontSize: 12 }}>
                      Now: <span style={{ color: "#94a3b8" }}>${fmt(p.current_value)}</span>
                    </p>
                    <p style={{ color: "#64748b", fontSize: 12 }}>
                      Target: <span style={{ color: "#4ade80" }}>${fmt(p.target_value_low)}–${fmt(p.target_value_high)}</span>
                    </p>
                  </div>
                </div>

                <div style={{
                  display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8,
                  background: "#0a0d14", borderRadius: 8, padding: "10px 14px",
                }}>
                  <div>
                    <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("predMaCross")}</p>
                    <p style={{
                      color: ind.golden_cross ? "#4ade80" : "#f87171",
                      fontSize: 12, fontWeight: 700,
                    }}>
                      {ind.golden_cross ? "Golden ✓" : "Death ✗"}
                    </p>
                    <p style={{ color: "#334155", fontSize: 10 }}>MA50 vs MA200</p>
                  </div>
                  <div>
                    <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("pred52w")}</p>
                    <p style={{ color: ind.pct_from_52w_high > -10 ? "#fb923c" : "#60a5fa", fontSize: 12, fontWeight: 600 }}>
                      {ind.pct_from_52w_high > 0 ? "+" : ""}{ind.pct_from_52w_high}% from H
                    </p>
                    <p style={{ color: "#475569", fontSize: 10 }}>+{ind.pct_from_52w_low}% from L</p>
                  </div>
                  <div>
                    <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("pred1yr")}</p>
                    <p style={{ color: ind.momentum_52w >= 0 ? "#4ade80" : "#f87171", fontSize: 12, fontWeight: 600 }}>
                      {ind.momentum_52w > 0 ? "+" : ""}{ind.momentum_52w}%
                    </p>
                    <p style={{ color: "#475569", fontSize: 10 }}>5yr: {ind.momentum_5y > 0 ? "+" : ""}{ind.momentum_5y}%</p>
                  </div>
                  <div>
                    <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("pred10yr")}</p>
                    <p style={{ color: ind.cagr_10y >= 10 ? "#4ade80" : ind.cagr_10y >= 0 ? "#facc15" : "#f87171", fontSize: 12, fontWeight: 600 }}>
                      {ind.cagr_10y > 0 ? "+" : ""}{ind.cagr_10y}%/yr
                    </p>
                    <p style={{ color: "#475569", fontSize: 10 }}>10yr: {ind.momentum_10y > 0 ? "+" : ""}{ind.momentum_10y}%</p>
                  </div>
                  <div>
                    <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("predDrawdown")}</p>
                    <p style={{ color: ind.max_drawdown > -20 ? "#facc15" : "#f87171", fontSize: 12, fontWeight: 600 }}>
                      {ind.max_drawdown}%
                    </p>
                    <p style={{ color: "#475569", fontSize: 10 }}>historical low</p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Watchlist Forecasts ── */}
      {watchlistPredictions.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
            <div style={{ flex: 1, height: 1, background: "#1e2235" }} />
            <span style={{
              color: "#818cf8", fontSize: 12, fontWeight: 700,
              background: "#6366f115", border: "1px solid #6366f130",
              borderRadius: 12, padding: "3px 12px",
            }}>
              {t("predWatchlistLabel")}
            </span>
            <div style={{ flex: 1, height: 1, background: "#1e2235" }} />
          </div>
          <p style={{ color: "#64748b", fontSize: 13 }}>{t("predWatchlistSub")}</p>
          {watchlistPredictions.map((p) => {
            const isJP = p.currency === "JPY";
            const priceStr = isJP
              ? `¥${p.current_price.toLocaleString("ja-JP", { maximumFractionDigits: 0 })}`
              : `$${fmt(p.current_price)}`;
            const targetLowStr = isJP ? `¥${p.target_low.toLocaleString()}` : `$${fmt(p.target_low)}`;
            const targetHighStr = isJP ? `¥${p.target_high.toLocaleString()}` : `$${fmt(p.target_high)}`;
            const ind = p.indicators;

            return (
              <div key={p.symbol} style={{
                background: "#131620",
                border: `1px solid ${p.direction_color}25`,
                borderLeft: `3px solid ${p.direction_color}`,
                borderRadius: 10, padding: "16px 20px",
              }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "180px 1fr 220px 220px", gap: 16, alignItems: "start" }}>

                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 15 }}>{p.symbol}</span>
                        {isJP && <span style={{ fontSize: 12 }}>🇯🇵</span>}
                        <span style={{
                          fontSize: 10, fontWeight: 700, color: "#818cf8",
                          background: "#6366f115", border: "1px solid #6366f130",
                          borderRadius: 8, padding: "1px 7px",
                        }}>WATCH</span>
                      </div>
                      {p.name !== p.symbol && (
                        <p style={{ color: "#64748b", fontSize: 12 }}>{p.name}</p>
                      )}
                      <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 3 }}>{priceStr}</p>
                      <p style={{ color: "#475569", fontSize: 11, marginTop: 4 }}>{t("predNotHeld")}</p>
                      <p style={{ color: "#334155", fontSize: 11 }}>{p.data_points} {t("predWkBars")}</p>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <p style={{ color: "#475569", fontSize: 10, marginBottom: 2 }}>SHORT-TERM</p>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {[
                          { label: "Trend", value: ind.trend, color: ind.trend === "uptrend" ? "#4ade80" : ind.trend === "downtrend" ? "#f87171" : "#94a3b8" },
                          { label: "RSI", value: `${ind.rsi}`, color: ind.rsi < 35 ? "#4ade80" : ind.rsi > 75 ? "#f87171" : "#94a3b8" },
                          { label: "4w", value: `${ind.momentum_4w > 0 ? "+" : ""}${ind.momentum_4w}%`, color: ind.momentum_4w > 0 ? "#4ade80" : "#f87171" },
                          { label: "Vol/yr", value: `${ind.volatility_pct}%`, color: "#94a3b8" },
                        ].map((badge) => (
                          <div key={badge.label} style={{ background: "#0f1117", borderRadius: 6, padding: "3px 8px" }}>
                            <span style={{ color: "#475569", fontSize: 10 }}>{badge.label}: </span>
                            <span style={{ color: badge.color, fontSize: 11, fontWeight: 600 }}>{badge.value}</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ marginTop: 2 }}>
                        {p.news_headlines.slice(0, 2).map((h, i) => (
                          <p key={i} style={{ color: "#475569", fontSize: 11, lineHeight: 1.4 }}>• {h}</p>
                        ))}
                      </div>
                    </div>

                    <div style={{ textAlign: "center" }}>
                      <div style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        background: p.direction_color + "20",
                        border: `1px solid ${p.direction_color}50`,
                        color: p.direction_color,
                        padding: "6px 14px", borderRadius: 20, fontWeight: 700, fontSize: 13,
                        marginBottom: 8,
                      }}>
                        <DirectionIcon direction={p.direction} />
                        {p.direction}
                      </div>
                      <p style={{ color: "#475569", fontSize: 11 }}>within {p.timeframe}</p>
                      <div style={{ marginTop: 6 }}>
                        <p style={{ color: "#64748b", fontSize: 11, marginBottom: 4 }}>{t("predConfidence")}</p>
                        <ConfidenceBar value={p.confidence} />
                      </div>
                    </div>

                    <div style={{ background: "#0f1117", borderRadius: 8, padding: "10px 14px" }}>
                      <p style={{ color: "#64748b", fontSize: 11, marginBottom: 6 }}>{t("predPriceTarget")}</p>
                      <p style={{ color: "#facc15", fontSize: 13, fontWeight: 600 }}>
                        {targetLowStr} – {targetHighStr}
                      </p>
                      <p style={{ color: "#64748b", fontSize: 11, marginTop: 8 }}>
                        {p.direction_color === "#4ade80"
                          ? `Est. upside: +${fmt((p.target_high / p.current_price - 1) * 100, 1)}%`
                          : `Est. range: ${fmt((p.target_low / p.current_price - 1) * 100, 1)}% to ${fmt((p.target_high / p.current_price - 1) * 100, 1)}%`}
                      </p>
                    </div>
                  </div>

                  <div style={{
                    display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8,
                    background: "#0a0d14", borderRadius: 8, padding: "10px 14px",
                  }}>
                    <div>
                      <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("predMaCross")}</p>
                      <p style={{ color: ind.golden_cross ? "#4ade80" : "#f87171", fontSize: 12, fontWeight: 700 }}>
                        {ind.golden_cross ? "Golden ✓" : "Death ✗"}
                      </p>
                      <p style={{ color: "#334155", fontSize: 10 }}>MA50 vs MA200</p>
                    </div>
                    <div>
                      <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("pred52w")}</p>
                      <p style={{ color: ind.pct_from_52w_high > -10 ? "#fb923c" : "#60a5fa", fontSize: 12, fontWeight: 600 }}>
                        {ind.pct_from_52w_high > 0 ? "+" : ""}{ind.pct_from_52w_high}% from H
                      </p>
                      <p style={{ color: "#475569", fontSize: 10 }}>+{ind.pct_from_52w_low}% from L</p>
                    </div>
                    <div>
                      <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("pred1yr")}</p>
                      <p style={{ color: ind.momentum_52w >= 0 ? "#4ade80" : "#f87171", fontSize: 12, fontWeight: 600 }}>
                        {ind.momentum_52w > 0 ? "+" : ""}{ind.momentum_52w}%
                      </p>
                      <p style={{ color: "#475569", fontSize: 10 }}>5yr: {ind.momentum_5y > 0 ? "+" : ""}{ind.momentum_5y}%</p>
                    </div>
                    <div>
                      <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("pred10yr")}</p>
                      <p style={{ color: ind.cagr_10y >= 10 ? "#4ade80" : ind.cagr_10y >= 0 ? "#facc15" : "#f87171", fontSize: 12, fontWeight: 600 }}>
                        {ind.cagr_10y > 0 ? "+" : ""}{ind.cagr_10y}%/yr
                      </p>
                      <p style={{ color: "#475569", fontSize: 10 }}>10yr: {ind.momentum_10y > 0 ? "+" : ""}{ind.momentum_10y}%</p>
                    </div>
                    <div>
                      <p style={{ color: "#334155", fontSize: 10, marginBottom: 3 }}>{t("predDrawdown")}</p>
                      <p style={{ color: ind.max_drawdown > -20 ? "#facc15" : "#f87171", fontSize: 12, fontWeight: 600 }}>
                        {ind.max_drawdown}%
                      </p>
                      <p style={{ color: "#475569", fontSize: 10 }}>historical low</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
