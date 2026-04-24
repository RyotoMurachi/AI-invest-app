import React, { useState } from "react";
import { addToWatchlist, removeFromWatchlist } from "../api/client";
import { useT } from "../i18n";

interface WatchlistItem {
  id: number;
  symbol: string;
  name: string;
  added_at: string;
}

interface Props {
  items: WatchlistItem[];
  onChanged: () => void;
}

export default function WatchlistPanel({ items, onChanged }: Props) {
  const { t } = useT();
  const [input, setInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  const handleAdd = async () => {
    const sym = input.trim().toUpperCase();
    if (!sym) return;
    setAdding(true);
    setError("");
    try {
      const res = await addToWatchlist(sym);
      if (res.success === false) {
        setError(res.message || "Already in watchlist");
      } else {
        setInput("");
        onChanged();
      }
    } catch {
      setError("Failed to add symbol");
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (symbol: string) => {
    setRemoving(symbol);
    await removeFromWatchlist(symbol);
    setRemoving(null);
    onChanged();
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleAdd();
  };

  return (
    <div style={{
      background: "#131620",
      border: "1px solid #2d3148",
      borderRadius: 12,
      padding: "20px 24px",
      marginBottom: 24,
    }}>
      <p style={{ color: "#e2e8f0", fontSize: 15, fontWeight: 700, marginBottom: 16 }}>
        {t("watchlistTitle")}
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <input
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(""); }}
          onKeyDown={handleKey}
          placeholder={t("watchlistPlaceholder")}
          style={{
            flex: 1,
            background: "#0f1117",
            border: "1px solid #334155",
            borderRadius: 8,
            padding: "9px 14px",
            color: "#e2e8f0",
            fontSize: 14,
            outline: "none",
          }}
        />
        <button
          onClick={handleAdd}
          disabled={adding || !input.trim()}
          style={{
            padding: "9px 20px",
            borderRadius: 8,
            background: adding ? "#1e2235" : "#6366f1",
            border: "none",
            color: adding ? "#64748b" : "#fff",
            fontWeight: 600,
            fontSize: 14,
            cursor: adding || !input.trim() ? "not-allowed" : "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {adding ? t("watchlistAdding") : t("watchlistAdd")}
        </button>
      </div>

      {error && (
        <p style={{ color: "#f87171", fontSize: 12, marginBottom: 12 }}>{error}</p>
      )}

      {items.length === 0 ? (
        <p style={{ color: "#475569", fontSize: 13 }}>
          {t("watchlistEmpty")}
        </p>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {items.map((item) => (
            <div key={item.symbol} style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "#1a1d2e",
              border: "1px solid #2d3148",
              borderRadius: 20,
              padding: "6px 14px",
            }}>
              <span style={{ color: "#818cf8", fontWeight: 700, fontSize: 14 }}>
                {item.symbol}
              </span>
              {item.name && item.name !== item.symbol && (
                <span style={{ color: "#475569", fontSize: 12 }}>{item.name}</span>
              )}
              <button
                onClick={() => handleRemove(item.symbol)}
                disabled={removing === item.symbol}
                style={{
                  background: "transparent",
                  border: "none",
                  color: removing === item.symbol ? "#334155" : "#64748b",
                  cursor: "pointer",
                  fontSize: 16,
                  lineHeight: 1,
                  padding: "0 2px",
                }}
                title={t("watchlistRemove")}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <p style={{ color: "#334155", fontSize: 11, marginTop: 14 }}>
        {t("watchlistHint")}
      </p>
    </div>
  );
}
