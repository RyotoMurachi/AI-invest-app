import React, { useState } from "react";
import { ExternalLink, RefreshCw, CheckCircle, XCircle, Circle } from "lucide-react";
import { refreshNews } from "../api/client";
import { useT } from "../i18n";

interface FeedEntry {
  name: string;
  symbol: string;
  site_url: string;
  feed_url: string;
  ok: boolean | null;
}

interface PriceSource {
  name: string;
  description: string;
  site_url: string;
  coverage: string[];
  update_freq: string;
  requires_key: boolean;
  cached_symbols?: number;
  last_updated?: string;
}

interface App {
  name: string;
  description: string;
  url: string;
  category: string;
  free: boolean;
  source_code: string | null;
}

interface OSSProject {
  name: string;
  description: string;
  url: string;
  stars_approx: string;
  language: string;
}

interface NewsStats {
  articles_cached: number;
  last_refreshed: string | null;
  refresh_interval: string;
  total_feeds: number;
}

interface Props {
  data: {
    price_sources: PriceSource[];
    news_feeds: FeedEntry[];
    news_stats: NewsStats;
    ai_investing_apps: App[];
    open_source_projects: OSSProject[];
  } | null;
  onRefresh: () => void;
}

type SectionKey = "prices" | "news" | "apps" | "oss";

const CATEGORY_COLORS: Record<string, string> = {
  "Research Platform":   "#818cf8",
  "Algorithmic Trading": "#f59e0b",
  "Trading API":         "#34d399",
  "Backtesting / Algo":  "#f59e0b",
  "AI Signals":          "#a78bfa",
  "AI Scoring":          "#a78bfa",
  "AI Scanner":          "#a78bfa",
  "Portfolio Analysis":  "#60a5fa",
  "Research":            "#60a5fa",
  "Professional":        "#f87171",
  "Robo-Advisor":        "#4ade80",
  "Japan / AI Signals":  "#fb923c",
  "Japan / Research":    "#fb923c",
};

const SYMBOL_COLOR: Record<string, string> = {
  "US market":    "#60a5fa",
  "Japan market": "#fb923c",
  "Crypto":       "#f59e0b",
  "Macro":        "#a78bfa",
};

function StatusDot({ ok }: { ok: boolean | null }) {
  if (ok === true)  return <CheckCircle size={13} style={{ color: "#4ade80", flexShrink: 0 }} />;
  if (ok === false) return <XCircle size={13} style={{ color: "#f87171", flexShrink: 0 }} />;
  return <Circle size={13} style={{ color: "#334155", flexShrink: 0 }} />;
}

function SectionHeader({ title, count, open, onToggle }: {
  title: string; count?: number; open: boolean; onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      style={{
        width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "transparent", border: "none", cursor: "pointer",
        padding: "14px 0", borderBottom: "1px solid #1e2235",
      }}
    >
      <span style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 15 }}>{title}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {count !== undefined && (
          <span style={{
            background: "#1e2235", color: "#64748b", fontSize: 12,
            borderRadius: 10, padding: "1px 8px",
          }}>{count}</span>
        )}
        <span style={{ color: "#475569", fontSize: 16 }}>{open ? "▲" : "▼"}</span>
      </div>
    </button>
  );
}

