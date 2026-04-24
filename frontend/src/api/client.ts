const BASE = "/api";

export async function fetchPortfolio() {
  const r = await fetch(`${BASE}/portfolio`);
  return r.json();
}

export async function fetchPrices() {
  const r = await fetch(`${BASE}/prices`);
  return r.json();
}

export async function fetchHistory(symbol: string, period = "1mo") {
  const r = await fetch(`${BASE}/history/${symbol}?period=${period}`);
  return r.json();
}

export async function fetchTrades(limit = 100) {
  const r = await fetch(`${BASE}/trades?limit=${limit}`);
  return r.json();
}

export async function fetchAiDecisions() {
  const r = await fetch(`${BASE}/ai-decisions`);
  return r.json();
}

export async function runAiTrade() {
  const r = await fetch(`${BASE}/ai-trade`, { method: "POST" });
  return r.json();
}

export async function runInvestorTrade(investor: string) {
  const r = await fetch(`${BASE}/ai-trade/investor/${encodeURIComponent(investor)}`, { method: "POST" });
  return r.json();
}

export async function fetchActiveInvestors() {
  const r = await fetch(`${BASE}/investors/active`);
  return r.json();
}

export async function manualTrade(symbol: string, action: string, quantity: number) {
  const r = await fetch(`${BASE}/trade`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol, action, quantity }),
  });
  return r.json();
}

export async function fetchAutoTrade() {
  const r = await fetch(`${BASE}/auto-trade`);
  return r.json();
}

export async function setAutoTrade(enabled: boolean) {
  const r = await fetch(`${BASE}/auto-trade/${enabled}`, { method: "POST" });
  return r.json();
}

export async function resetPortfolio() {
  const r = await fetch(`${BASE}/reset`, { method: "POST" });
  return r.json();
}

export async function fetchPredictions() {
  const r = await fetch(`${BASE}/predict`);
  return r.json();
}

export async function fetchNews(limit = 50) {
  const r = await fetch(`${BASE}/news?limit=${limit}`);
  return r.json();
}

export async function refreshNews() {
  const r = await fetch(`${BASE}/news/refresh`, { method: "POST" });
  return r.json();
}

export async function fetchInvestors(market?: string) {
  const url = market ? `${BASE}/investors?market=${market}` : `${BASE}/investors`;
  const r = await fetch(url);
  return r.json();
}

export async function fetchWatchlist() {
  const r = await fetch(`${BASE}/watchlist`);
  return r.json();
}

export async function addToWatchlist(symbol: string, name = "") {
  const r = await fetch(`${BASE}/watchlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol, name }),
  });
  return r.json();
}

export async function removeFromWatchlist(symbol: string) {
  const r = await fetch(`${BASE}/watchlist/${encodeURIComponent(symbol)}`, { method: "DELETE" });
  return r.json();
}

export async function fetchDataSources() {
  const r = await fetch(`${BASE}/data-sources`);
  return r.json();
}
