import React from "react";
import { useT } from "../i18n";

interface Trade {
  id: number;
  timestamp: string;
  symbol: string;
  action: string;
  quantity: number;
  price: number;
  total_value: number;
  reason: string;
  philosophy: string;
  ai_decision: number;
  horizon?: string;
}

interface Props {
  trades: Trade[];
}

const fmt = (n: number, d = 2) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function TradeHistory({ trades }: Props) {
  const { t } = useT();

  if (trades.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "40px 0", color: "#64748b" }}>
        {t("noTrades")}
      </div>
    );
  }

  const headers: { label: string; left: boolean }[] = [
    { label: t("thTime"), left: true },
    { label: t("thSymbol"), left: true },
    { label: t("thAction"), left: false },
    { label: t("thQty"), left: false },
    { label: t("thPrice"), left: false },
    { label: t("thTotal"), left: false },
    { label: "Source", left: true },
    { label: `${t("thPhilosophy")} / ${t("thReason")}`, left: true },
  ];

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid #2d3148" }}>
            {headers.map((h) => (
              <th
                key={h.label}
                style={{
                  padding: "10px 12px",
                  textAlign: h.left ? "left" : "right",
                  color: "#94a3b8",
                  fontWeight: 500,
                  fontSize: 12,
                  whiteSpace: "nowrap",
                }}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {trades.map((trade) => {
            const buy = trade.action === "BUY";
            return (
              <tr
                key={trade.id}
                style={{ borderBottom: "1px solid #1a1d2e", transition: "background 0.1s" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#1e2235")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <td style={{ padding: "10px 12px", color: "#64748b", whiteSpace: "nowrap" }}>
                  {trade.timestamp.replace("T", " ").slice(0, 16)}
                </td>
                <td style={{ padding: "10px 12px", fontWeight: 600, color: "#e2e8f0" }}>
                  {trade.symbol}
                </td>
                <td style={{ padding: "10px 12px" }}>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "2px 10px",
                      borderRadius: 20,
                      fontSize: 11,
                      fontWeight: 700,
                      background: buy ? "#4ade8020" : "#f8717120",
                      color: buy ? "#4ade80" : "#f87171",
                    }}
                  >
                    {trade.action}
                  </span>
                </td>
                <td style={{ padding: "10px 12px", textAlign: "right", color: "#cbd5e1" }}>
                  {trade.quantity.toFixed(4)}
                </td>
                <td style={{ padding: "10px 12px", textAlign: "right", color: "#e2e8f0" }}>
                  ${fmt(trade.price)}
                </td>
                <td style={{ padding: "10px 12px", textAlign: "right", color: "#e2e8f0", fontWeight: 500 }}>
                  ${fmt(trade.total_value)}
                </td>
                <td style={{ padding: "10px 12px" }}>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "2px 8px",
                      borderRadius: 20,
                      fontSize: 11,
                      background: trade.ai_decision ? "#6366f120" : "#334155",
                      color: trade.ai_decision ? "#818cf8" : "#94a3b8",
                    }}
                  >
                    {trade.ai_decision ? "AI" : "Manual"}
                  </span>
                </td>
                <td style={{ padding: "10px 12px", maxWidth: 280 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: trade.philosophy || trade.horizon ? 4 : 0 }}>
                    {trade.horizon && (
                      <span style={{
                        padding: "1px 7px", borderRadius: 20, fontSize: 11, fontWeight: 700,
                        background: trade.horizon === "LONG_TERM" ? "#0ea5e915" : "#f59e0b15",
                        color: trade.horizon === "LONG_TERM" ? "#38bdf8" : "#fbbf24",
                        border: `1px solid ${trade.horizon === "LONG_TERM" ? "#38bdf830" : "#fbbf2430"}`,
                        whiteSpace: "nowrap",
                      }}>
                        {trade.horizon === "LONG_TERM" ? t("badgeLongTerm") : t("badgeShortTerm")}
                      </span>
                    )}
                    {trade.philosophy && (
                      <span style={{
                        padding: "1px 7px", borderRadius: 20,
                        background: "#6366f115", color: "#818cf8", fontSize: 11,
                        whiteSpace: "nowrap",
                      }}>
                        {trade.philosophy}
                      </span>
                    )}
                  </div>
                  <span style={{ color: "#64748b", fontSize: 12 }}>{trade.reason || "—"}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
