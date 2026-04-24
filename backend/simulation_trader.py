"""
Rule-based daily trading simulation engine.
Implements all 10 investor philosophies using 10-year technical indicators.
No external API required — runs 100% locally.
"""

from price_service import fetch_history
from prediction_service import _calc_indicators, JP_NAMES
from datetime import datetime, timezone
import hashlib

JP_SYMS   = {"7203.T", "6758.T", "9984.T", "7974.T", "9983.T"}
CRYPTO    = {"BTC-USD", "ETH-USD"}

# Each investor's preferred symbols and max portfolio weight
INVESTOR_CONFIG = {
    "Cathie Wood":       {"syms": ["NVDA", "ETH-USD", "BTC-USD", "AMZN"],     "max_w": 0.22},
    "Warren Buffett":    {"syms": ["AAPL", "AMZN"],                            "max_w": 0.25},
    "Ray Dalio":         {"syms": ["BTC-USD", "ETH-USD", "AAPL"],              "max_w": 0.06},
    "Ken Griffin":       {"syms": ["NVDA", "ETH-USD", "AAPL", "AMZN"],        "max_w": 0.18},
    "Bill Ackman":       {"syms": ["AMZN", "AAPL"],                            "max_w": 0.22},
    "Masayoshi Son":     {"syms": ["9984.T", "NVDA"],                          "max_w": 0.20},
    "Yoshiaki Murakami": {"syms": ["6758.T", "9984.T"],                        "max_w": 0.15},
    "Hideto Fujino":     {"syms": ["6758.T", "7203.T"],                        "max_w": 0.12},
    "CIS":               {"syms": ["NVDA", "9984.T", "BTC-USD", "AAPL"],      "max_w": 0.12},
    "Daisuke Gomi":      {"syms": ["NVDA", "9984.T", "BTC-USD"],               "max_w": 0.20},
}

# Rotate through 3 investors per day (deterministic based on calendar date)
_ALL_INVESTORS = list(INVESTOR_CONFIG.keys())


def _today_investors() -> list[str]:
    """Pick 3 investors to act today, rotating daily."""
    day_index = (datetime.now(timezone.utc).toordinal()) % len(_ALL_INVESTORS)
    investors = []
    for i in range(3):
        investors.append(_ALL_INVESTORS[(day_index + i) % len(_ALL_INVESTORS)])
    return investors


def _fetch_ind(symbol: str) -> dict:
    hist = fetch_history(symbol, period="10y", interval="1wk")
    closes = [h["close"] for h in hist if h.get("close")]
    if len(closes) < 10:
        hist = fetch_history(symbol, period="1mo", interval="1d")
        closes = [h["close"] for h in hist if h.get("close")]
    return _calc_indicators(closes)


