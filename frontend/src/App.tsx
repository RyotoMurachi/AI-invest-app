import React, { useEffect, useState, useCallback } from "react";
import PortfolioSummary from "./components/PortfolioSummary";
import HoldingsTable from "./components/HoldingsTable";
import PriceChart from "./components/PriceChart";
import TradeHistory from "./components/TradeHistory";
import AIPanel from "./components/AIPanel";
import ManualTrade from "./components/ManualTrade";
import PriceTicker from "./components/PriceTicker";
import NewsPanel from "./components/NewsPanel";
import InvestorsPanel from "./components/InvestorsPanel";
import PredictionPanel from "./components/PredictionPanel";
import WatchlistPanel from "./components/WatchlistPanel";
import DataSourcesPanel from "./components/DataSourcesPanel";
import ResearchPanel from "./components/ResearchPanel";
import { useT } from "./i18n";
import {
  fetchPortfolio,
  fetchPrices,
  fetchTrades,
  fetchAiDecisions,
  fetchAutoTrade,
  setAutoTrade,
  resetPortfolio,
  fetchNews,
  fetchInvestors,
  fetchPredictions,
  fetchWatchlist,
  fetchDataSources,
} from "./api/client";

type Tab = "dashboard" | "portfolio" | "trades" | "ai" | "news" | "investors" | "sources" | "research";

const card: React.CSSProperties = {
  background: "#1a1d2e",
  borderRadius: 12,
  border: "1px solid #2d3148",
  padding: 24,
};

const sectionTitle: React.CSSProperties = {
  color: "#e2e8f0",
  fontSize: 16,
  fontWeight: 600,
  marginBottom: 18,
};

