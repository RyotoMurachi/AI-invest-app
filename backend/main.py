from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from datetime import datetime
from apscheduler.schedulers.background import BackgroundScheduler
import os
import io
import zipfile
import json
import threading

from database import (
    init_db, get_conn, get_portfolio, get_holdings, get_trades,
    get_ai_decisions, get_cached_prices, upsert_price_cache, upsert_fx_rate, get_fx_rate,
    save_news, get_cached_news, get_investor_profiles, get_setting, set_setting,
    get_watchlist, add_to_watchlist, remove_from_watchlist,
    get_research_profiles, get_research_profile, upsert_research_profile, delete_research_profile,
    TRACKED_SYMBOLS, STARTING_BALANCE, JP_SYMBOLS, JP_NAMES,
)
from research_service import research_query
from price_service import fetch_all_prices, fetch_history, fetch_usdjpy
from news_service import fetch_all_news, build_news_context, get_feed_registry
from prediction_service import predict_portfolio, predict_watchlist, build_history_context
from ai_trader import run_ai_trade
from simulation_trader import run_simulation_trade, run_single_investor, get_today_investors, get_all_investors

app = FastAPI(title="AI Invest Simulator")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()

# ── Scheduler ───────────────────────────────────────────────────────────────
scheduler = BackgroundScheduler()

# Load persisted auto-trade state from DB (default True = always-on daily trading)
with get_conn() as _conn:
    _saved = get_setting(_conn, "auto_trade_enabled", "true")
auto_trade_enabled = {"enabled": _saved.lower() == "true"}

_price_lock = threading.Lock()


_news_lock = threading.Lock()


def refresh_prices_job():
    with _price_lock:
        prices, usdjpy = fetch_all_prices(TRACKED_SYMBOLS)
        with get_conn() as conn:
            upsert_fx_rate(conn, "USDJPY", usdjpy)
            for sym, data in prices.items():
                upsert_price_cache(
                    conn, sym,
                    data["price"], data["price_usd"],
                    data["currency"], data["change_pct"],
                )
            conn.commit()


def refresh_news_job():
    with _news_lock:
        articles = fetch_all_news(TRACKED_SYMBOLS)
        with get_conn() as conn:
            save_news(conn, articles)
            conn.commit()


def auto_trade_job():
    if not auto_trade_enabled["enabled"]:
        return
    _execute_ai_trade()


scheduler.add_job(refresh_prices_job, "interval", minutes=5, id="price_refresh")
scheduler.add_job(refresh_news_job, "interval", minutes=30, id="news_refresh")
# Daily auto-trade: 09:00 JST (00:00 UTC) = Tokyo pre-market
# Daily auto-trade: 22:00 JST (13:00 UTC) = NYSE mid-session
scheduler.add_job(auto_trade_job, "cron", hour=0,  minute=0,  id="auto_trade_morning")
scheduler.add_job(auto_trade_job, "cron", hour=13, minute=0,  id="auto_trade_nyse")
scheduler.start()

refresh_prices_job()
refresh_news_job()


# ── Helpers ──────────────────────────────────────────────────────────────────

def compute_portfolio_value(portfolio: dict, holdings: list, prices: dict) -> float:
    """All values in USD. prices dict keyed by symbol, value has price_usd."""
    value = portfolio.get("cash_balance", 0)
    for h in holdings:
        p_usd = prices.get(h["symbol"], {}).get("price_usd", h["avg_cost"])
        value += h["quantity"] * p_usd
    return value