def _decide(symbol: str, ind: dict, philosophy: str,
            current_qty: float, price_usd: float,
            cash: float, total_value: float) -> tuple | None:
    """
    Returns (action, quantity, reason) or None if no trade warranted.
    """
    if price_usd <= 0:
        return None

    is_crypto = symbol in CRYPTO
    current_value  = current_qty * price_usd
    port_weight    = current_value / total_value if total_value > 0 else 0
    max_w          = INVESTOR_CONFIG[philosophy]["max_w"]

    gc      = ind.get("golden_cross", False)
    trend   = ind.get("trend", "sideways")
    rsi     = ind.get("rsi", 50)
    mom4w   = ind.get("momentum_4w", 0)
    mom52w  = ind.get("momentum_52w", 0)
    hi_pct  = ind.get("pct_from_52w_high", 0)   # negative = below high
    lo_pct  = ind.get("pct_from_52w_low", 0)    # positive = above low
    cagr    = ind.get("cagr_10y", 0)
    max_dd  = ind.get("max_drawdown", -50)

    def _buy_qty(pct_of_cash=0.12):
        budget = min(cash * pct_of_cash, total_value * max(0, max_w - port_weight))
        raw = budget / price_usd
        return round(raw, 4) if is_crypto else int(raw)

    def _sell_qty(pct_of_held=0.25):
        raw = current_qty * pct_of_held
        return round(raw, 4) if is_crypto else max(1, int(raw))

    action = reason = None
    qty = 0

    # ── Cathie Wood ──────────────────────────────────────────────────────────
    if philosophy == "Cathie Wood":
        if gc and mom52w > 15 and port_weight < max_w:
            qty = _buy_qty(0.14)
            action = "BUY"
            reason = (f"ARK: AI/disruptive S-curve confirmed. Golden cross + 52w +{mom52w:.1f}% "
                      f"+ CAGR {cagr:.1f}%/yr. 5–7yr adoption thesis intact.")
        elif hi_pct < -25 and gc and port_weight < max_w:
            qty = _buy_qty(0.10)
            action = "BUY"
            reason = (f"ARK: buying innovation dip. {hi_pct:.1f}% below 52w high with golden cross — "
                      f"Wright's Law cost curve entry point.")
        elif not gc and mom52w < -30 and current_qty > 0:
            qty = _sell_qty(0.20)
            action = "SELL"
            reason = (f"ARK: trimming fallen knife. 52w {mom52w:.1f}%, death cross. "
                      f"Rotating to higher-conviction S-curve entry.")

    # ── Warren Buffett ───────────────────────────────────────────────────────
    elif philosophy == "Warren Buffett":
        if gc and hi_pct < -10 and rsi < 60 and cagr > 15 and port_weight < max_w:
            qty = _buy_qty(0.12)
            action = "BUY"
            reason = (f"Buffett: wonderful business at fair price. {hi_pct:.1f}% below 52w high, "
                      f"CAGR {cagr:.1f}%/yr, durable moat intact. Would hold 20 years.")
        elif rsi < 38 and gc and port_weight < max_w:
            qty = _buy_qty(0.08)
            action = "BUY"
            reason = (f"Buffett: temporary fear ≠ permanent impairment. RSI {rsi} oversold "
                      f"on quality compounder with {cagr:.1f}%/yr 10yr CAGR.")

    # ── Ray Dalio ────────────────────────────────────────────────────────────
    elif philosophy == "Ray Dalio":
        if hi_pct < -30 and gc and port_weight < max_w:
            qty = _buy_qty(0.05)
            action = "BUY"
            reason = (f"Dalio: risk-parity macro hedge rebalance. {symbol} at {hi_pct:.1f}% "
                      f"below 52w high — adding uncorrelated asset per All-Weather allocation.")
        elif rsi > 78 and current_qty > 0 and port_weight > max_w * 0.8:
            qty = _sell_qty(0.20)
            action = "SELL"
            reason = (f"Dalio: risk-parity rebalance. RSI {rsi} overbought, "
                      f"trimming overweight position back to target allocation.")

    # ── Ken Griffin ──────────────────────────────────────────────────────────
    elif philosophy == "Ken Griffin":
        if rsi < 36 and gc and port_weight < max_w:
            qty = _buy_qty(0.08)
            action = "BUY"
            reason = (f"Griffin: statistical mean-reversion signal. RSI {rsi} oversold, "
                      f"golden cross intact — quantitative edge identified.")
        elif rsi > 76 and mom4w > 6 and current_qty > 0:
            qty = _sell_qty(0.25)
            action = "SELL"
            reason = (f"Griffin: statistical edge exhausted. RSI {rsi}, +{mom4w:.1f}% 4w — "
                      f"trim into overbought extension, trailing stop triggered.")

    # ── Bill Ackman ──────────────────────────────────────────────────────────
    elif philosophy == "Bill Ackman":
        if gc and cagr > 18 and hi_pct < -8 and port_weight < max_w:
            qty = _buy_qty(0.12)
            action = "BUY"
            reason = (f"Ackman: quality compounder with clear catalyst. CAGR {cagr:.1f}%/yr, "
                      f"{hi_pct:.1f}% below 52w high = Pershing Square conviction entry.")

    # ── Masayoshi Son ────────────────────────────────────────────────────────
    elif philosophy == "Masayoshi Son":
        if gc and mom52w > 0 and port_weight < max_w:
            qty = _buy_qty(0.10)
            action = "BUY"
            reason = (f"Son: dominant AI platform position. Golden cross + 52w {mom52w:+.1f}% "
                      f"confirms 300-year Vision Fund AI thesis.")
        elif hi_pct < -20 and trend != "downtrend" and port_weight < max_w:
            qty = _buy_qty(0.08)
            action = "BUY"
            reason = (f"Son: platform inflection buy. {hi_pct:.1f}% below 52w high — "
                      f"moonshot entry at discount. 30-year compounding thesis unchanged.")

    # ── Yoshiaki Murakami ────────────────────────────────────────────────────
    elif philosophy == "Yoshiaki Murakami":
        if hi_pct < -20 and gc and port_weight < max_w:
            qty = _buy_qty(0.08)
            action = "BUY"
            reason = (f"Murakami: activist deep-value signal. {hi_pct:.1f}% below 52w high, "
                      f"golden cross recovery — balance-sheet arbitrage opportunity.")
        elif hi_pct > -5 and mom52w > 30 and current_qty > 0 and port_weight > max_w * 0.6:
            qty = _sell_qty(0.30)
            action = "SELL"
            reason = (f"Murakami: thesis achieved near 52w high. +{mom52w:.1f}% 52w gain. "
                      f"Partial exit — governance catalyst fully priced in.")

    # ── Hideto Fujino ────────────────────────────────────────────────────────
    elif philosophy == "Hideto Fujino":
        if gc and hi_pct < -15 and cagr > 5 and port_weight < max_w:
            qty = _buy_qty(0.08)
            action = "BUY"
            reason = (f"Fujino: niche market leader bought on dip. {hi_pct:.1f}% below 52w high, "
                      f"CAGR {cagr:.1f}%/yr, 3–7yr compounding horizon.")

    # ── CIS ──────────────────────────────────────────────────────────────────
    elif philosophy == "CIS":
        if trend == "uptrend" and mom4w > 2 and gc and port_weight < max_w:
            qty = _buy_qty(0.07)
            action = "BUY"
            reason = (f"CIS: momentum entry. Uptrend confirmed, {mom4w:+.1f}% 4w + golden cross. "
                      f"Buy what is being bought. USD/JPY trend supports.")
        elif (trend == "downtrend" or mom4w < -5) and current_qty > 0:
            qty = _sell_qty(0.35)
            action = "SELL"
            reason = (f"CIS: trend break — exit immediately. {trend}, {mom4w:.1f}% 4w. "
                      f"No emotions, strict momentum discipline.")

    # ── Daisuke Gomi ─────────────────────────────────────────────────────────
    elif philosophy == "Daisuke Gomi":
        if hi_pct < -15 and cagr > 20 and port_weight < max_w:
            qty = _buy_qty(0.08)
            action = "BUY"
            reason = (f"Gomi: 20-year conviction buy on {hi_pct:.1f}% dip. CAGR {cagr:.1f}%/yr "
                      f"over 10 years. Ignore volatility — max drawdown was {max_dd:.1f}%.")

    if not action or qty <= 0:
        return None

    # Safety caps
    if action == "BUY":
        cost = qty * price_usd
        if cost > cash * 0.95:
            qty = round((cash * 0.90) / price_usd, 4) if is_crypto else int(cash * 0.90 / price_usd)
        if qty <= 0:
            return None

    if action == "SELL":
        if qty > current_qty:
            qty = round(current_qty, 4) if is_crypto else int(current_qty)
        if qty <= 0:
            return None

    return action, qty, reason


