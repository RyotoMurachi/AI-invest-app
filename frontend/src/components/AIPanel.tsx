import React, { useState, useEffect } from "react";
import { Brain, Zap, RefreshCw, TrendingUp, Users } from "lucide-react";
import { runAiTrade, runInvestorTrade, fetchActiveInvestors } from "../api/client";
import { useT } from "../i18n";

interface AiDecision {
  id: number;
  timestamp: string;
  analysis: string;
  trades_executed: { symbol: string; action: string; quantity: number; reason: string; philosophy?: string }[];
  portfolio_value_before: number;
  portfolio_value_after: number;
}

interface Props {
  decisions: AiDecision[];
  autoEnabled: boolean;
  autoSchedule?: string;
  nextRuns?: { id: string; next_run: string }[];
  onToggleAuto: () => void;
  onTradeComplete: () => void;
}

const fmt = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const INVESTOR_META: Record<string, { flag: string; color: string; style: string; market: string }> = {
  "Cathie Wood":        { flag: "🇺🇸", color: "#f59e0b", style: "Innovation",  market: "US" },
  "Warren Buffett":     { flag: "🇺🇸", color: "#4ade80", style: "Value",        market: "US" },
  "Ray Dalio":          { flag: "🇺🇸", color: "#60a5fa", style: "Macro",        market: "US" },
  "Ken Griffin":        { flag: "🇺🇸", color: "#a78bfa", style: "Quant",        market: "US" },
  "Bill Ackman":        { flag: "🇺🇸", color: "#34d399", style: "Activist",     market: "US" },
  "Masayoshi Son":      { flag: "🇯🇵", color: "#f472b6", style: "Vision",       market: "JP" },
  "Yoshiaki Murakami":  { flag: "🇯🇵", color: "#fb923c", style: "Activist",     market: "JP" },
  "Hideto Fujino":      { flag: "🇯🇵", color: "#38bdf8", style: "Growth",       market: "JP" },
  "CIS":                { flag: "🇯🇵", color: "#e879f9", style: "Momentum",     market: "JP" },
  "Daisuke Gomi":       { flag: "🇯🇵", color: "#fbbf24", style: "Long-Term",    market: "JP" },
};

const ALL_INVESTORS = Object.keys(INVESTOR_META);