def _execute_trade(conn, symbol: str, action: str, quantity: float,
                   price_usd: float, price_native: float,
                   reason: str = None, philosophy: str = None, ai_decision: bool = False,
                   horizon: str = None):
    """All cash operations in USD. price stored as USD equivalent."""
    total_usd = quantity * price_usd
    now = datetime.utcnow().isoformat()

    portfolio = get_portfolio(conn)
    cash = portfolio["cash_balance"]

    if action == "BUY":
        if total_usd > cash:
            raise ValueError(f"Insufficient cash: need ${total_usd:.2f}, have ${cash:.2f}")
        new_cash = cash - total_usd

        existing = conn.execute(
            "SELECT quantity, avg_cost FROM holdings WHERE symbol = ?", (symbol,)
        ).fetchone()
        if existing:
            old_qty = existing["quantity"]
            old_avg = existing["avg_cost"]
            new_qty = old_qty + quantity
            new_avg = (old_qty * old_avg + total_usd) / new_qty
            conn.execute(
                "UPDATE holdings SET quantity=?, avg_cost=?, updated_at=? WHERE symbol=?",
                (new_qty, new_avg, now, symbol),
            )
        else:
            conn.execute(
                "INSERT INTO holdings (symbol, quantity, avg_cost, updated_at) VALUES (?,?,?,?)",
                (symbol, quantity, price_usd, now),
            )

    elif action == "SELL":
        existing = conn.execute(
            "SELECT quantity, avg_cost FROM holdings WHERE symbol = ?", (symbol,)
        ).fetchone()
        if not existing or existing["quantity"] < quantity:
            held = existing["quantity"] if existing else 0
            raise ValueError(f"Insufficient shares: need {quantity}, have {held:.4f}")
        new_qty = existing["quantity"] - quantity
        new_cash = cash + total_usd
        conn.execute(
            "UPDATE holdings SET quantity=?, updated_at=? WHERE symbol=?",
            (new_qty, now, symbol),
        )
    else:
        raise ValueError(f"Unknown action: {action}")

    conn.execute(
        "UPDATE portfolio SET cash_balance=?, updated_at=? WHERE id=1",
        (new_cash, now),
    )
    conn.execute(
        """INSERT INTO trades (timestamp, symbol, action, quantity, price, total_value, reason, philosophy, ai_decision, horizon)
           VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (now, symbol, action, quantity, price_native, total_usd, reason, philosophy, 1 if ai_decision else 0, horizon),
    )


def _execute_ai_trade():
    with get_conn() as conn:
        portfolio = get_portfolio(conn)
        holdings = get_holdings(conn)
        trades = get_trades(conn, limit=20)
        cached = get_cached_prices(conn)
        usdjpy = get_fx_rate(conn, "USDJPY")
        cached_news = get_cached_news(conn, limit=50)

    prices = {
        sym: {
            "price": v["price"], "price_usd": v["price_usd"],
            "currency": v["currency"], "change_pct": v["change_pct"],
        }
        for sym, v in cached.items()
    }
    if not prices:
        prices, usdjpy = fetch_all_prices(TRACKED_SYMBOLS)

    news_context = build_news_context(cached_news)
    held_symbols = [h["symbol"] for h in holdings]
    history_context = build_history_context(held_symbols) if held_symbols else ""
    combined_context = f"{news_context}\n\n{history_context}" if history_context else news_context
    value_before = compute_portfolio_value(portfolio, holdings, prices)

    try:
        # Try Claude API first; fall back to local simulation if key missing/invalid
        api_key = os.getenv("ANTHROPIC_API_KEY", "")
        if api_key and api_key != "your_api_key_here":
            decision = run_ai_trade(portfolio, holdings, prices, trades, usdjpy, combined_context)
        else:
            decision = run_simulation_trade(portfolio, holdings, prices, trades, usdjpy, combined_context)
    except Exception as e:
        # If Claude API fails for any reason, fall back to simulation
        try:
            decision = run_simulation_trade(portfolio, holdings, prices, trades, usdjpy, combined_context)
        except Exception as e2:
            return {"error": str(e2)}

    executed_trades = []
    errors = []
    with get_conn() as conn:
        for trade in decision.get("trades", []):
            sym = trade.get("symbol", "")
            if not sym.endswith(".T"):
                sym = sym.upper()
            action = trade.get("action", "").upper()
            quantity = float(trade.get("quantity", 0))
            reason = trade.get("reason", "")
            philosophy = trade.get("philosophy", "")
            p = prices.get(sym, {})
            price_usd = p.get("price_usd")
            price_native = p.get("price")
            if not price_usd or quantity <= 0:
                errors.append(f"Invalid trade: {trade}")
                continue
            try:
                _execute_trade(conn, sym, action, quantity, price_usd, price_native,
                               reason, philosophy, ai_decision=True)
                executed_trades.append(trade)
            except ValueError as e:
                errors.append(str(e))

        updated_portfolio = get_portfolio(conn)
        updated_holdings = get_holdings(conn)
        value_after = compute_portfolio_value(updated_portfolio, updated_holdings, prices)

        now = datetime.utcnow().isoformat()
        conn.execute(
            """INSERT INTO ai_decisions
               (timestamp, analysis, news_impact, trades_executed, portfolio_value_before, portfolio_value_after)
               VALUES (?,?,?,?,?,?)""",
            (now, decision.get("analysis", ""), decision.get("news_impact", ""),
             json.dumps(executed_trades), value_before, value_after),
        )
        conn.commit()

    return {
        "analysis": decision.get("analysis", ""),
        "news_impact": decision.get("news_impact", ""),
        "trades_executed": executed_trades,
        "errors": errors,
        "portfolio_value_before": value_before,
        "portfolio_value_after": value_after,
    }


# ── API Routes ────────────────────────────────────────────────────────────────

@app.get("/api/portfolio")
def api_portfolio():
    with get_conn() as conn:
        portfolio = get_portfolio(conn)
        holdings = get_holdings(conn)
        cached = get_cached_prices(conn)

    prices = {
        sym: {"price": v["price"], "price_usd": v["price_usd"],
              "currency": v["currency"], "change_pct": v["change_pct"]}
        for sym, v in cached.items()
    }
    total_value = compute_portfolio_value(portfolio, holdings, prices)
    total_gain = total_value - STARTING_BALANCE
    total_gain_pct = (total_gain / STARTING_BALANCE) * 100

    enriched_holdings = []
    for h in holdings:
        sym = h["symbol"]
        p = prices.get(sym, {})
        current_price_usd = p.get("price_usd", h["avg_cost"])
        current_price_native = p.get("price", h["avg_cost"])
        currency = p.get("currency", "USD")
        current_value = h["quantity"] * current_price_usd
        cost_basis = h["quantity"] * h["avg_cost"]
        pnl = current_value - cost_basis
        pnl_pct = (pnl / cost_basis * 100) if cost_basis > 0 else 0
        enriched_holdings.append({
            **h,
            "current_price": current_price_native,
            "current_price_usd": current_price_usd,
            "currency": currency,
            "current_value": current_value,
            "pnl": pnl,
            "pnl_pct": pnl_pct,
            "change_pct": p.get("change_pct", 0),
            "name": JP_NAMES.get(sym, sym),
        })

    return {
        "cash_balance": portfolio["cash_balance"],
        "total_value": total_value,
        "total_gain": total_gain,
        "total_gain_pct": total_gain_pct,
        "starting_balance": STARTING_BALANCE,
        "holdings": enriched_holdings,
    }


@app.get("/api/prices")
def api_prices():
    refresh_prices_job()
    with get_conn() as conn:
        cached = get_cached_prices(conn)
        usdjpy = get_fx_rate(conn, "USDJPY")
    prices = []
    for sym, v in cached.items():
        prices.append({**v, "name": JP_NAMES.get(sym, sym)})
    return {"prices": prices, "usdjpy": usdjpy}


@app.get("/api/history/{symbol:path}")
def api_history(symbol: str, period: str = "1mo"):
    data = fetch_history(symbol, period=period)
    return {"symbol": symbol, "history": data}


@app.get("/api/trades")
def api_trades(limit: int = 100):
    with get_conn() as conn:
        trades = get_trades(conn, limit=limit)
    return {"trades": trades}


@app.get("/api/ai-decisions")
def api_ai_decisions():
    with get_conn() as conn:
        decisions = get_ai_decisions(conn)
    parsed = []
    for d in decisions:
        item = dict(d)
        try:
            item["trades_executed"] = json.loads(item["trades_executed"] or "[]")
        except Exception:
            item["trades_executed"] = []
        parsed.append(item)
    return {"decisions": parsed}


class ManualTradeRequest(BaseModel):
    symbol: str
    action: str
    quantity: float
    reason: str = "Manual trade"
    philosophy: str = ""
    horizon: str = ""


@app.post("/api/trade")
def api_manual_trade(req: ManualTradeRequest):
    symbol = req.symbol if req.symbol.endswith(".T") else req.symbol.upper()
    action = req.action.upper()
    if action not in ("BUY", "SELL"):
        raise HTTPException(status_code=400, detail="action must be BUY or SELL")
    if req.quantity <= 0:
        raise HTTPException(status_code=400, detail="quantity must be positive")

    with get_conn() as conn:
        cached = get_cached_prices(conn)

    price_data = cached.get(symbol)
    if not price_data:
        prices, _ = fetch_all_prices([symbol])
        if symbol not in prices:
            raise HTTPException(status_code=404, detail=f"Price not found for {symbol}")
        price_data = prices[symbol]

    price_usd = price_data["price_usd"]
    price_native = price_data["price"]

    with get_conn() as conn:
        try:
            _execute_trade(conn, symbol, action, req.quantity, price_usd, price_native,
                           reason=req.reason, philosophy=req.philosophy, horizon=req.horizon or None)
            conn.commit()
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

    return {
        "success": True, "symbol": symbol, "action": action,
        "quantity": req.quantity, "price": price_native, "price_usd": price_usd,
        "currency": price_data["currency"],
    }


@app.post("/api/ai-trade")
def api_ai_trade():
    result = _execute_ai_trade()
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


@app.get("/api/investors/active")
def api_active_investors():
    return {
        "today": get_today_investors(),
        "all":   get_all_investors(),
    }


@app.post("/api/ai-trade/investor/{investor_name}")
def api_investor_trade(investor_name: str):
    """Run a single named investor's logic immediately."""
    with get_conn() as conn:
        portfolio  = get_portfolio(conn)
        holdings   = get_holdings(conn)
        cached     = get_cached_prices(conn)
        usdjpy     = get_fx_rate(conn, "USDJPY")

    prices = {
        sym: {"price": v["price"], "price_usd": v["price_usd"],
              "currency": v["currency"], "change_pct": v["change_pct"]}
        for sym, v in cached.items()
    }
    if not prices:
        prices, usdjpy = fetch_all_prices(TRACKED_SYMBOLS)

    # Enrich holdings with current values for weight calculations
    for h in holdings:
        sym = h["symbol"]
        p   = prices.get(sym, {})
        h["current_value"] = h["quantity"] * p.get("price_usd", h["avg_cost"])

    value_before = compute_portfolio_value(portfolio, holdings, prices)
    decision = run_single_investor(investor_name, portfolio, holdings, prices, usdjpy)

    if "error" in decision:
        raise HTTPException(status_code=400, detail=decision["error"])

    executed, errors = [], []
    with get_conn() as conn:
        for trade in decision.get("trades", []):
            sym      = trade["symbol"] if trade["symbol"].endswith(".T") else trade["symbol"].upper()
            action   = trade["action"].upper()
            quantity = float(trade["quantity"])
            p        = prices.get(sym, {})
            price_usd    = p.get("price_usd")
            price_native = p.get("price")
            if not price_usd or quantity <= 0:
                errors.append(f"Invalid: {trade}")
                continue
            try:
                _execute_trade(conn, sym, action, quantity, price_usd, price_native,
                               reason=trade.get("reason", ""),
                               philosophy=trade.get("philosophy", ""),
                               ai_decision=True)
                executed.append(trade)
            except ValueError as e:
                errors.append(str(e))

        updated_portfolio = get_portfolio(conn)
        updated_holdings  = get_holdings(conn)
        value_after = compute_portfolio_value(updated_portfolio, updated_holdings, prices)

        now = datetime.utcnow().isoformat()
        conn.execute(
            """INSERT INTO ai_decisions
               (timestamp, analysis, news_impact, trades_executed, portfolio_value_before, portfolio_value_after)
               VALUES (?,?,?,?,?,?)""",
            (now, decision["analysis"], decision.get("news_impact", ""),
             json.dumps(executed), value_before, value_after),
        )
        conn.commit()

    return {
        "investor":             investor_name,
        "analysis":             decision["analysis"],
        "trades_executed":      executed,
        "errors":               errors,
        "portfolio_value_before": value_before,
        "portfolio_value_after":  value_after,
    }


@app.get("/api/auto-trade")
def api_get_auto_trade():
    from apscheduler.triggers.cron import CronTrigger
    jobs = []
    for jid in ["auto_trade_morning", "auto_trade_nyse"]:
        j = scheduler.get_job(jid)
        if j and j.next_run_time:
            jobs.append({"id": jid, "next_run": j.next_run_time.isoformat()})
    return {
        "enabled": auto_trade_enabled["enabled"],
        "schedule": "daily at 09:00 JST and 22:00 JST",
        "next_runs": jobs,
    }


@app.post("/api/auto-trade/{enabled}")
def api_set_auto_trade(enabled: str):
    val = enabled.lower() == "true"
    auto_trade_enabled["enabled"] = val
    with get_conn() as conn:
        set_setting(conn, "auto_trade_enabled", str(val).lower())
        conn.commit()
    return {"enabled": val, "schedule": "daily at 09:00 JST and 22:00 JST"}


@app.get("/api/predict")
def api_predict():
    with get_conn() as conn:
        portfolio = get_portfolio(conn)
        holdings = get_holdings(conn)
        cached = get_cached_prices(conn)
        watchlist_rows = get_watchlist(conn)

    prices = {
        sym: {"price": v["price"], "price_usd": v["price_usd"],
              "currency": v["currency"], "change_pct": v["change_pct"]}
        for sym, v in cached.items()
    }
    enriched = []
    for h in holdings:
        sym = h["symbol"]
        p = prices.get(sym, {})
        h["current_price"] = p.get("price", h["avg_cost"])
        h["current_price_usd"] = p.get("price_usd", h["avg_cost"])
        h["currency"] = p.get("currency", "USD")
        h["current_value"] = h["quantity"] * p.get("price_usd", h["avg_cost"])
        cost = h["quantity"] * h["avg_cost"]
        h["pnl"] = h["current_value"] - cost
        h["pnl_pct"] = (h["pnl"] / cost * 100) if cost > 0 else 0
        h["name"] = JP_NAMES.get(sym, sym)
        enriched.append(h)

    predictions = predict_portfolio(enriched)

    # Watchlist predictions — skip symbols already held
    held_syms = {h["symbol"] for h in holdings}
    wl_syms = [w["symbol"] for w in watchlist_rows if w["symbol"] not in held_syms]
    watchlist_predictions = predict_watchlist(wl_syms) if wl_syms else []

    total_value = portfolio["cash_balance"] + sum(h["current_value"] for h in enriched)
    total_invested = sum(h["quantity"] * h["avg_cost"] for h in enriched)

    predicted_low  = portfolio["cash_balance"] + sum(p["target_value_low"]  for p in predictions)
    predicted_high = portfolio["cash_balance"] + sum(p["target_value_high"] for p in predictions)

    return {
        "portfolio": {
            "total_value": round(total_value, 2),
            "cash_balance": round(portfolio["cash_balance"], 2),
            "total_invested": round(total_invested, 2),
            "total_pnl": round(total_value - STARTING_BALANCE, 2),
            "total_pnl_pct": round((total_value - STARTING_BALANCE) / STARTING_BALANCE * 100, 4),
            "predicted_low": round(predicted_low, 2),
            "predicted_high": round(predicted_high, 2),
        },
        "predictions": predictions,
        "watchlist_predictions": watchlist_predictions,
    }


class WatchlistAddRequest(BaseModel):
    symbol: str
    name: str = ""


@app.get("/api/watchlist")
def api_get_watchlist():
    with get_conn() as conn:
        items = get_watchlist(conn)
    return {"watchlist": items}


@app.post("/api/watchlist")
def api_add_watchlist(req: WatchlistAddRequest):
    symbol = req.symbol.strip()
    if not symbol.endswith(".T"):
        symbol = symbol.upper()
    if not symbol:
        raise HTTPException(status_code=400, detail="symbol is required")
    name = req.name or JP_NAMES.get(symbol, symbol)
    with get_conn() as conn:
        ok = add_to_watchlist(conn, symbol, name)
        conn.commit()
    if not ok:
        return {"success": False, "message": f"{symbol} already in watchlist"}
    return {"success": True, "symbol": symbol, "name": name}


@app.delete("/api/watchlist/{symbol:path}")
def api_remove_watchlist(symbol: str):
    with get_conn() as conn:
        remove_from_watchlist(conn, symbol)
        conn.commit()
    return {"success": True, "symbol": symbol}


@app.get("/api/news")
def api_news(limit: int = 50):
    with get_conn() as conn:
        articles = get_cached_news(conn, limit=limit)
    return {"articles": articles}


@app.post("/api/news/refresh")
def api_refresh_news():
    refresh_news_job()
    with get_conn() as conn:
        articles = get_cached_news(conn, limit=50)
    return {"articles": articles, "count": len(articles)}


@app.get("/api/data-sources")
def api_data_sources():
    """Return all data sources, feed registry, and AI investing app links."""
    with get_conn() as conn:
        news_count = conn.execute("SELECT COUNT(*) as c FROM news_cache").fetchone()["c"]
        price_count = conn.execute("SELECT COUNT(*) as c FROM price_cache").fetchone()["c"]
        latest_news = conn.execute(
            "SELECT fetched_at FROM news_cache ORDER BY fetched_at DESC LIMIT 1"
        ).fetchone()
        latest_price = conn.execute(
            "SELECT updated_at FROM price_cache ORDER BY updated_at DESC LIMIT 1"
        ).fetchone()

    return {
        "price_sources": [
            {
                "name": "Yahoo Finance",
                "description": "Real-time & historical prices for US stocks, JP stocks (TSE), crypto, FX",
                "site_url": "https://finance.yahoo.com/",
                "api_url": "https://query2.finance.yahoo.com/v8/finance/chart",
                "coverage": ["US Stocks", "JP Stocks", "Crypto", "FX (USDJPY)"],
                "update_freq": "Every 5 minutes",
                "requires_key": False,
                "cached_symbols": price_count,
                "last_updated": latest_price["updated_at"] if latest_price else None,
            },
            {
                "name": "Yahoo Finance History",
                "description": "10-year weekly historical price bars for long-term indicators",
                "site_url": "https://finance.yahoo.com/",
                "api_url": "https://query2.finance.yahoo.com/v8/finance/chart",
                "coverage": ["US Stocks", "JP Stocks", "Crypto"],
                "update_freq": "On forecast refresh",
                "requires_key": False,
            },
        ],
        "news_feeds": get_feed_registry(),
        "news_stats": {
            "articles_cached": news_count,
            "last_refreshed": latest_news["fetched_at"] if latest_news else None,
            "refresh_interval": "Every 30 minutes (auto) + manual refresh button",
            "total_feeds": len(get_feed_registry()),
        },
        "ai_investing_apps": [
            {
                "name": "OpenBB Terminal",
                "description": "Open-source Bloomberg Terminal alternative. Full investment research platform.",
                "url": "https://openbb.co/",
                "category": "Research Platform",
                "free": True,
                "source_code": "https://github.com/OpenBB-finance/OpenBBTerminal",
            },
            {
                "name": "Composer",
                "description": "Build & automate algorithmic trading strategies. No-code, AI-powered.",
                "url": "https://www.composer.trade/",
                "category": "Algorithmic Trading",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Alpaca Markets",
                "description": "API-first commission-free stock & crypto trading. Supports AI bot trading.",
                "url": "https://alpaca.markets/",
                "category": "Trading API",
                "free": True,
                "source_code": "https://github.com/alpacahq",
            },
            {
                "name": "QuantConnect",
                "description": "Cloud-based algorithmic trading & backtesting. Python/C# support.",
                "url": "https://www.quantconnect.com/",
                "category": "Backtesting / Algo",
                "free": True,
                "source_code": "https://github.com/QuantConnect/Lean",
            },
            {
                "name": "Kavout",
                "description": "AI stock scoring with K Score — ML-based buy/sell signals.",
                "url": "https://www.kavout.com/",
                "category": "AI Signals",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Tickeron",
                "description": "AI pattern recognition, trend predictions, and AI trading robots.",
                "url": "https://www.tickeron.com/",
                "category": "AI Signals",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Danelfin",
                "description": "AI scores stocks 1–10 based on 900+ technical & fundamental indicators.",
                "url": "https://danelfin.com/",
                "category": "AI Scoring",
                "free": True,
                "source_code": None,
            },
            {
                "name": "Trade Ideas (Holly AI)",
                "description": "AI stock scanner. Holly AI generates real-time trade ideas each morning.",
                "url": "https://www.trade-ideas.com/",
                "category": "AI Scanner",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Portfolio Visualizer",
                "description": "Free portfolio analysis, backtesting, and Monte Carlo simulations.",
                "url": "https://www.portfoliovisualizer.com/",
                "category": "Portfolio Analysis",
                "free": True,
                "source_code": None,
            },
            {
                "name": "Seeking Alpha",
                "description": "AI-assisted stock research, earnings analysis, quant ratings.",
                "url": "https://seekingalpha.com/",
                "category": "Research",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Bloomberg Terminal",
                "description": "Professional financial data, analytics, and trading platform.",
                "url": "https://www.bloomberg.com/professional/",
                "category": "Professional",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Refinitiv (LSEG)",
                "description": "Eikon / Workspace financial data platform with AI analytics.",
                "url": "https://www.lseg.com/en/data-analytics",
                "category": "Professional",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Wealthfront",
                "description": "AI robo-advisor. Automated tax-loss harvesting & portfolio management.",
                "url": "https://www.wealthfront.com/",
                "category": "Robo-Advisor",
                "free": False,
                "source_code": None,
            },
            {
                "name": "Betterment",
                "description": "AI-driven portfolio management with goal-based investing.",
                "url": "https://www.betterment.com/",
                "category": "Robo-Advisor",
                "free": False,
                "source_code": None,
            },
            {
                "name": "M1 Finance",
                "description": "Automated investing with 'Pies'. Combines robo-advisor + self-directed.",
                "url": "https://m1.com/",
                "category": "Robo-Advisor",
                "free": True,
                "source_code": None,
            },
            {
                "name": "Minkabu (みんかぶ)",
                "description": "Japan's leading AI stock prediction & investor community platform.",
                "url": "https://minkabu.jp/",
                "category": "Japan / AI Signals",
                "free": True,
                "source_code": None,
            },
            {
                "name": "Kabutan (株探)",
                "description": "Japan stock analysis, earnings alerts, and screening tool.",
                "url": "https://kabutan.jp/",
                "category": "Japan / Research",
                "free": True,
                "source_code": None,
            },
            {
                "name": "Buffett Code",
                "description": "Japan fundamental analysis platform with Buffett-style screening.",
                "url": "https://www.buffett-code.com/",
                "category": "Japan / Research",
                "free": True,
                "source_code": None,
            },
        ],
        "open_source_projects": [
            {
                "name": "FinRL",
                "description": "Deep reinforcement learning for stock trading. Research-grade framework.",
                "url": "https://github.com/AI4Finance-Foundation/FinRL",
                "stars_approx": "9k+",
                "language": "Python",
            },
            {
                "name": "OpenBB Terminal",
                "description": "Open-source investment research OS. Full Bloomberg alternative.",
                "url": "https://github.com/OpenBB-finance/OpenBBTerminal",
                "stars_approx": "27k+",
                "language": "Python",
            },
            {
                "name": "Zipline-Reloaded",
                "description": "Pythonic algorithmic trading library and backtester (Quantopian successor).",
                "url": "https://github.com/stefan-jansen/zipline-reloaded",
                "stars_approx": "800+",
                "language": "Python",
            },
            {
                "name": "Backtrader",
                "description": "Python backtesting framework. Strategy visualization, optimization.",
                "url": "https://github.com/mementum/backtrader",
                "stars_approx": "13k+",
                "language": "Python",
            },
            {
                "name": "freqtrade",
                "description": "Free open-source crypto trading bot. Backtesting, ML, Telegram notifications.",
                "url": "https://github.com/freqtrade/freqtrade",
                "stars_approx": "30k+",
                "language": "Python",
            },
            {
                "name": "Jesse",
                "description": "Advanced crypto trading framework with backtesting and live trading.",
                "url": "https://github.com/jesse-ai/jesse",
                "stars_approx": "5k+",
                "language": "Python",
            },
            {
                "name": "LangChain Finance Agents",
                "description": "LLM-powered financial analysis agents. Build your own AI analyst.",
                "url": "https://github.com/langchain-ai/langchain",
                "stars_approx": "90k+",
                "language": "Python",
            },
        ],
    }


@app.get("/api/investors")
def api_investors(market: str = None):
    with get_conn() as conn:
        profiles = get_investor_profiles(conn, market=market)
    return {"investors": profiles}


@app.post("/api/reset")
def api_reset():
    with get_conn() as conn:
        now = datetime.utcnow().isoformat()
        conn.execute("UPDATE portfolio SET cash_balance=?, updated_at=? WHERE id=1", (STARTING_BALANCE, now))
        conn.execute("DELETE FROM holdings")
        conn.execute("DELETE FROM trades")
        conn.execute("DELETE FROM ai_decisions")
        conn.commit()
    return {"success": True, "message": "Portfolio reset to $100,000"}


# ── Research endpoints ────────────────────────────────────────────────────────

class ResearchRequest(BaseModel):
    query: str
    query_type: str = "investor"


@app.get("/api/research")
def api_list_research():
    with get_conn() as conn:
        profiles = get_research_profiles(conn)
    return {"profiles": profiles}


@app.post("/api/research")
def api_create_research(req: ResearchRequest):
    query = req.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="query is required")
    with get_conn() as conn:
        data = research_query(query, req.query_type, conn)
        score = data.get("fact_check", {}).get("agreement_score", 0)
        profile_id = upsert_research_profile(conn, query, req.query_type, data, score)
        conn.commit()
    return {"id": profile_id, **data}