def run_simulation_trade(portfolio: dict, holdings: list, prices: dict,
                         recent_trades: list, usdjpy: float = 150.0,
                         news_context: str = "") -> dict:
    """
    Main entry point — same signature as run_ai_trade().
    Returns {analysis, news_impact, trades}.
    """
    cash = portfolio.get("cash_balance", 0)
    holdings_map = {h["symbol"]: h for h in holdings}
    total_value = cash + sum(
        h.get("quantity", 0) * prices.get(h["symbol"], {}).get("price_usd", h.get("avg_cost", 0))
        for h in holdings
    )

    today_investors = _today_investors()
    all_trades = []
    ind_cache: dict[str, dict] = {}

    for philosophy in today_investors:
        cfg = INVESTOR_CONFIG[philosophy]
        for symbol in cfg["syms"]:
            p = prices.get(symbol, {})
            price_usd = p.get("price_usd", 0)
            if not price_usd:
                continue

            # Fetch 10yr indicators (cache per symbol)
            if symbol not in ind_cache:
                try:
                    ind_cache[symbol] = _fetch_ind(symbol)
                except Exception as e:
                    print(f"Indicator fetch error {symbol}: {e}")
                    continue

            ind = ind_cache[symbol]
            holding = holdings_map.get(symbol, {})
            current_qty = holding.get("quantity", 0) if holding else 0

            result = _decide(symbol, ind, philosophy, current_qty, price_usd, cash, total_value)
            if result:
                action, qty, reason = result
                all_trades.append({
                    "symbol":     symbol,
                    "action":     action,
                    "quantity":   qty,
                    "reason":     reason,
                    "philosophy": philosophy,
                })
                # Update simulated cash so later decisions see updated balance
                if action == "BUY":
                    cash -= qty * price_usd
                elif action == "SELL":
                    cash += qty * price_usd

    # Build readable analysis
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    investor_str = ", ".join(today_investors)

    if all_trades:
        buys  = [t for t in all_trades if t["action"] == "BUY"]
        sells = [t for t in all_trades if t["action"] == "SELL"]
        summary_parts = []
        if buys:
            summary_parts.append(f"buying {', '.join(t['symbol'] for t in buys)}")
        if sells:
            summary_parts.append(f"selling {', '.join(t['symbol'] for t in sells)}")
        action_summary = " and ".join(summary_parts)
        analysis = (
            f"[{date_str}] Daily simulation — active investors: {investor_str}. "
            f"10-year indicator analysis triggered {len(all_trades)} trade(s): {action_summary}. "
            f"Decisions based on MA50/MA200 golden cross, RSI, 52-week range, and CAGR."
        )
    else:
        analysis = (
            f"[{date_str}] Daily simulation — active investors: {investor_str}. "
            f"10-year indicators show no actionable signal today. "
            f"Holding current positions. Conditions do not meet entry/exit criteria."
        )

    news_impact = (
        f"Simulation engine uses 10-year weekly price data ({list(ind_cache.keys())[:3]}...). "
        f"No live news API — technical signals drive all decisions."
    )

    return {
        "analysis":    analysis,
        "news_impact": news_impact,
        "trades":      all_trades,
    }