export default function DataSourcesPanel({ data, onRefresh }: Props) {
  const { t } = useT();
  const [open, setOpen] = useState<Record<SectionKey, boolean>>({
    prices: true, news: true, apps: true, oss: false,
  });
  const [refreshing, setRefreshing] = useState(false);

  const toggle = (k: SectionKey) => setOpen((s) => ({ ...s, [k]: !s[k] }));

  const handleRefreshNews = async () => {
    setRefreshing(true);
    try {
      await refreshNews();
      onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  if (!data) {
    return <div style={{ color: "#475569", padding: "40px 0", textAlign: "center" }}>Loading data sources…</div>;
  }

  const { price_sources, news_feeds, news_stats, ai_investing_apps, open_source_projects } = data;

  const okFeeds   = news_feeds.filter((f) => f.ok === true).length;
  const failFeeds = news_feeds.filter((f) => f.ok === false).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>

      {/* ── Price Data Sources ── */}
      <SectionHeader
        title={t("dsPriceTitle")}
        count={price_sources.length}
        open={open.prices}
        onToggle={() => toggle("prices")}
      />
      {open.prices && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "16px 0" }}>
          {price_sources.map((src) => (
            <div key={src.name} style={{
              background: "#131620", border: "1px solid #2d3148",
              borderRadius: 10, padding: "14px 18px",
              display: "grid", gridTemplateColumns: "1fr auto", gap: 12, alignItems: "start",
            }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <a href={src.site_url} target="_blank" rel="noopener noreferrer"
                    style={{ color: "#818cf8", fontWeight: 700, fontSize: 14, textDecoration: "none" }}>
                    {src.name}
                  </a>
                  <ExternalLink size={12} style={{ color: "#475569" }} />
                  {!src.requires_key && (
                    <span style={{
                      fontSize: 10, color: "#4ade80", background: "#4ade8015",
                      border: "1px solid #4ade8030", borderRadius: 8, padding: "1px 6px",
                    }}>{t("dsNoApiKey")}</span>
                  )}
                </div>
                <p style={{ color: "#94a3b8", fontSize: 13, marginBottom: 8 }}>{src.description}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {src.coverage.map((c) => (
                    <span key={c} style={{
                      fontSize: 11, background: "#1e2235", color: "#64748b",
                      borderRadius: 8, padding: "2px 8px",
                    }}>{c}</span>
                  ))}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <p style={{ color: "#4ade80", fontSize: 12, fontWeight: 600 }}>{src.update_freq}</p>
                {src.cached_symbols !== undefined && (
                  <p style={{ color: "#475569", fontSize: 11, marginTop: 4 }}>
                    {src.cached_symbols} symbols cached
                  </p>
                )}
                {src.last_updated && (
                  <p style={{ color: "#334155", fontSize: 11, marginTop: 2 }}>
                    Updated: {src.last_updated.slice(0, 16)} UTC
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── News Feeds ── */}
      <SectionHeader
        title={t("dsNewsTitle")}
        count={news_feeds.length}
        open={open.news}
        onToggle={() => toggle("news")}
      />
      {open.news && (
        <div style={{ padding: "16px 0" }}>
          <div style={{
            display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap",
            marginBottom: 14, padding: "10px 16px",
            background: "#0f1117", borderRadius: 8, border: "1px solid #1e2235",
          }}>
            <span style={{ color: "#64748b", fontSize: 12 }}>
              <span style={{ color: "#4ade80", fontWeight: 700 }}>{okFeeds}</span> / {news_feeds.length} {t("dsFeedsActive")}
            </span>
            {failFeeds > 0 && (
              <span style={{ color: "#f87171", fontSize: 12 }}>{failFeeds} failed (geo-blocked or rate-limited)</span>
            )}
            <span style={{ color: "#475569", fontSize: 12 }}>
              {news_stats.articles_cached} {t("dsArticlesCached")}
            </span>
            <span style={{ color: "#475569", fontSize: 12 }}>
              {news_stats.refresh_interval}
            </span>
            <button
              onClick={handleRefreshNews}
              disabled={refreshing}
              style={{
                marginLeft: "auto", display: "flex", alignItems: "center", gap: 6,
                padding: "5px 12px", borderRadius: 6, border: "1px solid #2d3148",
                background: "transparent", color: "#818cf8", cursor: "pointer", fontSize: 12,
              }}
            >
              <RefreshCw size={12} style={{ animation: refreshing ? "spin 1s linear infinite" : "none" }} />
              {refreshing ? t("dsRefreshing") : t("dsRefreshAll")}
            </button>
          </div>

          {(["US market", "Japan market", "Crypto", "Macro"] as const).map((cat) => {
            const feeds = news_feeds.filter((f) => f.symbol === cat);
            if (!feeds.length) return null;
            return (
              <div key={cat} style={{ marginBottom: 14 }}>
                <p style={{
                  color: SYMBOL_COLOR[cat] || "#64748b",
                  fontSize: 11, fontWeight: 700, marginBottom: 6,
                  textTransform: "uppercase", letterSpacing: "0.08em",
                }}>
                  {cat === "US market" ? "🇺🇸 US Market" :
                   cat === "Japan market" ? "🇯🇵 Japan Market" :
                   cat === "Crypto" ? "₿ Crypto" : "🌐 Global Macro"}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {feeds.map((f) => (
                    <div key={f.name} style={{
                      display: "flex", alignItems: "center", gap: 10,
                      background: "#131620", borderRadius: 8, padding: "9px 14px",
                      border: "1px solid #1e2235",
                    }}>
                      <StatusDot ok={f.ok} />
                      <span style={{ color: "#e2e8f0", fontSize: 13, fontWeight: 600, minWidth: 180 }}>
                        {f.name}
                      </span>
                      <a
                        href={f.site_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          color: "#475569", fontSize: 12, textDecoration: "none",
                          flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
                      >
                        {f.site_url}
                      </a>
                      <a href={f.site_url} target="_blank" rel="noopener noreferrer"
                        style={{ color: "#334155", flexShrink: 0 }}>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── AI Investing Apps ── */}
      <SectionHeader
        title={t("dsAppsTitle")}
        count={ai_investing_apps.length}
        open={open.apps}
        onToggle={() => toggle("apps")}
      />
      {open.apps && (
        <div style={{ padding: "16px 0" }}>
          {Array.from(new Set(ai_investing_apps.map((a) => a.category))).map((cat) => (
            <div key={cat} style={{ marginBottom: 16 }}>
              <p style={{
                color: CATEGORY_COLORS[cat] || "#64748b",
                fontSize: 11, fontWeight: 700, marginBottom: 8,
                textTransform: "uppercase", letterSpacing: "0.08em",
              }}>
                {cat}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {ai_investing_apps.filter((a) => a.category === cat).map((app) => (
                  <div key={app.name} style={{
                    background: "#131620", border: "1px solid #1e2235",
                    borderRadius: 10, padding: "14px 16px",
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
                      <a
                        href={app.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: CATEGORY_COLORS[app.category] || "#818cf8", fontWeight: 700, fontSize: 14, textDecoration: "none" }}
                        onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                        onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                      >
                        {app.name}
                      </a>
                      <ExternalLink size={11} style={{ color: "#334155" }} />
                      {app.free && (
                        <span style={{
                          fontSize: 10, color: "#4ade80", background: "#4ade8015",
                          border: "1px solid #4ade8030", borderRadius: 8, padding: "1px 6px", marginLeft: "auto",
                        }}>{t("dsFreeTier")}</span>
                      )}
                    </div>
                    <p style={{ color: "#64748b", fontSize: 12, lineHeight: 1.5, marginBottom: app.source_code ? 8 : 0 }}>
                      {app.description}
                    </p>
                    {app.source_code && (
                      <a
                        href={app.source_code}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "#475569", fontSize: 11, textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
                      >
                        <ExternalLink size={10} /> Source code →
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Open Source Projects ── */}
      <SectionHeader
        title={t("dsOSSTitle")}
        count={open_source_projects.length}
        open={open.oss}
        onToggle={() => toggle("oss")}
      />
      {open.oss && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "16px 0" }}>
          {open_source_projects.map((proj) => (
            <div key={proj.name} style={{
              background: "#131620", border: "1px solid #1e2235",
              borderRadius: 10, padding: "14px 16px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
                <a
                  href={proj.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#818cf8", fontWeight: 700, fontSize: 14, textDecoration: "none" }}
                  onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                  onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                >
                  {proj.name}
                </a>
                <ExternalLink size={11} style={{ color: "#334155" }} />
                <span style={{ marginLeft: "auto", color: "#f59e0b", fontSize: 11 }}>⭐ {proj.stars_approx}</span>
              </div>
              <p style={{ color: "#64748b", fontSize: 12, lineHeight: 1.5, marginBottom: 6 }}>
                {proj.description}
              </p>
              <span style={{
                fontSize: 10, color: "#475569", background: "#1e2235",
                borderRadius: 8, padding: "2px 8px",
              }}>{proj.language}</span>
            </div>
          ))}
        </div>
      )}

      <style>{`@keyframes spin { from { transform:rotate(0deg) } to { transform:rotate(360deg) } }`}</style>
    </div>
  );
}