@app.get("/api/research/{profile_id}")
def api_get_research(profile_id: int):
    with get_conn() as conn:
        profile = get_research_profile(conn, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Research profile not found")
    return profile


@app.delete("/api/research/{profile_id}")
def api_delete_research(profile_id: int):
    with get_conn() as conn:
        delete_research_profile(conn, profile_id)
        conn.commit()
    return {"success": True}


# ── Download app as zip ───────────────────────────────────────────────────────

@app.get("/api/download")
def api_download_app():
    ROOT = os.path.join(os.path.dirname(__file__), "..")
    buf = io.BytesIO()

    SKIP_DIRS  = {"node_modules", "__pycache__", ".git", "dist", ".venv", "venv", ".mypy_cache"}
    SKIP_FILES = {".env", "ai_invest.db", "server.log", "backend.log", "frontend.log",
                  "vite.log", "start.bat", "start.sh", "README.md"}
    SKIP_EXTS  = {".pyc", ".pyo", ".db", ".log"}

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            rel_dir = os.path.relpath(dirpath, ROOT)
            for fname in filenames:
                if fname in SKIP_FILES:
                    continue
                if any(fname.endswith(ext) for ext in SKIP_EXTS):
                    continue
                fpath = os.path.join(dirpath, fname)
                arcname = os.path.join("AI-Invest", rel_dir, fname)
                zf.write(fpath, arcname)

        # Add startup scripts
        bat = r"""@echo off
echo ============================================
echo   AI Invest Simulator — Starting up
echo ============================================
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Please install Python 3.10+ from https://python.org
    pause & exit /b 1
)

REM Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found. Please install Node.js 18+ from https://nodejs.org
    pause & exit /b 1
)

echo [1/3] Installing Python packages...
cd /d "%~dp0backend"
pip install -r requirements.txt --quiet

echo [2/3] Building frontend...
cd /d "%~dp0frontend"
call npm install --silent
call npm run build

echo [3/3] Starting server on http://localhost:8000
cd /d "%~dp0backend"
start "" "http://localhost:8000"
python main.py

pause
"""
        zf.writestr("AI-Invest/start.bat", bat)

        sh = """#!/bin/bash
echo "============================================"
echo "  AI Invest Simulator — Starting up"
echo "============================================"
echo

# Check Python
if ! command -v python3 &>/dev/null; then
    echo "ERROR: Python 3 not found. Install from https://python.org"
    exit 1
fi

# Check Node
if ! command -v node &>/dev/null; then
    echo "ERROR: Node.js not found. Install from https://nodejs.org"
    exit 1
fi

cd "$(dirname "$0")"

echo "[1/3] Installing Python packages..."
cd backend && pip3 install -r requirements.txt -q && cd ..

echo "[2/3] Building frontend..."
cd frontend && npm install --silent && npm run build && cd ..

echo "[3/3] Starting server on http://localhost:8000"
open "http://localhost:8000" 2>/dev/null || xdg-open "http://localhost:8000" 2>/dev/null &
cd backend && python3 main.py
"""
        zf.writestr("AI-Invest/start.sh", sh)

        readme = """# AI Invest Simulator

Virtual portfolio simulator with AI trading (Claude), real-time prices, news, forecasts and research.

## Requirements
- Python 3.10+ — https://www.python.org/downloads/
- Node.js 18+ — https://nodejs.org/

## Setup & Run

**Windows:**
Double-click `start.bat`

**Mac / Linux:**
```bash
chmod +x start.sh
./start.sh
```

Then open http://localhost:8000 in your browser.

## API Key (for AI trading)
Create a file `backend/.env` with:
```
ANTHROPIC_API_KEY=your_key_here
```
Get a free key at https://console.anthropic.com

## Features
- Dashboard with real-time prices and charts
- Portfolio tracking with P&L
- AI trader (10 investor strategies)
- News from 17 global RSS feeds
- 1–4 week price forecasts
- Investor & article research with fact-checking
- English / Japanese language toggle
"""
        zf.writestr("AI-Invest/README.md", readme)

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=AI-Invest.zip"},
    )


# ── Serve React frontend ──────────────────────────────────────────────────────
FRONTEND_BUILD = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")

if os.path.exists(FRONTEND_BUILD):
    app.mount("/assets", StaticFiles(directory=os.path.join(FRONTEND_BUILD, "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_frontend(full_path: str):
        return FileResponse(os.path.join(FRONTEND_BUILD, "index.html"))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
