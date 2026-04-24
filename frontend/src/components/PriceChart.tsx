import React, { useEffect, useState } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { fetchHistory } from "../api/client";

const MARKETS = [
  { label: "🇺🇸 US", symbols: ["AAPL", "TSLA", "MSFT", "NVDA", "AMZN"] },
  { label: "🇯🇵 Japan", symbols: ["7203.T", "6758.T", "9984.T", "7974.T", "9983.T"] },
  { label: "₿ Crypto", symbols: ["BTC-USD", "ETH-USD"] },
];

const JP_NAMES: Record<string, string> = {
  "7203.T": "Toyota", "6758.T": "Sony", "9984.T": "SoftBank",
  "7974.T": "Nintendo", "9983.T": "Uniqlo",
};

const PERIODS = ["5d", "1mo", "3mo", "6mo", "1y"];

interface OHLCPoint { date: string; close: number; }

export default function PriceChart() {
  const [market, setMarket] = useState(0);
  const [symbol, setSymbol] = useState("AAPL");
  const [period, setPeriod] = useState("1mo");
  const [data, setData] = useState<OHLCPoint[]>([]);
  const [loading, setLoading] = useState(false);

  const isJP = symbol.endsWith(".T");
  const currency = isJP ? "JPY" : "USD";

  useEffect(() => {
    const symbols = MARKETS[market].symbols;
    if (!symbols.includes(symbol)) setSymbol(symbols[0]);
  }, [market]);

  useEffect(() => {
    setLoading(true);
    fetchHistory(symbol, period)
      .then((res) => setData(res.history || []))
      .finally(() => setLoading(false));
  }, [symbol, period]);

  const isUp = data.length >= 2 && data[data.length - 1].close >= data[0].close;
  const color = isUp ? "#4ade80" : "#f87171";

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload?.length) {
      const val = payload[0].value;
      const formatted = currency === "JPY"
        ? `¥${val.toLocaleString("ja-JP", { maximumFractionDigits: 0 })}`
        : `$${val.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
      return (
        <div style={{ background: "#1e2235", border: "1px solid #2d3148", borderRadius: 8, padding: "8px 12px" }}>
          <p style={{ color: "#94a3b8", fontSize: 12 }}>{label}</p>
          <p style={{ color, fontWeight: 600, fontSize: 16 }}>{formatted}</p>
        </div>
      );
    }
    return null;
  };

  const formatY = (v: number) => {
    if (currency === "JPY") {
      return v >= 10000 ? `¥${(v / 1000).toFixed(0)}k` : `¥${v.toFixed(0)}`;
    }
    return v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v.toFixed(0)}`;
  };

  return (
    <div>
      {/* Market tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {MARKETS.map((m, i) => (
          <button
            key={m.label}
            onClick={() => setMarket(i)}
            style={{
              padding: "5px 14px",
              borderRadius: 6,
              border: "1px solid",
              borderColor: market === i ? "#6366f1" : "#2d3148",
              background: market === i ? "#6366f120" : "transparent",
              color: market === i ? "#818cf8" : "#64748b",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: market === i ? 600 : 400,
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Symbol + period selectors */}
      <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {MARKETS[market].symbols.map((s) => {
            const label = JP_NAMES[s] || s;
            return (
              <button
                key={s}
                onClick={() => setSymbol(s)}
                style={{
                  padding: "5px 12px",
                  borderRadius: 6,
                  border: "1px solid",
                  borderColor: symbol === s ? color : "#2d3148",
                  background: symbol === s ? `${color}20` : "transparent",
                  color: symbol === s ? color : "#94a3b8",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: symbol === s ? 600 : 400,
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
          {PERIODS.map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              style={{
                padding: "5px 10px",
                borderRadius: 6,
                border: "1px solid",
                borderColor: period === p ? "#6366f1" : "#2d3148",
                background: period === p ? "#6366f120" : "transparent",
                color: period === p ? "#818cf8" : "#64748b",
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ height: 280, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b" }}>
          Loading...
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: 10 }}>
            <defs>
              <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.25} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2235" />
            <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }}
              tickFormatter={(v) => v.slice(0, 10)} interval="preserveStartEnd"
              axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "#64748b", fontSize: 11 }} tickFormatter={formatY}
              axisLine={false} tickLine={false} width={65} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="close" stroke={color} strokeWidth={2}
              fill="url(#chartGrad)" dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