export default function AIPanel({ decisions, autoEnabled, autoSchedule, nextRuns, onToggleAuto, onTradeComplete }: Props) {
  const { t } = useT();
  const [loading, setLoading]           = useState(false);
  const [investorLoading, setInvestorLoading] = useState<string | null>(null);
  const [lastResult, setLastResult]     = useState<any>(null);
  const [error, setError]               = useState<string | null>(null);
  const [todayInvestors, setTodayInvestors] = useState<string[]>([]);

  useEffect(() => {
    fetchActiveInvestors()
      .then((d) => setTodayInvestors(d.today || []))
      .catch(() => {});
  }, []);

  const handleRunAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await runAiTrade();
      if (result.detail) { setError(result.detail); }
      else { setLastResult(result); onTradeComplete(); }
    } catch (e: any) { setError(e.message || "Unknown error"); }
    finally { setLoading(false); }
  };

  const handleInvestorClick = async (investor: string) => {
    setInvestorLoading(investor);
    setError(null);
    try {
      const result = await runInvestorTrade(investor);
      if (result.detail) { setError(result.detail); }
      else { setLastResult(result); onTradeComplete(); }
    } catch (e: any) { setError(e.message || "Unknown error"); }
    finally { setInvestorLoading(null); }
  };

  const usInvestors = ALL_INVESTORS.filter((n) => INVESTOR_META[n].market === "US");
  const jpInvestors = ALL_INVESTORS.filter((n) => INVESTOR_META[n].market === "JP");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

      {/* ── Top controls ── */}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <button
          onClick={handleRunAll}
          disabled={loading || investorLoading !== null}
          style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "10px 22px", borderRadius: 8,
            background: loading ? "#1e2235" : "linear-gradient(135deg, #6366f1, #8b5cf6)",
            color: loading ? "#64748b" : "#fff",
            border: "none", cursor: loading ? "not-allowed" : "pointer",
            fontWeight: 700, fontSize: 14, transition: "all 0.2s",
          }}
        >
          {loading
            ? <RefreshCw size={15} style={{ animation: "spin 1s linear infinite" }} />
            : <Brain size={15} />}
          {loading ? t("aiRunning") : t("aiRunAll")}
        </button>

        {/* Auto-trade toggle */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ color: "#94a3b8", fontSize: 14 }}>{t("aiAutoTrade")}:</span>
            <button
              onClick={onToggleAuto}
              style={{
                width: 48, height: 26, borderRadius: 13,
                background: autoEnabled ? "#6366f1" : "#2d3148",
                border: "none", cursor: "pointer", position: "relative", transition: "background 0.2s",
              }}
            >
              <span style={{
                position: "absolute", top: 3, left: autoEnabled ? 25 : 3,
                width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left 0.2s",
              }} />
            </button>
            <span style={{ color: autoEnabled ? "#4ade80" : "#64748b", fontSize: 13, fontWeight: 700 }}>
              {autoEnabled ? t("aiAutoOn") : t("aiAutoOff")}
            </span>
          </div>
          {autoEnabled && (
            <div style={{ paddingLeft: 2 }}>
              <p style={{ color: "#475569", fontSize: 11 }}>
                {autoSchedule || "daily at 09:00 JST and 22:00 JST"}
              </p>
              {nextRuns && nextRuns.map((r) => {
                const label = r.id.includes("morning") ? "Morning" : "Evening";
                const dt = new Date(r.next_run).toLocaleString("ja-JP", {
                  timeZone: "Asia/Tokyo", month: "short", day: "numeric",
                  hour: "2-digit", minute: "2-digit",
                });
                return (
                  <p key={r.id} style={{ color: "#334155", fontSize: 11 }}>
                    {t("aiNextRuns")} {label}: <span style={{ color: "#475569" }}>{dt} JST</span>
                  </p>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Investor buttons ── */}
      <div style={{ background: "#0f1117", borderRadius: 12, padding: "18px 20px", border: "1px solid #1e2235" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <Users size={15} style={{ color: "#818cf8" }} />
          <span style={{ color: "#e2e8f0", fontWeight: 600, fontSize: 14 }}>Run by Investor</span>
          <span style={{ color: "#334155", fontSize: 12, marginLeft: 4 }}>
            — click any investor to trigger their trade logic now
          </span>
        </div>

        {todayInvestors.length > 0 && (
          <p style={{ color: "#475569", fontSize: 11, marginBottom: 12 }}>
            {t("aiActiveToday")}:{" "}
            {todayInvestors.map((inv, i) => (
              <span key={inv}>
                <span style={{ color: INVESTOR_META[inv]?.color || "#818cf8", fontWeight: 600 }}>{inv}</span>
                {i < todayInvestors.length - 1 && <span style={{ color: "#334155" }}> · </span>}
              </span>
            ))}
          </p>
        )}

        {/* US investors */}
        <p style={{ color: "#334155", fontSize: 11, marginBottom: 8, textTransform: "uppercase", letterSpacing: 1 }}>
          {t("aiUSInvestors")}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
          {usInvestors.map((inv) => {
            const meta   = INVESTOR_META[inv];
            const active = todayInvestors.includes(inv);
            const busy   = investorLoading === inv;
            return (
              <button
                key={inv}
                onClick={() => handleInvestorClick(inv)}
                disabled={busy || loading || investorLoading !== null}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "8px 14px", borderRadius: 8,
                  background: active ? `${meta.color}18` : "#131620",
                  border: `1px solid ${active ? meta.color + "60" : "#2d3148"}`,
                  color: busy ? "#64748b" : meta.color,
                  cursor: busy || loading || investorLoading !== null ? "not-allowed" : "pointer",
                  fontSize: 13, fontWeight: active ? 700 : 500,
                  transition: "all 0.15s",
                  opacity: investorLoading !== null && !busy ? 0.5 : 1,
                }}
              >
                {busy
                  ? <RefreshCw size={12} style={{ animation: "spin 1s linear infinite" }} />
                  : <TrendingUp size={12} />}
                <span>{inv}</span>
                <span style={{
                  fontSize: 10, padding: "1px 6px", borderRadius: 10,
                  background: `${meta.color}20`, color: meta.color,
                }}>
                  {meta.style}
                </span>
                {active && (
                  <span style={{ fontSize: 10, color: "#4ade80", fontWeight: 800 }}>●</span>
                )}
              </button>
            );
          })}
        </div>

        {/* JP investors */}
        <p style={{ color: "#334155", fontSize: 11, marginBottom: 8, textTransform: "uppercase", letterSpacing: 1 }}>
          {t("aiJPInvestors")}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {jpInvestors.map((inv) => {
            const meta   = INVESTOR_META[inv];
            const active = todayInvestors.includes(inv);
            const busy   = investorLoading === inv;
            return (
              <button
                key={inv}
                onClick={() => handleInvestorClick(inv)}
                disabled={busy || loading || investorLoading !== null}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "8px 14px", borderRadius: 8,
                  background: active ? `${meta.color}18` : "#131620",
                  border: `1px solid ${active ? meta.color + "60" : "#2d3148"}`,
                  color: busy ? "#64748b" : meta.color,
                  cursor: busy || loading || investorLoading !== null ? "not-allowed" : "pointer",
                  fontSize: 13, fontWeight: active ? 700 : 500,
                  transition: "all 0.15s",
                  opacity: investorLoading !== null && !busy ? 0.5 : 1,
                }}
              >
                {busy
                  ? <RefreshCw size={12} style={{ animation: "spin 1s linear infinite" }} />
                  : <TrendingUp size={12} />}
                <span>{inv}</span>
                <span style={{
                  fontSize: 10, padding: "1px 6px", borderRadius: 10,
                  background: `${meta.color}20`, color: meta.color,
                }}>
                  {meta.style}
                </span>
                {active && (
                  <span style={{ fontSize: 10, color: "#4ade80", fontWeight: 800 }}>●</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Error ── */}
      {error && (
        <div style={{
          background: "#f8717120", border: "1px solid #f87171",
          borderRadius: 8, padding: 12, color: "#f87171", fontSize: 13,
        }}>
          {error}
        </div>
      )}

      {/* ── Last result ── */}
      {lastResult && (
        <div style={{ background: "#6366f110", border: "1px solid #6366f140", borderRadius: 10, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <Zap size={15} style={{ color: "#818cf8" }} />
            <span style={{ color: "#818cf8", fontWeight: 700, fontSize: 14 }}>
              {lastResult.investor ? `${lastResult.investor} — ${t("aiLastResult")}` : t("aiLastResult")}
            </span>
          </div>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6, marginBottom: 8 }}>
            {lastResult.analysis}
          </p>
          {lastResult.news_impact && (
            <div style={{
              background: "#0f1117", borderRadius: 6, padding: "8px 12px",
              marginBottom: 10, borderLeft: "3px solid #334155",
            }}>
              <p style={{ color: "#475569", fontSize: 11, marginBottom: 3 }}>Signal basis</p>
              <p style={{ color: "#64748b", fontSize: 12, lineHeight: 1.5 }}>{lastResult.news_impact}</p>
            </div>
          )}
          {lastResult.trades_executed?.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {lastResult.trades_executed.map((trade: any, i: number) => {
                const meta = trade.philosophy ? INVESTOR_META[trade.philosophy] : null;
                const buy  = trade.action === "BUY";
                return (
                  <div key={i} style={{
                    display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-start",
                    padding: "8px 0", borderTop: i > 0 ? "1px solid #1e2235" : "none",
                  }}>
                    <span style={{
                      padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700,
                      background: buy ? "#4ade8020" : "#f8717120",
                      color: buy ? "#4ade80" : "#f87171",
                      flexShrink: 0,
                    }}>
                      {trade.action}
                    </span>
                    <span style={{ color: "#e2e8f0", fontWeight: 700, flexShrink: 0 }}>{trade.symbol}</span>
                    <span style={{ color: "#94a3b8", flexShrink: 0 }}>×{trade.quantity}</span>
                    {meta && (
                      <span style={{
                        padding: "2px 8px", borderRadius: 20, fontSize: 11,
                        background: `${meta.color}18`, color: meta.color, flexShrink: 0,
                      }}>
                        {trade.philosophy}
                      </span>
                    )}
                    <span style={{ color: "#64748b", fontSize: 12, lineHeight: 1.4, flex: 1 }}>
                      {trade.reason}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ color: "#475569", fontSize: 13 }}>
              {t("aiNoTrades")}
            </p>
          )}
          {lastResult.portfolio_value_before > 0 && (
            <div style={{
              marginTop: 10, paddingTop: 10, borderTop: "1px solid #1e2235",
              display: "flex", gap: 16, fontSize: 13,
            }}>
              <span style={{ color: "#64748b" }}>
                {t("aiBefore")}: <span style={{ color: "#94a3b8" }}>${fmt(lastResult.portfolio_value_before)}</span>
              </span>
              <span style={{ color: "#64748b" }}>
                {t("aiAfter")}: <span style={{ color: "#94a3b8" }}>${fmt(lastResult.portfolio_value_after)}</span>
              </span>
              <span style={{
                color: lastResult.portfolio_value_after >= lastResult.portfolio_value_before
                  ? "#4ade80" : "#f87171",
              }}>
                {lastResult.portfolio_value_after >= lastResult.portfolio_value_before ? "▲" : "▼"}
                ${fmt(Math.abs(lastResult.portfolio_value_after - lastResult.portfolio_value_before))}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── Decision history ── */}
      <div>
        <p style={{ color: "#64748b", fontSize: 13, marginBottom: 12 }}>{t("aiHistory")}</p>
        {decisions.length === 0 ? (
          <p style={{ color: "#475569", fontSize: 13 }}>{t("aiNoHistory")}</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {decisions.map((d) => (
              <div key={d.id} style={{
                background: "#131620", borderRadius: 8, padding: 14, border: "1px solid #1e2235",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ color: "#475569", fontSize: 12 }}>
                    {d.timestamp.replace("T", " ").slice(0, 16)} UTC
                  </span>
                  <span style={{ color: "#475569", fontSize: 12 }}>
                    {d.trades_executed?.length || 0} trade(s)
                  </span>
                </div>
                <p style={{ color: "#64748b", fontSize: 13, lineHeight: 1.5 }}>{d.analysis}</p>
                {d.trades_executed?.length > 0 && (
                  <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {d.trades_executed.map((trade, i) => {
                      const meta = trade.philosophy ? INVESTOR_META[trade.philosophy] : null;
                      const buy  = trade.action === "BUY";
                      return (
                        <span key={i} style={{
                          fontSize: 11, padding: "2px 8px", borderRadius: 20,
                          background: buy ? "#4ade8015" : "#f8717115",
                          color: buy ? "#4ade80" : "#f87171",
                          border: `1px solid ${buy ? "#4ade8030" : "#f8717130"}`,
                        }}>
                          {trade.action} {trade.symbol}
                          {meta && <span style={{ color: meta.color }}> · {trade.philosophy}</span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
