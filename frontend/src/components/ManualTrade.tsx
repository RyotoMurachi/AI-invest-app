import React, { useState } from "react";
import { manualTrade } from "../api/client";
import { useT } from "../i18n";

const MARKETS = [
  {
    label: "🇺🇸 US",
    symbols: [
      { value: "AAPL", label: "AAPL" },
      { value: "TSLA", label: "TSLA" },
      { value: "MSFT", label: "MSFT" },
      { value: "NVDA", label: "NVDA" },
      { value: "AMZN", label: "AMZN" },
    ],
  },
  {
    label: "🇯🇵 Japan",
    symbols: [
      { value: "7203.T", label: "Toyota (7203)" },
      { value: "6758.T", label: "Sony (6758)" },
      { value: "9984.T", label: "SoftBank (9984)" },
      { value: "7974.T", label: "Nintendo (7974)" },
      { value: "9983.T", label: "Uniqlo (9983)" },
    ],
  },
  {
    label: "₿ Crypto",
    symbols: [
      { value: "BTC-USD", label: "Bitcoin" },
      { value: "ETH-USD", label: "Ethereum" },
    ],
  },
];

interface Props {
  onTradeComplete: () => void;
}

export default function ManualTrade({ onTradeComplete }: Props) {
  const { t } = useT();
  const [marketIdx, setMarketIdx] = useState(0);
  const [symbol, setSymbol] = useState("AAPL");
  const [action, setAction] = useState<"BUY" | "SELL">("BUY");
  const [quantity, setQuantity] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleMarket = (idx: number) => {
    setMarketIdx(idx);
    setSymbol(MARKETS[idx].symbols[0].value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(quantity);
    if (!qty || qty <= 0) { setMessage({ type: "error", text: "Enter a valid quantity" }); return; }
    setLoading(true);
    setMessage(null);
    try {
      const result = await manualTrade(symbol, action, qty);
      if (result.detail) {
        setMessage({ type: "error", text: result.detail });
      } else {
        const cur = result.currency === "JPY" ? "JPY" : "USD";
        const priceStr = cur === "JPY"
          ? `¥${result.price?.toLocaleString("ja-JP")} ($${result.price_usd?.toFixed(2)})`
          : `$${result.price?.toLocaleString()}`;
        setMessage({ type: "success", text: `${action} ${qty} ${symbol} @ ${priceStr} executed` });
        setQuantity("");
        onTradeComplete();
      }
    } catch (e: any) {
      setMessage({ type: "error", text: e.message || "Trade failed" });
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    background: "#0f1117", border: "1px solid #2d3148", borderRadius: 8,
    padding: "10px 14px", color: "#e2e8f0", fontSize: 14, width: "100%", outline: "none",
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Market selector */}
      <div style={{ display: "flex", gap: 6 }}>
        {MARKETS.map((m, i) => (
          <button
            key={m.label}
            type="button"
            onClick={() => handleMarket(i)}
            style={{
              padding: "5px 14px", borderRadius: 6, border: "1px solid",
              borderColor: marketIdx === i ? "#6366f1" : "#2d3148",
              background: marketIdx === i ? "#6366f120" : "transparent",
              color: marketIdx === i ? "#818cf8" : "#64748b",
              cursor: "pointer", fontSize: 13, fontWeight: marketIdx === i ? 600 : 400,
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr auto", gap: 12, alignItems: "end" }}>
        <div>
          <label style={{ color: "#64748b", fontSize: 12, display: "block", marginBottom: 6 }}>{t("mtSymbol")}</label>
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} style={{ ...inputStyle, cursor: "pointer" }}>
            {MARKETS[marketIdx].symbols.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ color: "#64748b", fontSize: 12, display: "block", marginBottom: 6 }}>{t("mtAction")}</label>
          <div style={{ display: "flex" }}>
            {(["BUY", "SELL"] as const).map((a) => (
              <button
                key={a} type="button" onClick={() => setAction(a)}
                style={{
                  flex: 1, padding: "10px 0", border: "1px solid",
                  borderColor: action === a ? (a === "BUY" ? "#4ade80" : "#f87171") : "#2d3148",
                  background: action === a ? (a === "BUY" ? "#4ade8020" : "#f8717120") : "#0f1117",
                  color: action === a ? (a === "BUY" ? "#4ade80" : "#f87171") : "#64748b",
                  cursor: "pointer", fontWeight: 600, fontSize: 13,
                  borderRadius: a === "BUY" ? "8px 0 0 8px" : "0 8px 8px 0",
                }}
              >
                {a === "BUY" ? t("mtBuy") : t("mtSell")}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label style={{ color: "#64748b", fontSize: 12, display: "block", marginBottom: 6 }}>
            {t("mtQuantity")} {symbol.endsWith(".T") ? "(shares)" : ""}
          </label>
          <input
            type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)}
            placeholder="e.g. 10" min="0" step="any" style={inputStyle}
          />
        </div>

        <button
          type="submit" disabled={loading}
          style={{
            padding: "10px 24px", borderRadius: 8,
            background: loading ? "#1e2235" : action === "BUY" ? "#4ade8030" : "#f8717130",
            border: `1px solid ${action === "BUY" ? "#4ade80" : "#f87171"}`,
            color: action === "BUY" ? "#4ade80" : "#f87171",
            cursor: loading ? "not-allowed" : "pointer",
            fontWeight: 700, fontSize: 14, whiteSpace: "nowrap",
          }}
        >
          {loading ? t("mtExecuting") : t("mtExecute")}
        </button>
      </div>

      {symbol.endsWith(".T") && (
        <p style={{ color: "#475569", fontSize: 12 }}>
          Japanese stocks are priced in JPY but deducted from your USD cash at the current exchange rate.
        </p>
      )}

      {message && (
        <div style={{
          padding: "10px 14px", borderRadius: 8,
          background: message.type === "success" ? "#4ade8015" : "#f8717115",
          border: `1px solid ${message.type === "success" ? "#4ade80" : "#f87171"}`,
          color: message.type === "success" ? "#4ade80" : "#f87171",
          fontSize: 13,
        }}>
          {message.text}
        </div>
      )}
    </form>
  );
}
