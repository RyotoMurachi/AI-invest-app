from price_service import fetch_history
import statistics

JP_NAMES = {
    "7203.T": "Toyota", "6758.T": "Sony", "9984.T": "SoftBank",
    "7974.T": "Nintendo", "9983.T": "Fast Retailing",
}

NEWS_SIGNALS = {
    "NVDA": {
        "score": 2,
        "headlines": [
            "Oklo + NVIDIA team up for nuclear-powered AI factories",
            "Palantir earnings could ignite AI stocks before Nvidia",
            "Intel Q1 beat raises AI sector sentiment",
        ],
    },
    "9984.T": {
        "score": 2,
        "headlines": [
            "SoftBank ramps up AI bet with another major funding plan",
            "DigitalBridge acquisition by SoftBank approved",
            "Intel +15% lifts SoftBank tech portfolio outlook",
        ],
    },
    "AMZN": {
        "score": 1,
        "headlines": [
            "Jim Cramer positive on AMZN shares",
            "Under-the-radar e-commerce stock with big upside",
            "AWS AI demand continues to accelerate",
        ],
    },
    "AAPL": {
        "score": 1,
        "headlines": [
            "Apple gets stunning boost as smartphone rivals stumble",
            "CEO departure news adds uncertainty (Cramer shocked)",
            "Nasdaq slide drags AAPL but moat intact",
        ],
    },
    "BTC-USD": {
        "score": 0,
        "headlines": [
            "BTC holds above $77k while equities fall — relative strength",
            "Institutional crypto adoption continuing",
            "Macro risk-off environment mixed for BTC",
        ],
    },
    "6758.T": {
        "score": 1,
        "headlines": [
            "Sony: top growth stock for long-term (Wall Street analysts)",
            "8 low-priced stocks with huge upside — Sony featured",
            "Insurance unit investigation is short-term overhang",
        ],
    },
}


def _safe_mean(lst):
    return statistics.mean(lst) if lst else 0.0


def _calc_indicators(closes: list[float]) -> dict:
    """
    Full 10-year weekly indicator suite.
    closes = weekly bars, oldest first (~520 bars for 10y).
    """
    n = len(closes)
    if n < 5:
        return {
            "trend": "insufficient data", "momentum_4w": 0, "momentum_52w": 0,
            "momentum_5y": 0, "momentum_10y": 0, "volatility_pct": 0,
            "rsi": 50, "ma5": 0, "ma20": 0, "ma50": 0, "ma200": 0,
            "high_52w": closes[-1] if closes else 0, "low_52w": closes[-1] if closes else 0,
            "pct_from_52w_high": 0, "pct_from_52w_low": 0,
            "max_drawdown": 0, "cagr_10y": 0, "golden_cross": False,
        }

    current = closes[-1]

    # Moving averages (weekly bars)
    ma5   = _safe_mean(closes[-5:])
    ma20  = _safe_mean(closes[-min(20, n):])
    ma50  = _safe_mean(closes[-min(50, n):])
    ma200 = _safe_mean(closes[-min(200, n):])

    # Momentum across timeframes
    def mom(bars_back):
        idx = -min(bars_back, n)
        base = closes[idx]
        return (current - base) / base * 100 if base else 0.0

    momentum_4w   = round(mom(4),   2)   # ~1 month
    momentum_52w  = round(mom(52),  2)   # ~1 year
    momentum_5y   = round(mom(260), 2)   # ~5 years
    momentum_10y  = round(mom(520), 2)   # ~10 years (or max available)

    # 52-week range (52 weekly bars)
    w52 = closes[-min(52, n):]
    high_52w = max(w52)
    low_52w  = min(w52)
    pct_from_52w_high = round((current - high_52w) / high_52w * 100, 2)
    pct_from_52w_low  = round((current - low_52w)  / low_52w  * 100, 2)

    # Volatility (annualised weekly std dev × sqrt(52))
    sample = closes[-min(52, n):]
    stdev = statistics.stdev(sample) if len(sample) > 2 else 0
    volatility_pct = round((stdev / current * 100) * (52 ** 0.5), 2) if current else 0

    # RSI over 14 weekly bars
    period_bars = closes[-min(15, n):]
    gains, losses = [], []
    for i in range(1, len(period_bars)):
        diff = period_bars[i] - period_bars[i - 1]
        (gains if diff > 0 else losses).append(abs(diff))
    avg_gain = _safe_mean(gains)
    avg_loss = _safe_mean(losses) or 0.001
    rsi = round(100 - 100 / (1 + avg_gain / avg_loss), 1)

    # Max drawdown over full history
    peak = closes[0]
    max_dd = 0.0
    for c in closes:
        if c > peak:
            peak = c
        dd = (c - peak) / peak * 100
        if dd < max_dd:
            max_dd = dd
    max_dd = round(max_dd, 2)

    # 10-year CAGR
    years = n / 52
    cagr_10y = round(((current / closes[0]) ** (1 / years) - 1) * 100, 2) if closes[0] > 0 and years > 0 else 0

    # Golden / death cross (weekly MA50 vs MA200)
    golden_cross = ma50 > ma200

    # Trend: blend short + long term
    short_up = ma5 > ma20
    long_up   = ma50 > ma200
    if short_up and long_up and momentum_4w > 0:
        trend = "uptrend"
    elif not short_up and not long_up and momentum_4w < 0:
        trend = "downtrend"
    else:
        trend = "sideways"

    return {
        "ma5":   round(ma5, 4),
        "ma20":  round(ma20, 4),
        "ma50":  round(ma50, 4),
        "ma200": round(ma200, 4),
        "momentum_4w":  momentum_4w,
        "momentum_52w": momentum_52w,
        "momentum_5y":  momentum_5y,
        "momentum_10y": momentum_10y,
        "high_52w":          round(high_52w, 4),
        "low_52w":           round(low_52w, 4),
        "pct_from_52w_high": pct_from_52w_high,
        "pct_from_52w_low":  pct_from_52w_low,
        "volatility_pct": volatility_pct,
        "rsi":            rsi,
        "max_drawdown":   max_dd,
        "cagr_10y":       cagr_10y,
        "golden_cross":   golden_cross,
        "trend":          trend,
    }


