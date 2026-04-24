import sqlite3
import os
import json
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(__file__), "invest.db")
STARTING_BALANCE = 100_000.0
US_SYMBOLS   = ["AAPL", "TSLA", "MSFT", "NVDA", "AMZN"]
CRYPTO_SYMBOLS = ["BTC-USD", "ETH-USD"]
JP_SYMBOLS   = ["7203.T", "6758.T", "9984.T", "7974.T", "9983.T"]
TRACKED_SYMBOLS = US_SYMBOLS + CRYPTO_SYMBOLS + JP_SYMBOLS
FX_SYMBOL = "USDJPY=X"

JP_NAMES = {
    "7203.T": "Toyota",
    "6758.T": "Sony",
    "9984.T": "SoftBank",
    "7974.T": "Nintendo",
    "9983.T": "Fast Retailing",
}


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db():
    with get_conn() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS portfolio (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                cash_balance REAL NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS holdings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                symbol TEXT NOT NULL UNIQUE,
                quantity REAL NOT NULL DEFAULT 0,
                avg_cost REAL NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS trades (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                symbol TEXT NOT NULL,
                action TEXT NOT NULL,
                quantity REAL NOT NULL,
                price REAL NOT NULL,
                total_value REAL NOT NULL,
                reason TEXT,
                philosophy TEXT,
                ai_decision INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS ai_decisions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                analysis TEXT NOT NULL,
                news_impact TEXT,
                trades_executed TEXT,
                portfolio_value_before REAL,
                portfolio_value_after REAL
            );

            CREATE TABLE IF NOT EXISTS news_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                symbol TEXT NOT NULL,
                title TEXT NOT NULL,
                publisher TEXT,
                published TEXT,
                link TEXT,
                category TEXT,
                fetched_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS investor_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                market TEXT NOT NULL,
                style TEXT NOT NULL,
                focus_assets TEXT NOT NULL,
                strategy TEXT NOT NULL,
                buy_signal TEXT NOT NULL,
                sell_signal TEXT NOT NULL,
                key_metric TEXT NOT NULL,
                recent_moves TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS price_cache (
                symbol TEXT PRIMARY KEY,
                price REAL NOT NULL,
                price_usd REAL NOT NULL DEFAULT 0,
                currency TEXT NOT NULL DEFAULT 'USD',
                change_pct REAL NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS fx_rates (
                pair TEXT PRIMARY KEY,
                rate REAL NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS watchlist (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                symbol TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL DEFAULT '',
                added_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS research_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query TEXT NOT NULL,
                query_type TEXT NOT NULL DEFAULT 'investor',
                data TEXT NOT NULL,
                fact_check_score INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
        """)

        existing = conn.execute("SELECT id FROM portfolio WHERE id = 1").fetchone()
        if not existing:
            now = datetime.utcnow().isoformat()
            conn.execute(
                "INSERT INTO portfolio (id, cash_balance, updated_at) VALUES (1, ?, ?)",
                (STARTING_BALANCE, now),
            )
            conn.commit()

        _migrate(conn)
        _seed_investor_profiles(conn)


def get_portfolio(conn):
    row = conn.execute("SELECT * FROM portfolio WHERE id = 1").fetchone()
    return dict(row) if row else {"cash_balance": STARTING_BALANCE}


def get_holdings(conn):
    rows = conn.execute(
        "SELECT * FROM holdings WHERE quantity > 0 ORDER BY symbol"
    ).fetchall()
    return [dict(r) for r in rows]


def get_trades(conn, limit=100):
    rows = conn.execute(
        "SELECT * FROM trades ORDER BY timestamp DESC LIMIT ?", (limit,)
    ).fetchall()
    return [dict(r) for r in rows]


def get_ai_decisions(conn, limit=20):
    rows = conn.execute(
        "SELECT * FROM ai_decisions ORDER BY timestamp DESC LIMIT ?", (limit,)
    ).fetchall()
    return [dict(r) for r in rows]


def get_cached_prices(conn):
    rows = conn.execute("SELECT * FROM price_cache").fetchall()
    return {r["symbol"]: dict(r) for r in rows}


def upsert_price_cache(conn, symbol: str, price: float, price_usd: float,
                       currency: str, change_pct: float):
    now = datetime.utcnow().isoformat()
    conn.execute(
        """INSERT INTO price_cache (symbol, price, price_usd, currency, change_pct, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(symbol) DO UPDATE SET price=excluded.price, price_usd=excluded.price_usd,
           currency=excluded.currency, change_pct=excluded.change_pct, updated_at=excluded.updated_at""",
        (symbol, price, price_usd, currency, change_pct, now),
    )


def upsert_fx_rate(conn, pair: str, rate: float):
    now = datetime.utcnow().isoformat()
    conn.execute(
        """INSERT INTO fx_rates (pair, rate, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(pair) DO UPDATE SET rate=excluded.rate, updated_at=excluded.updated_at""",
        (pair, rate, now),
    )


def get_fx_rate(conn, pair: str) -> float:
    row = conn.execute("SELECT rate FROM fx_rates WHERE pair = ?", (pair,)).fetchone()
    return row["rate"] if row else 150.0


def save_news(conn, articles: list):
    now = datetime.utcnow().isoformat()
    conn.execute("DELETE FROM news_cache WHERE fetched_at < datetime('now', '-3 hours')")
    for a in articles:
        conn.execute(
            """INSERT OR IGNORE INTO news_cache
               (symbol, title, publisher, published, link, category, source_name, source_url, fetched_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (a.get("symbol", ""), a.get("title", ""), a.get("publisher", ""),
             a.get("published", ""), a.get("link", ""), a.get("category", ""),
             a.get("source_name", ""), a.get("source_url", ""), now),
        )


def get_cached_news(conn, limit: int = 60) -> list:
    rows = conn.execute(
        "SELECT * FROM news_cache ORDER BY published DESC LIMIT ?", (limit,)
    ).fetchall()
    return [dict(r) for r in rows]


INVESTOR_PROFILES = [
    {
        "name": "Masayoshi Son",
        "market": "Japan",
        "style": "Platform Vision / Moonshot",
        "focus_assets": "AI companies, tech platforms, robotics, digital infrastructure, SoftBank Vision Fund holdings",
        "strategy": "Bet on dominant platforms of the next tech era. Invests in founder-led AI/tech companies at inflection points. 300-year vision for ASI.",
        "buy_signal": "AI/tech at platform shift inflection; founder with 10-30yr vision; exponential TAM; companies enabling AI/robotics convergence",
        "sell_signal": "Platform becomes obsolete due to next shift; founder exits; technology displaced",
        "key_metric": "Is this the dominant platform of the next technology era?",
        "recent_moves": "2025: $34.6B into OpenAI (11% stake); sold $5.8B Nvidia to fund OpenAI; acquired ABB Robotics $5.4B; chair of Stargate AI project",
    },
    {
        "name": "Yoshiaki Murakami",
        "market": "Japan",
        "style": "Activist / Corporate Governance",
        "focus_assets": "Japanese stocks with PBR <1.0, companies with idle cash, undervalued conglomerates, TSE-listed companies with weak governance",
        "strategy": "Balance sheet arbitrage. Buy stocks trading below book value, push management for buybacks/dividends/divestitures.",
        "buy_signal": "PBR < 1.0; large idle cash vs market cap; poor capital allocation; no dividend/buyback policy; management entrenched",
        "sell_signal": "Management implements buybacks; stock reaches book value; governance improves",
        "key_metric": "Market cap vs Net Cash + Assets. Nearly 50% of Topix 500 trades below book — target these.",
        "recent_moves": "2025: Built 5.2% stake in Fuji Media Holdings; Fuji responded with large buyback; ongoing PBR activism across multiple Topix companies",
    },
    {
        "name": "Hideto Fujino",
        "market": "Japan",
        "style": "Niche Growth / Small-Cap",
        "focus_assets": "Japanese small/mid-cap niche market leaders, overlooked growth companies, companies with international expansion potential",
        "strategy": "Find hidden champions — small-cap niche leaders overlooked by institutions. Deep management research (6,500+ exec interviews). 3-7yr hold.",
        "buy_signal": "Niche market leader; expanding TAM; passionate founder-run management; undiscovered by institutions; international growth path",
        "sell_signal": "Valuation overextends vs growth; management change; thesis invalidation",
        "key_metric": "Is this the undisputed leader of a growing, under-appreciated niche?",
        "recent_moves": "2025: Hifumi Fund AUM ~¥1.3T; 4 consecutive R&I Fund Awards; maintained focus on small-cap Japanese growth with ESG lens",
    },
    {
        "name": "CIS",
        "market": "Japan",
        "style": "Momentum / Trend Following",
        "focus_assets": "Nikkei 225 futures, highly liquid Japanese stocks, USD/JPY pair as leading indicator",
        "strategy": "Pure momentum trading. Buy what is being bought, sell what is being sold. No fundamentals. Strict stop-loss discipline.",
        "buy_signal": "Clear trend established; volume increasing on up moves; USD/JPY signals; price breaking to new highs; market participant accumulation visible",
        "sell_signal": "Trend breaks — exit immediately; stop-loss triggers; breakout failure; momentum stalls",
        "key_metric": "Is price trending with volume confirmation? USD/JPY direction as leading indicator for export stocks.",
        "recent_moves": "Ongoing: Nikkei 225 directional trend trades; consistent momentum strategy; no major philosophy shifts",
    },
    {
        "name": "Daisuke Gomi",
        "market": "Japan",
        "style": "Concentrated Long-Term Conviction",
        "focus_assets": "Japanese biotech, gaming, digital health, AI companies; SoSei/Nxera Pharma (10.64% stake), Mixi, small-cap growth",
        "strategy": "Extreme concentration in 2-3 game-changing companies. 10-20 year horizon. Ignore drawdowns. No leverage. 10 min/day active management.",
        "buy_signal": "Game-changing product with proven PMF; nascent industry (biotech/AI/gaming); 10-50x potential in 20 years; founder with long-term vision",
        "sell_signal": "Almost never — only thesis invalidation; ignores 50%+ drawdowns completely",
        "key_metric": "Can this company be 10-50x larger in 20 years?",
        "recent_moves": "2025: Maintained 10.64% stake in SoSei/Nxera Pharma; added AI/DX satellite positions; total wealth ~¥20B built from ¥1M",
    },
    {
        "name": "Warren Buffett",
        "market": "US",
        "style": "Value / Intrinsic Value",
        "focus_assets": "US large-cap with durable moats: consumer staples, financials, insurance, energy, US tech (Apple); avoids unprofitable tech, crypto",
        "strategy": "Buy wonderful businesses at fair prices. Calculate intrinsic value via DCF. Hold forever. Economic moat + management quality are paramount.",
        "buy_signal": "P/E × P/B ≤ 22.5; margin of safety 20-30%+ below intrinsic value; durable moat; Debt/Equity <0.5; consistent FCF; ROE >15%",
        "sell_signal": "Stock far above intrinsic value; moat erosion; better opportunity; management quality decline",
        "key_metric": "Would I be happy owning this for 20 years if markets closed tomorrow?",
        "recent_moves": "2025: Sold 50% of Apple stake; $347B cash (record); bought Dominos + Constellation Brands; increased Occidental to 28%; net seller 8+ quarters",
    },
    {
        "name": "Ray Dalio",
        "market": "US",
        "style": "Macro / Risk Parity",
        "focus_assets": "Equities, bonds, commodities, currencies, gold; diversified across all asset classes based on macro regime; Bridgewater Pure Alpha and All Weather",
        "strategy": "Macro regime drives all decisions. Risk parity: allocate by risk not capital. Systematic, algorithmic. Diversify across uncorrelated assets.",
        "buy_signal": "Interest rate cycle inflection; early/mid expansion cycle; credit spreads widening beyond fundamentals; macro regime favors asset class",
        "sell_signal": "Late-cycle signals; rising real rates; debt cycle peak; risk premium compression; geopolitical escalation",
        "key_metric": "What is the current macro regime? (expansion/stagflation/deflation/recession)",
        "recent_moves": "2025: Positioned for rate decline; defensive macro stance; increased safe-haven/gold exposure; debt sustainability warnings published",
    },
    {
        "name": "Ken Griffin",
        "market": "US",
        "style": "Quantitative / Multi-Strategy",
        "focus_assets": "US equities long/short, fixed income, commodities, currencies, derivatives; statistical arbitrage across all markets; Citadel Wellington",
        "strategy": "Statistical edge across multiple uncorrelated strategies. Exploit pricing inefficiencies. Risk management first. Position size = conviction / volatility.",
        "buy_signal": "Statistical mispricings; mean reversion setups; volatility regime shifts; consensus too crowded (fade it); cross-market arbitrage opportunities",
        "sell_signal": "Statistical edge exhausted; trailing stops triggered; volatility spikes beyond expected range; risk limits hit",
        "key_metric": "Where does a quantifiable statistical edge exist today?",
        "recent_moves": "2025: Wellington returned +10.2%; tactical trading +18.6%; fundamental equity +14.5%; all 5 strategies positive; argued against defensive crowding",
    },
    {
        "name": "Cathie Wood",
        "market": "US",
        "style": "Disruptive Innovation",
        "focus_assets": "AI/ML infrastructure, genomics/biotech, robotics, autonomous vehicles, blockchain/crypto, energy storage; NVDA, Tesla, Coinbase, Roku typical",
        "strategy": "S-curve adoption investing. 5-7 year horizon. Wright's Law cost curve declines enable new markets. Short-term drops = buying opportunity.",
        "buy_signal": "Early S-curve adoption; 30-50%+ revenue growth; AI/robotics/genomics platform; cost curve declining; 5yr TAM expansion clearly visible",
        "sell_signal": "Adoption curve matures; competition commoditizes; trim appreciated winners to fund earlier-stage opportunities",
        "key_metric": "What will this company's market cap be in 5 years at full technology adoption?",
        "recent_moves": "2025-2026: ARKK outperformed S&P 500; maintained AI/robotics/genomics core themes; continued active rebalancing; added earlier-stage AI companies",
    },
    {
        "name": "Bill Ackman",
        "market": "US",
        "style": "Concentrated Activist Value",
        "focus_assets": "US large-cap quality businesses: Uber, Brookfield, Amazon, Meta; prefers capital-light recurring revenue; avoids cyclicals and unprofitable tech",
        "strategy": "8-12 concentrated positions. Deep 6-18 month research. Buy quality businesses at discount with clear catalyst. Long-duration compounders.",
        "buy_signal": "ROIC 15%+; pricing power; high margins; trading below intrinsic value; clear catalyst (management change/capital return/strategy pivot); 10+ yr runway",
        "sell_signal": "Thesis achieved at fair value; management fails catalyst; better risk/reward elsewhere; trim winners to fund higher conviction entries",
        "key_metric": "Is this an excellent business with a clear catalyst to unlock value?",
        "recent_moves": "2025: Uber 20% of portfolio; Brookfield 18%; Amazon +65% increase; Meta new 11% position; Hertz turnaround 19.8% stake; preparing Pershing Square IPO 2026",
    },
]


def _seed_investor_profiles(conn):
    now = datetime.utcnow().isoformat()
    for p in INVESTOR_PROFILES:
        conn.execute(
            """INSERT INTO investor_profiles
               (name, market, style, focus_assets, strategy, buy_signal, sell_signal, key_metric, recent_moves, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(name) DO UPDATE SET
               focus_assets=excluded.focus_assets, strategy=excluded.strategy,
               buy_signal=excluded.buy_signal, sell_signal=excluded.sell_signal,
               recent_moves=excluded.recent_moves, updated_at=excluded.updated_at""",
            (p["name"], p["market"], p["style"], p["focus_assets"], p["strategy"],
             p["buy_signal"], p["sell_signal"], p["key_metric"], p["recent_moves"], now),
        )
    conn.commit()


def get_investor_profiles(conn, market: str = None) -> list:
    if market:
        rows = conn.execute(
            "SELECT * FROM investor_profiles WHERE market=? ORDER BY id", (market,)
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM investor_profiles ORDER BY id").fetchall()
    return [dict(r) for r in rows]


def get_watchlist(conn) -> list:
    rows = conn.execute("SELECT * FROM watchlist ORDER BY added_at DESC").fetchall()
    return [dict(r) for r in rows]


def add_to_watchlist(conn, symbol: str, name: str = "") -> bool:
    now = datetime.utcnow().isoformat()
    try:
        conn.execute(
            "INSERT INTO watchlist (symbol, name, added_at) VALUES (?, ?, ?)",
            (symbol, name, now),
        )
        return True
    except Exception:
        return False


def remove_from_watchlist(conn, symbol: str):
    conn.execute("DELETE FROM watchlist WHERE symbol = ?", (symbol,))


def get_setting(conn, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(conn, key: str, value: str):
    now = datetime.utcnow().isoformat()
    conn.execute(
        """INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at""",
        (key, value, now),
    )


def _migrate(conn):
    """Apply any schema migrations that may be missing from an existing DB."""
    migrations = [
        "ALTER TABLE trades ADD COLUMN philosophy TEXT",
        "ALTER TABLE ai_decisions ADD COLUMN news_impact TEXT",
        "ALTER TABLE trades ADD COLUMN horizon TEXT",
        "ALTER TABLE news_cache ADD COLUMN source_name TEXT DEFAULT ''",
        "ALTER TABLE news_cache ADD COLUMN source_url TEXT DEFAULT ''",
    ]
    for sql in migrations:
        try:
            conn.execute(sql)
            conn.commit()
        except Exception:
            pass  # column already exists


def get_research_profiles(conn) -> list:
    rows = conn.execute("SELECT id, query, query_type, fact_check_score, created_at, updated_at FROM research_profiles ORDER BY updated_at DESC").fetchall()
    return [dict(r) for r in rows]


def get_research_profile(conn, profile_id: int) -> dict | None:
    row = conn.execute("SELECT * FROM research_profiles WHERE id = ?", (profile_id,)).fetchone()
    if not row:
        return None
    d = dict(row)
    try:
        d["data"] = json.loads(d["data"])
    except Exception:
        pass
    return d


def upsert_research_profile(conn, query: str, query_type: str, data: dict, score: int) -> int:
    import json as _json
    now = datetime.utcnow().isoformat()
    existing = conn.execute("SELECT id FROM research_profiles WHERE lower(query) = lower(?)", (query,)).fetchone()
    if existing:
        conn.execute(
            "UPDATE research_profiles SET data=?, fact_check_score=?, updated_at=? WHERE id=?",
            (_json.dumps(data, ensure_ascii=False), score, now, existing["id"]),
        )
        return existing["id"]
    cur = conn.execute(
        "INSERT INTO research_profiles (query, query_type, data, fact_check_score, created_at, updated_at) VALUES (?,?,?,?,?,?)",
        (query, query_type, _json.dumps(data, ensure_ascii=False), score, now, now),
    )
    return cur.lastrowid


def delete_research_profile(conn, profile_id: int):
    conn.execute("DELETE FROM research_profiles WHERE id = ?", (profile_id,))
