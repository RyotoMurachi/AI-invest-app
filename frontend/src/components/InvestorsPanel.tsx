import React, { useState } from "react";

interface Investor {
  id: number;
  name: string;
  market: string;
  style: string;
  focus_assets: string;
  strategy: string;
  buy_signal: string;
  sell_signal: string;
  key_metric: string;
  recent_moves: string;
}

interface Props {
  investors: Investor[];
}

const MARKET_FLAG: Record<string, string> = { Japan: "🇯🇵", US: "🇺🇸" };
const STYLE_COLOR: Record<string, string> = {
  "Platform Vision / Moonshot": "#f59e0b",
  "Activist / Corporate Governance": "#ef4444",
  "Niche Growth / Small-Cap": "#10b981",
  "Momentum / Trend Following": "#06b6d4",
  "Concentrated Long-Term Conviction": "#8b5cf6",
  "Value / Intrinsic Value": "#3b82f6",
  "Macro / Risk Parity": "#f97316",
  "Quantitative / Multi-Strategy": "#6366f1",
  "Disruptive Innovation": "#ec4899",
  "Concentrated Activist Value": "#14b8a6",
};

export default function InvestorsPanel({ investors }: Props) {
  const [market, setMarket] = useState<"All" | "Japan" | "US">("All");
  const [expanded, setExpanded] = useState<number | null>(null);

  const filtered = market === "All" ? investors : investors.filter((i) => i.market === market);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 6 }}>
        {(["All", "🇯🇵 Japan", "🇺🇸 US"] as const).map((m) => {
          const val = m === "All" ? "All" : m === "🇯🇵 Japan" ? "Japan" : "US";
          return (
            <button
              key={m}
              onClick={() => setMarket(val as any)}
              style={{
                padding: "5px 14px", borderRadius: 6, border: "1px solid",
                borderColor: market === val ? "#6366f1" : "#2d3148",
                background: market === val ? "#6366f120" : "transparent",
                color: market === val ? "#818cf8" : "#64748b",
                cursor: "pointer", fontSize: 13,
              }}
            >
              {m}
            </button>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
        {filtered.map((inv) => {
          const isOpen = expanded === inv.id;
          const color = STYLE_COLOR[inv.style] || "#94a3b8";
          return (
            <div
              key={inv.id}
              style={{
                background: "#131620", borderRadius: 10, border: `1px solid`,
                borderColor: isOpen ? color + "60" : "#1e2235",
                overflow: "hidden", transition: "border-color 0.2s",
              }}
            >
              <button
                onClick={() => setExpanded(isOpen ? null : inv.id)}
                style={{
                  width: "100%", padding: "14px 16px", background: "transparent",
                  border: "none", cursor: "pointer", textAlign: "left",
                  display: "flex", justifyContent: "space-between", alignItems: "flex-start",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 16 }}>{MARKET_FLAG[inv.market] || ""}</span>
                    <span style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 15 }}>{inv.name}</span>
                  </div>
                  <span
                    style={{
                      display: "inline-block", padding: "2px 9px", borderRadius: 20,
                      background: color + "20", color: color, fontSize: 11, fontWeight: 500,
                    }}
                  >
                    {inv.style}
                  </span>
                </div>
                <span style={{ color: "#475569", fontSize: 18, marginTop: 2 }}>
                  {isOpen ? "−" : "+"}
                </span>
              </button>

              {isOpen && (
                <div style={{ padding: "0 16px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
                  <div>
                    <p style={{ color: "#64748b", fontSize: 11, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>Focus Assets</p>
                    <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.5 }}>{inv.focus_assets}</p>
                  </div>
                  <div>
                    <p style={{ color: "#64748b", fontSize: 11, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>Strategy</p>
                    <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.5 }}>{inv.strategy}</p>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div style={{ background: "#4ade8010", border: "1px solid #4ade8030", borderRadius: 8, padding: "10px 12px" }}>
                      <p style={{ color: "#4ade80", fontSize: 11, marginBottom: 4, fontWeight: 600 }}>BUY SIGNALS</p>
                      <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.5 }}>{inv.buy_signal}</p>
                    </div>
                    <div style={{ background: "#f8717110", border: "1px solid #f8717130", borderRadius: 8, padding: "10px 12px" }}>
                      <p style={{ color: "#f87171", fontSize: 11, marginBottom: 4, fontWeight: 600 }}>SELL SIGNALS</p>
                      <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.5 }}>{inv.sell_signal}</p>
                    </div>
                  </div>
                  <div style={{ background: "#6366f110", border: "1px solid #6366f130", borderRadius: 8, padding: "10px 12px" }}>
                    <p style={{ color: "#818cf8", fontSize: 11, marginBottom: 4, fontWeight: 600 }}>KEY METRIC</p>
                    <p style={{ color: "#cbd5e1", fontSize: 13, fontStyle: "italic" }}>{inv.key_metric}</p>
                  </div>
                  {inv.recent_moves && (
                    <div>
                      <p style={{ color: "#64748b", fontSize: 11, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>Recent Moves</p>
                      <p style={{ color: "#64748b", fontSize: 12, lineHeight: 1.5 }}>{inv.recent_moves}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
