import requests
from typing import Optional

HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
YF_BASE = "https://query2.finance.yahoo.com/v8/finance/chart"


def symbol_currency(symbol: str) -> str:
    return "JPY" if symbol.endswith(".T") else "USD"


def _yf_get(symbol: str, interval: str = "1d", range_: str = "5d") -> Optional[dict]:
    try:
        url = f"{YF_BASE}/{symbol}"
        r = requests.get(url, headers=HEADERS, params={"interval": interval, "range": range_}, timeout=10)
        r.raise_for_status()
        result = r.json()["chart"]["result"]
        if not result:
            return None
        return result[0]
    except Exception as e:
        print(f"YF API error for {symbol}: {e}")
        return None


def fetch_usdjpy() -> float:
    data = _yf_get("USDJPY=X", interval="1d", range_="5d")
    if not data:
        return 150.0
    try:
        return float(data["meta"].get("regularMarketPrice") or 150.0)
    except Exception:
        return 150.0


def fetch_price(symbol: str, usdjpy: float = 150.0) -> Optional[dict]:
    data = _yf_get(symbol, interval="1d", range_="5d")
    if not data:
        return None
    try:
        meta = data["meta"]
        price = float(meta.get("regularMarketPrice") or meta.get("previousClose") or 0)
        closes = data.get("indicators", {}).get("quote", [{}])[0].get("close", [])
        clean = [c for c in closes if c is not None]
        if len(clean) >= 2:
            prev = clean[-2]
            change_pct = ((price - prev) / prev * 100) if prev else 0.0
        else:
            change_pct = 0.0
        currency = symbol_currency(symbol)
        price_usd = price / usdjpy if currency == "JPY" else price
        return {
            "symbol": symbol,
            "price": price,
            "price_usd": round(price_usd, 4),
            "currency": currency,
            "change_pct": round(change_pct, 4),
        }
    except Exception as e:
        print(f"Parse error for {symbol}: {e}")
        return None


def fetch_all_prices(symbols: list) -> dict:
    usdjpy = fetch_usdjpy()
    results = {}
    for symbol in symbols:
        data = fetch_price(symbol, usdjpy=usdjpy)
        if data:
            results[symbol] = data
    return results, usdjpy


def fetch_history(symbol: str, period: str = "1mo", interval: str = "1d") -> list:
    period_map = {
        "5d": "5d", "1mo": "1mo", "3mo": "3mo", "6mo": "6mo",
        "1y": "1y", "2y": "2y", "5y": "5y", "10y": "10y", "max": "max",
    }
    interval_map = {
        "5d": "1h", "1mo": "1d", "3mo": "1d", "6mo": "1wk",
        "1y": "1wk", "2y": "1wk", "5y": "1wk", "10y": "1wk", "max": "1mo",
    }
    range_ = period_map.get(period, "1mo")
    iv = interval if interval != "1d" else interval_map.get(period, "1d")

    data = _yf_get(symbol, interval=iv, range_=range_)
    if not data:
        return []
    try:
        timestamps = data.get("timestamp", [])
        quotes = data.get("indicators", {}).get("quote", [{}])[0]
        opens = quotes.get("open", [])
        highs = quotes.get("high", [])
        lows = quotes.get("low", [])
        closes = quotes.get("close", [])
        volumes = quotes.get("volume", [])

        records = []
        for i, ts in enumerate(timestamps):
            c = closes[i] if i < len(closes) else None
            if c is None:
                continue
            from datetime import datetime, timezone
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
            records.append({
                "date": dt.strftime("%Y-%m-%d %H:%M"),
                "open": round(opens[i] or c, 4),
                "high": round(highs[i] or c, 4),
                "low": round(lows[i] or c, 4),
                "close": round(c, 4),
                "volume": int(volumes[i] or 0) if i < len(volumes) else 0,
            })
        return records
    except Exception as e:
        print(f"History parse error for {symbol}: {e}")
        return []


def fetch_market_summary(symbols: list) -> str:
    prices, usdjpy = fetch_all_prices(symbols)
    lines = [f"Current market prices (USD/JPY: {usdjpy:.2f}):"]
    for symbol, data in prices.items():
        direction = "▲" if data["change_pct"] >= 0 else "▼"
        currency = data["currency"]
        native = f"¥{data['price']:,.0f}" if currency == "JPY" else f"${data['price']:,.2f}"
        usd_str = f" (=${data['price_usd']:.2f})" if currency == "JPY" else ""
        lines.append(f"  {symbol}: {native}{usd_str}  {direction}{abs(data['change_pct']):.2f}%")
    return "\n".join(lines)
