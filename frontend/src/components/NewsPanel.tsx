import React, { useState } from "react";
import { RefreshCw, ExternalLink } from "lucide-react";
import { refreshNews } from "../api/client";
import { useT } from "../i18n";

interface Article {
  id: number;
  symbol: string;
  title: string;
  publisher: string;
  published: string;
  link: string;
  category: string;
  source_name?: string;
  source_url?: string;
}

interface Props {
  articles: Article[];
  onRefresh: () => void;
}

const MARKET_LABELS: Record<string, string> = {
  "US market": "🇺🇸", "Japan market": "🇯🇵", "Crypto": "₿", "Macro": "🌐",
  "AAPL": "🇺🇸", "TSLA": "🇺🇸", "MSFT": "🇺🇸", "NVDA": "🇺🇸", "AMZN": "🇺🇸",
  "BTC-USD": "₿", "ETH-USD": "₿",
  "7203.T": "🇯🇵", "6758.T": "🇯🇵", "9984.T": "🇯🇵", "7974.T": "🇯🇵", "9983.T": "🇯🇵",
};

const SYMBOL_NAMES: Record<string, string> = {
  "7203.T": "Toyota", "6758.T": "Sony", "9984.T": "SoftBank",
  "7974.T": "Nintendo", "9983.T": "Uniqlo",
  "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum",
};

type FilterKey = "all" | "us" | "jp" | "crypto" | "macro";

export default function NewsPanel({ articles, onRefresh }: Props) {
  const { t } = useT();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [loading, setLoading] = useState(false);

  const FILTER_OPTIONS: { key: FilterKey; label: string }[] = [
    { key: "all",    label: t("newsFilterAll") },
    { key: "us",     label: t("newsFilterUS") },
    { key: "jp",     label: t("newsFilterJP") },
    { key: "crypto", label: t("newsFilterCrypto") },
    { key: "macro",  label: t("newsFilterMacro") },
  ];

  const handleRefresh = async () => {
    setLoading(true);
    try {
      await refreshNews();
      onRefresh();
    } finally {
      setLoading(false);
    }
  };

  const filtered = articles.filter((a) => {
    if (filter === "all") return true;
    const flag = MARKET_LABELS[a.symbol] || "";
    if (filter === "us") return flag === "🇺🇸";
    if (filter === "jp") return flag === "🇯🇵";
    if (filter === "crypto") return flag === "₿";
    if (filter === "macro") return a.symbol === "Macro" || a.symbol === "US market" || a.symbol === "Japan market";
    return true;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6 }}>
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              style={{
                padding: "4px 12px", borderRadius: 6, border: "1px solid",
                borderColor: filter === f.key ? "#6366f1" : "#2d3148",
                background: filter === f.key ? "#6366f120" : "transparent",
                color: filter === f.key ? "#818cf8" : "#64748b",
                cursor: "pointer", fontSize: 12,
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          onClick={handleRefresh}
          disabled={loading}
          style={{
            marginLeft: "auto", display: "flex", alignItems: "center", gap: 6,
            padding: "5px 12px", borderRadius: 6, border: "1px solid #2d3148",
            background: "transparent", color: "#64748b", cursor: "pointer", fontSize: 12,
          }}
        >
          <RefreshCw size={13} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
          {t("newsRefresh")}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "30px 0", color: "#475569" }}>
          {t("newsEmpty")}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 520, overflowY: "auto" }}>
          {filtered.map((a) => {
            const flag = MARKET_LABELS[a.symbol] || "📰";
            const label = SYMBOL_NAMES[a.symbol] || a.symbol;
            return (
              <div
                key={a.id}
                style={{
                  padding: "12px 14px", background: "#131620", borderRadius: 8,
                  border: "1px solid #1e2235",
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <div style={{ flexShrink: 0, marginTop: 2 }}>
                    <span
                      style={{
                        display: "inline-block", padding: "1px 7px", borderRadius: 20,
                        background: "#1e2235", color: "#64748b", fontSize: 11, whiteSpace: "nowrap",
                      }}
                    >
                      {flag} {label}
                    </span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <a
                      href={a.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        color: "#cbd5e1", fontSize: 13, textDecoration: "none",
                        lineHeight: 1.4, display: "block",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                      onMouseLeave={(e) => (e.currentTarget.style.color = "#cbd5e1")}
                    >
                      {a.title}
                    </a>
                    <div style={{ display: "flex", gap: 10, marginTop: 6, alignItems: "center", flexWrap: "wrap" }}>
                      {(a.source_url || a.link) ? (
                        <a
                          href={a.source_url || a.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            color: "#475569", fontSize: 11, textDecoration: "none",
                            display: "flex", alignItems: "center", gap: 3,
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                          onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
                        >
                          <ExternalLink size={10} />
                          {a.source_name || a.publisher}
                        </a>
                      ) : (
                        <span style={{ color: "#475569", fontSize: 11 }}>{a.source_name || a.publisher}</span>
                      )}
                      <span style={{ color: "#334155", fontSize: 11 }}>{a.published?.slice(0, 16)} UTC</span>
                      {a.link && (
                        <a href={a.link} target="_blank" rel="noopener noreferrer"
                          style={{ color: "#334155", marginLeft: "auto" }}>
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
