import React from "react";
import { useT } from "../i18n";

interface Holding {
  symbol: string;
  name?: string;
  quantity: number;
  avg_cost: number;
  current_price: number;
  current_price_usd: number;
  currency: string;
  current_value: number;
  pnl: number;
  pnl_pct: number;
  change_pct: number;
}

interface Props { holdings: Holding[]; }

const fmtUSD = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function HoldingsTable({ holdings }: Props) {
  const { t } = useT();

  if (holdings.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "40px 0", color: "#64748b" }}>
        {t("noHoldings")}
      </div>
    );
  }

  const headers: { label: string; left: boolean }[] = [
    { label: t("colSymbol"), left: true },
    { label: t("colQty"), left: false },
    { label: t("colAvgCost"), left: false },
    { label: t("colCurrent"), left: false },
    { label: t("col24h"), left: false },
    { label: t("colValueUSD"), left: false },
    { label: t("colPnl"), left: false },
    { label: t("colPnlPct"), left: false },
  ];

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid #2d3148" }}>
            {headers.map((h) => (
              <th key={h.label} style={{
                padding: "10px 12px",
                textAlign: h.left ? "left" : "right",
                color: "#94a3b8", fontWeight: 500, fontSize: 12, whiteSpace: "nowrap",
              }}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {holdings.map((h) => {
            const pnlUp = h.pnl >= 0;
            const dayUp = h.change_pct >= 0;
            const isJP = h.currency === "JPY";
            const nativePrice = isJP
              ? `¥${h.current_price.toLocaleString("ja-JP", { maximumFractionDigits: 0 })}`
              : `$${fmtUSD(h.current_price)}`;
            return (
              <tr
                key={h.symbol}
                style={{ borderBottom: "1px solid #1e2235" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#1e2235")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <td style={{ padding: "12px 12px" }}>
                  <div style={{ fontWeight: 600, color: "#e2e8f0" }}>{h.symbol}</div>
                  {h.name && h.name !== h.symbol && (
                    <div style={{ color: "#64748b", fontSize: 11 }}>{h.name}</div>
                  )}
                  {isJP && <div style={{ color: "#475569", fontSize: 10 }}>🇯🇵 JPY</div>}
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right", color: "#cbd5e1" }}>
                  {h.quantity.toFixed(h.quantity < 1 ? 6 : 2)}
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right", color: "#94a3b8" }}>
                  ${fmtUSD(h.avg_cost)}
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right" }}>
                  <div style={{ color: "#e2e8f0", fontWeight: 500 }}>{nativePrice}</div>
                  {isJP && (
                    <div style={{ color: "#475569", fontSize: 11 }}>(${fmtUSD(h.current_price_usd)})</div>
                  )}
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right", color: dayUp ? "#4ade80" : "#f87171", fontWeight: 500 }}>
                  {dayUp ? "+" : ""}{fmtUSD(h.change_pct)}%
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right", color: "#cbd5e1" }}>
                  ${fmtUSD(h.current_value)}
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right", color: pnlUp ? "#4ade80" : "#f87171", fontWeight: 500 }}>
                  {pnlUp ? "+" : ""}${fmtUSD(h.pnl)}
                </td>
                <td style={{ padding: "12px 12px", textAlign: "right", color: pnlUp ? "#4ade80" : "#f87171" }}>
                  {pnlUp ? "+" : ""}{fmtUSD(h.pnl_pct)}%
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
