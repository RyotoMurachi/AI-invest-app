import React from "react";

interface Price {
  symbol: string;
  price: number;
  price_usd: number;
  currency: string;
  change_pct: number;
  name?: string;
}

interface Props {
  prices: Price[];
  usdjpy?: number;
}

const JP_SYMBOLS = ["7203.T", "6758.T", "9984.T", "7974.T", "9983.T"];

export default function PriceTicker({ prices, usdjpy }: Props) {
  if (prices.length === 0) return null;

  const us = prices.filter((p) => !JP_SYMBOLS.includes(p.symbol) && !p.symbol.includes("BTC") && !p.symbol.includes("ETH"));
  const jp = prices.filter((p) => JP_SYMBOLS.includes(p.symbol));
  const crypto = prices.filter((p) => p.symbol.includes("BTC") || p.symbol.includes("ETH"));

  const renderGroup = (label: string, flag: string, items: Price[]) => (
    <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <span style={{ color: "#475569", fontSize: 11, fontWeight: 600, letterSpacing: 1 }}>
        {flag} {label}
      </span>
      {items.map((p) => {
        const up = p.change_pct >= 0;
        const isJP = p.currency === "JPY";
        const displayPrice = isJP
          ? `¥${p.price.toLocaleString("ja-JP", { maximumFractionDigits: 0 })}`
          : `$${p.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: p.price < 10 ? 4 : 2 })}`;
        const label2 = p.name && p.name !== p.symbol ? p.name : p.symbol;
        return (
          <div key={p.symbol} style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span style={{ color: "#64748b", fontSize: 12 }}>{label2}</span>
            <span style={{ color: "#e2e8f0", fontSize: 13, fontWeight: 700 }}>{displayPrice}</span>
            {isJP && (
              <span style={{ color: "#475569", fontSize: 11 }}>(${p.price_usd?.toFixed(2)})</span>
            )}
            <span style={{ color: up ? "#4ade80" : "#f87171", fontSize: 11 }}>
              {up ? "▲" : "▼"}{Math.abs(p.change_pct).toFixed(2)}%
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      style={{
        display: "flex",
        gap: 32,
        flexWrap: "wrap",
        padding: "12px 32px",
        background: "#0d0f1a",
        borderBottom: "1px solid #1e2235",
        alignItems: "center",
      }}
    >
      {renderGroup("US", "🇺🇸", us)}
      <span style={{ color: "#1e2235" }}>|</span>
      {renderGroup("Japan", "🇯🇵", jp)}
      <span style={{ color: "#1e2235" }}>|</span>
      {renderGroup("Crypto", "₿", crypto)}
      {usdjpy && (
        <>
          <span style={{ color: "#1e2235" }}>|</span>
          <span style={{ color: "#475569", fontSize: 12 }}>
            USD/JPY <span style={{ color: "#94a3b8", fontWeight: 600 }}>¥{usdjpy.toFixed(2)}</span>
          </span>
        </>
      )}
    </div>
  );
}