def run_single_investor(philosophy: str, portfolio: dict, holdings: list,
                        prices: dict, usdjpy: float = 150.0) -> dict:
    """Run one specific investor's logic right now. Used by the manual investor buttons."""
    if philosophy not in INVESTOR_CONFIG:
        return {"error": f"Unknown investor: {philosophy}"}

    cash = portfolio.get("cash_balance", 0)
    holdings_map = {h["symbol"]: h for h in holdings}
    total_value = cash + sum(
        h.get("quantity", 0) * prices.get(h["symbol"], {}).get("price_usd", h.get("avg_cost", 0))
        for h in holdings
    )

    cfg = INVESTOR_CONFIG[philosophy]
    all_trades = []
    ind_cache: dict[str, dict] = {}

    for symbol in cfg["syms"]:
        p = prices.get(symbol, {})
        price_usd = p.get("price_usd", 0)
        if not price_usd:
            continue
        if symbol not in ind_cache:
            try:
                ind_cache[symbol] = _fetch_ind(symbol)
            except Exception as e:
                print(f"Indicator fetch error {symbol}: {e}")
                continue

        ind = ind_cache[symbol]
        holding = holdings_map.get(symbol, {})
        current_qty = holding.get("quantity", 0) if holding else 0

        result = _decide(symbol, ind, philosophy, current_qty, price_usd, cash, total_value)
        if result:
            action, qty, reason = result
            all_trades.append({
                "symbol": symbol, "action": action,
                "quantity": qty, "reason": reason, "philosophy": philosophy,
            })
            cash = cash - qty * price_usd if action == "BUY" else cash + qty * price_usd

    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    if all_trades:
        syms = ", ".join(t["symbol"] for t in all_trades)
        analysis = (f"[{date_str}] {philosophy} manual run: "
                    f"{len(all_trades)} trade(s) on {syms}.")
    else:
        syms_checked = ", ".join(cfg["syms"])
        analysis = (f"[{date_str}] {philosophy}: no actionable signal on {syms_checked}. "
                    f"Conditions do not meet entry/exit criteria — holding.")

    return {
        "analysis":    analysis,
        "news_impact": f"{philosophy} uses 10yr technical indicators. No signal = no trade.",
        "trades":      all_trades,
    }


def get_today_investors() -> list[str]:
    return _today_investors()


def get_all_investors() -> list[str]:
    return _ALL_INVESTORS