export default function App() {
  const { t, toggle: toggleLang } = useT();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [portfolio, setPortfolio] = useState<any>(null);
  const [prices, setPrices] = useState<any[]>([]);
  const [usdjpy, setUsdjpy] = useState<number>(150);
  const [trades, setTrades] = useState<any[]>([]);
  const [aiDecisions, setAiDecisions] = useState<any[]>([]);
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoSchedule, setAutoSchedule] = useState("");
  const [nextRuns, setNextRuns] = useState<{ id: string; next_run: string }[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [investors, setInvestors] = useState<any[]>([]);
  const [predictions, setPredictions] = useState<any>(null);
  const [predictLoading, setPredictLoading] = useState(false);
  const [watchlist, setWatchlist] = useState<any[]>([]);
  const [dataSources, setDataSources] = useState<any>(null);
  const [dsLoading, setDsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [port, prc, trd, ai, auto, nws, inv, wl] = await Promise.all([
        fetchPortfolio(),
        fetchPrices(),
        fetchTrades(),
        fetchAiDecisions(),
        fetchAutoTrade(),
        fetchNews(),
        fetchInvestors(),
        fetchWatchlist(),
      ]);
      setPortfolio(port);
      setPrices(prc.prices || []);
      setUsdjpy(prc.usdjpy || 150);
      setTrades(trd.trades || []);
      setAiDecisions(ai.decisions || []);
      setAutoEnabled(auto.enabled);
      setAutoSchedule(auto.schedule || "");
      setNextRuns(auto.next_runs || []);
      setNews(nws.articles || []);
      setInvestors(inv.investors || []);
      setWatchlist(wl.watchlist || []);
      setLastRefresh(new Date());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDataSources = useCallback(async () => {
    setDsLoading(true);
    try {
      const data = await fetchDataSources();
      setDataSources(data);
    } catch (e) { console.error(e); }
    finally { setDsLoading(false); }
  }, []);

  const loadPredictions = useCallback(async () => {
    setPredictLoading(true);
    try {
      const data = await fetchPredictions();
      setPredictions(data);
    } catch (e) { console.error(e); }
    finally { setPredictLoading(false); }
  }, []);

  useEffect(() => {
    loadAll();
    loadPredictions();
    loadDataSources();
    const interval = setInterval(loadAll, 60_000);
    return () => clearInterval(interval);
  }, [loadAll, loadPredictions, loadDataSources]);

  const handleToggleAuto = async () => {
    const newVal = !autoEnabled;
    await setAutoTrade(newVal);
    setAutoEnabled(newVal);
  };

  const handleReset = async () => {
    if (!confirm(t("resetConfirm"))) return;
    await resetPortfolio();
    await loadAll();
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "dashboard",  label: t("tabDashboard") },
    { id: "portfolio",  label: t("tabPortfolio") },
    { id: "trades",     label: t("tabTrades") },
    { id: "ai",         label: t("tabAI") },
    { id: "news",       label: t("tabNews") },
    { id: "investors",  label: t("tabInvestors") },
    { id: "sources",    label: t("tabSources") },
    { id: "research",   label: t("tabResearch") },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#0f1117" }}>
      {/* Header */}
      <div
        style={{
          padding: "16px 32px",
          borderBottom: "1px solid #1e2235",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "#131620",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 22, fontWeight: 800, background: "linear-gradient(135deg, #6366f1, #a78bfa)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            {t("appTitle")}
          </span>
          <span style={{ color: "#334155", fontSize: 20 }}>|</span>
          <span style={{ color: "#64748b", fontSize: 13 }}>{t("appSubtitle")}</span>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          {lastRefresh && (
            <span style={{ color: "#334155", fontSize: 12 }}>
              {t("updatedAt")} {lastRefresh.toLocaleTimeString()}
            </span>
          )}
          <a
            href="/api/download"
            download="AI-Invest.zip"
            style={{
              padding: "6px 14px",
              borderRadius: 6,
              background: "transparent",
              border: "1px solid #2d3148",
              color: "#64748b",
              cursor: "pointer",
              fontSize: 13,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            ⬇ Download App
          </a>
          <button
            onClick={toggleLang}
            style={{
              padding: "6px 14px",
              borderRadius: 6,
              background: "transparent",
              border: "1px solid #6366f140",
              color: "#818cf8",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            {t("btnLanguage")}
          </button>
          <button
            onClick={loadAll}
            style={{
              padding: "6px 14px",
              borderRadius: 6,
              background: "transparent",
              border: "1px solid #2d3148",
              color: "#94a3b8",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            {t("btnRefresh")}
          </button>
          <button
            onClick={handleReset}
            style={{
              padding: "6px 14px",
              borderRadius: 6,
              background: "transparent",
              border: "1px solid #7f1d1d",
              color: "#f87171",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            {t("btnReset")}
          </button>
        </div>
      </div>

      {/* Price ticker */}
      <PriceTicker prices={prices} usdjpy={usdjpy} />

      {/* Tabs */}
      <div style={{ padding: "0 32px", borderBottom: "1px solid #1e2235", background: "#131620", display: "flex", gap: 4, overflowX: "auto" }}>
        {tabs.map((tb) => (
          <button
            key={tb.id}
            onClick={() => setTab(tb.id)}
            style={{
              padding: "14px 20px",
              background: "transparent",
              border: "none",
              borderBottom: `2px solid ${tab === tb.id ? "#6366f1" : "transparent"}`,
              color: tab === tb.id ? "#818cf8" : "#64748b",
              cursor: "pointer",
              fontWeight: tab === tb.id ? 600 : 400,
              fontSize: 14,
              transition: "all 0.15s",
              whiteSpace: "nowrap",
            }}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: "28px 32px", maxWidth: 1400, margin: "0 auto" }}>
        {loading ? (
          <div style={{ textAlign: "center", padding: "80px 0", color: "#64748b" }}>
            {t("loading")}
          </div>
        ) : (
          <>
            {tab === "dashboard" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                {portfolio && <PortfolioSummary data={portfolio} />}

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
                  <div style={card}>
                    <p style={sectionTitle}>{t("sectionPriceChart")}</p>
                    <PriceChart />
                  </div>
                  <div style={card}>
                    <p style={sectionTitle}>{t("sectionHoldings")}</p>
                    <HoldingsTable holdings={portfolio?.holdings || []} />
                  </div>
                </div>

                <div style={card}>
                  <p style={sectionTitle}>{t("sectionManualTrade")}</p>
                  <ManualTrade onTradeComplete={loadAll} />
                </div>
              </div>
            )}

            {tab === "trades" && (
              <div style={card}>
                <p style={sectionTitle}>{t("tabTrades")}</p>
                <TradeHistory trades={trades} />
              </div>
            )}

            {tab === "ai" && (
              <div style={card}>
                <p style={sectionTitle}>{t("tabAITitle")}</p>
                <AIPanel
                  decisions={aiDecisions}
                  autoEnabled={autoEnabled}
                  autoSchedule={autoSchedule}
                  nextRuns={nextRuns}
                  onToggleAuto={handleToggleAuto}
                  onTradeComplete={loadAll}
                />
              </div>
            )}

            {tab === "news" && (
              <div style={card}>
                <p style={sectionTitle}>{t("tabNewsTitle")}</p>
                <NewsPanel articles={news} onRefresh={loadAll} />
              </div>
            )}

            {tab === "portfolio" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                <WatchlistPanel
                  items={watchlist}
                  onChanged={loadAll}
                />
                <div style={card}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                    <p style={sectionTitle}>{t("tabPortfolioTitle")}</p>
                    <button
                      onClick={loadPredictions}
                      disabled={predictLoading}
                      style={{
                        padding: "6px 16px", borderRadius: 6, border: "1px solid #6366f1",
                        background: "#6366f115", color: "#818cf8",
                        cursor: predictLoading ? "not-allowed" : "pointer", fontSize: 13,
                      }}
                    >
                      {predictLoading ? t("predCalculatingBtn") : t("predRefreshForecast")}
                    </button>
                  </div>
                  <PredictionPanel
                    portfolio={predictions?.portfolio ?? {
                      total_value: portfolio?.total_value ?? 0,
                      cash_balance: portfolio?.cash_balance ?? 0,
                      total_invested: 0,
                      total_pnl: portfolio?.total_gain ?? 0,
                      total_pnl_pct: portfolio?.total_gain_pct ?? 0,
                      predicted_low: 0,
                      predicted_high: 0,
                    }}
                    predictions={predictions?.predictions ?? []}
                    watchlistPredictions={predictions?.watchlist_predictions ?? []}
                    loading={predictLoading}
                  />
                </div>
              </div>
            )}

            {tab === "investors" && (
              <div style={card}>
                <p style={sectionTitle}>{t("tabInvestorsTitle")}</p>
                <InvestorsPanel investors={investors} />
              </div>
            )}

            {tab === "sources" && (
              <div style={card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                  <div>
                    <p style={sectionTitle}>{t("tabSourcesTitle")}</p>
                    <p style={{ color: "#475569", fontSize: 12, marginTop: -12 }}>
                      {t("tabSourcesSubtitle")}
                    </p>
                  </div>
                  <button
                    onClick={loadDataSources}
                    disabled={dsLoading}
                    style={{
                      padding: "6px 16px", borderRadius: 6, border: "1px solid #2d3148",
                      background: "transparent", color: "#64748b",
                      cursor: dsLoading ? "not-allowed" : "pointer", fontSize: 13,
                    }}
                  >
                    {dsLoading ? t("dsRefreshing") : t("dsRefreshStatus")}
                  </button>
                </div>
                <DataSourcesPanel data={dataSources} onRefresh={loadAll} />
              </div>
            )}

            {tab === "research" && (
              <div style={card}>
                <p style={sectionTitle}>{t("researchSectionTitle")}</p>
                <ResearchPanel onRefresh={loadAll} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