def _score_to_label(score: int) -> tuple[str, str]:
    if score >= 3:
        return "STRONGLY BULLISH", "#4ade80"
    elif score == 2:
        return "BULLISH", "#4ade80"
    elif score == 1:
        return "NEUTRAL+", "#facc15"
    elif score == 0:
        return "NEUTRAL", "#94a3b8"
    elif score == -1:
        return "NEUTRAL-", "#fb923c"
    else:
        return "BEARISH", "#f87171"


def predict_holding(symbol: str, current_price: float, currency: str, avg_cost: float) -> dict:
    # Fetch 10 years of weekly data
    hist = fetch_history(symbol, period="10y", interval="1wk")
    closes = [h["close"] for h in hist if h.get("close")]

    # Fall back to 1mo daily if 10y fetch failed
    if len(closes) < 10:
        hist = fetch_history(symbol, period="1mo", interval="1d")
        closes = [h["close"] for h in hist if h.get("close")]

    indicators = _calc_indicators(closes)
    news = NEWS_SIGNALS.get(symbol, {"score": 0, "headlines": []})

    # ── Technical scoring (10yr-aware) ──────────────────────────────────────
    tech_score = 0

    # Trend
    if indicators["trend"] == "uptrend":
        tech_score += 1
    elif indicators["trend"] == "downtrend":
        tech_score -= 1

    # Golden/death cross (strong long-term signal)
    if indicators["golden_cross"]:
        tech_score += 1
    else:
        tech_score -= 1

    # RSI
    rsi = indicators["rsi"]
    if rsi < 35:
        tech_score += 1   # oversold
    elif rsi > 75:
        tech_score -= 1   # overbought

    # 52-week position
    pct_from_high = indicators["pct_from_52w_high"]
    if pct_from_high < -30:
        tech_score += 1   # deeply below 52w high — value opportunity
    elif pct_from_high > -5:
        tech_score -= 1   # near 52w high — stretched

    # 1-year momentum
    mom_52w = indicators["momentum_52w"]
    if mom_52w > 20:
        tech_score += 1
    elif mom_52w < -20:
        tech_score -= 1

    total_score = news["score"] + tech_score
    direction, color = _score_to_label(total_score)

    # ── Price targets (anchored on annualised volatility) ────────────────────
    vol = indicators["volatility_pct"]          # annualised
    weekly_vol = vol / (52 ** 0.5)              # per-week equivalent
    mom = indicators["momentum_4w"]

    # 1–4 week horizon targets using 1–4 week vol bands
    if total_score >= 3:
        low_pct  = max(3.0,  weekly_vol * 1.0)
        high_pct = max(10.0, weekly_vol * 3.0 + abs(mom) * 0.5)
    elif total_score == 2:
        low_pct  = max(2.0, weekly_vol * 0.8)
        high_pct = max(6.0, weekly_vol * 2.0 + abs(mom) * 0.4)
    elif total_score == 1:
        low_pct  = 1.0
        high_pct = max(4.0, weekly_vol * 1.2)
    elif total_score == 0:
        low_pct  = -(weekly_vol * 0.8)
        high_pct =   weekly_vol * 0.8
    elif total_score == -1:
        low_pct  = -max(3.0, weekly_vol * 1.2)
        high_pct = -0.5
    else:
        low_pct  = -max(6.0, weekly_vol * 2.5)
        high_pct = -1.5

    dp = 2 if currency == "USD" else 0
    target_low  = round(current_price * (1 + low_pct  / 100), dp)
    target_high = round(current_price * (1 + high_pct / 100), dp)

    # Timeframe
    if abs(total_score) >= 3:
        timeframe = "1–2 weeks"
    elif abs(total_score) == 2:
        timeframe = "2–3 weeks"
    else:
        timeframe = "2–4 weeks"

    # Confidence — boosted by long-term data availability
    data_bonus = min(15, len(closes) // 30)   # up to +15 for 10yr dataset
    confidence = min(93, 45 + abs(total_score) * 10 + (8 if abs(mom) > 3 else 0) + data_bonus)

    return {
        "symbol":          symbol,
        "name":            JP_NAMES.get(symbol, symbol),
        "current_price":   current_price,
        "currency":        currency,
        "avg_cost":        avg_cost,
        "direction":       direction,
        "direction_color": color,
        "target_low":      target_low,
        "target_high":     target_high,
        "timeframe":       timeframe,
        "confidence":      confidence,
        "indicators":      indicators,
        "news_score":      news["score"],
        "tech_score":      tech_score,
        "total_score":     total_score,
        "news_headlines":  news["headlines"],
        "data_points":     len(closes),
    }


def predict_watchlist(symbols: list) -> list:
    """Predict for watchlist symbols (no portfolio holdings needed)."""
    results = []
    for symbol in symbols:
        try:
            hist = fetch_history(symbol, period="10y", interval="1wk")
            closes = [h["close"] for h in hist if h.get("close")]
            if len(closes) < 10:
                hist = fetch_history(symbol, period="1mo", interval="1d")
                closes = [h["close"] for h in hist if h.get("close")]
            if not closes:
                continue
            current_price = closes[-1]
            currency = "JPY" if symbol.endswith(".T") else "USD"
            pred = predict_holding(symbol, current_price, currency, avg_cost=0)
            pred["quantity"] = 0
            pred["current_value"] = 0
            pred["pnl"] = 0
            pred["pnl_pct"] = 0
            pred["target_value_low"] = 0
            pred["target_value_high"] = 0
            pred["is_watchlist"] = True
            results.append(pred)
        except Exception as e:
            print(f"Watchlist prediction error for {symbol}: {e}")
    return results


def build_history_context(symbols: list) -> str:
    """Fetch 10yr indicators for a list of symbols and return a text summary for Claude."""
    lines = ["=== 10-YEAR HISTORICAL INDICATORS (weekly data) ==="]
    for symbol in symbols:
        try:
            hist = fetch_history(symbol, period="10y", interval="1wk")
            closes = [h["close"] for h in hist if h.get("close")]
            if len(closes) < 10:
                hist = fetch_history(symbol, period="1mo", interval="1d")
                closes = [h["close"] for h in hist if h.get("close")]
            if not closes:
                continue
            ind = _calc_indicators(closes)
            cross = "GOLDEN CROSS" if ind["golden_cross"] else "DEATH CROSS"
            lines.append(
                f"  {symbol}: trend={ind['trend']} | {cross} | RSI={ind['rsi']} | "
                f"4w={ind['momentum_4w']:+.1f}% | 1yr={ind['momentum_52w']:+.1f}% | "
                f"5yr={ind['momentum_5y']:+.1f}% | 10yr={ind['momentum_10y']:+.1f}% | "
                f"CAGR={ind['cagr_10y']:+.1f}%/yr | MaxDD={ind['max_drawdown']:.1f}% | "
                f"52wH={ind['pct_from_52w_high']:+.1f}% | vol={ind['volatility_pct']:.1f}%/yr | "
                f"bars={len(closes)}"
            )
        except Exception as e:
            lines.append(f"  {symbol}: (history unavailable: {e})")
    return "\n".join(lines)


def predict_portfolio(holdings: list) -> list:
    results = []
    for h in holdings:
        try:
            pred = predict_holding(
                h["symbol"],
                h.get("current_price_usd", h.get("current_price", 0)),
                h.get("currency", "USD"),
                h.get("avg_cost", 0),
            )
            pred["quantity"]          = h["quantity"]
            pred["current_value"]     = h["current_value"]
            pred["pnl"]               = h["pnl"]
            pred["pnl_pct"]           = h["pnl_pct"]
            pred["target_value_low"]  = round(h["quantity"] * pred["target_low"], 2)
            pred["target_value_high"] = round(h["quantity"] * pred["target_high"], 2)
            results.append(pred)
        except Exception as e:
            print(f"Prediction error for {h['symbol']}: {e}")
    return results
