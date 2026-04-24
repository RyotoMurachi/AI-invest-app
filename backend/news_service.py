import requests
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",
    "Accept": "application/rss+xml, application/xml, text/xml, */*",
}

YF_SEARCH = "https://query2.finance.yahoo.com/v1/finance/search"

JP_NAMES = {
    "7203.T": "Toyota", "6758.T": "Sony", "9984.T": "SoftBank",
    "7974.T": "Nintendo", "9983.T": "Uniqlo Fast Retailing",
}

# ── RSS feed registry ────────────────────────────────────────────────────────
# Each entry: name, url, symbol (category tag), site_url (homepage shown in UI)
RSS_FEEDS = [
    {
        "name": "Reuters Business",
        "url": "https://feeds.reuters.com/reuters/businessNews",
        "symbol": "Macro",
        "site_url": "https://www.reuters.com/business/",
    },
    {
        "name": "CNBC Markets",
        "url": "https://www.cnbc.com/id/10001147/device/rss/rss.html",
        "symbol": "US market",
        "site_url": "https://www.cnbc.com/markets/",
    },
    {
        "name": "CNBC World Economy",
        "url": "https://www.cnbc.com/id/20910258/device/rss/rss.html",
        "symbol": "Macro",
        "site_url": "https://www.cnbc.com/economy/",
    },
    {
        "name": "MarketWatch Top Stories",
        "url": "https://feeds.marketwatch.com/marketwatch/topstories/",
        "symbol": "US market",
        "site_url": "https://www.marketwatch.com/",
    },
    {
        "name": "MarketWatch Market Pulse",
        "url": "https://feeds.marketwatch.com/marketwatch/marketpulse/",
        "symbol": "US market",
        "site_url": "https://www.marketwatch.com/markets",
    },
    {
        "name": "Investing.com Stock News",
        "url": "https://www.investing.com/rss/news_25.rss",
        "symbol": "US market",
        "site_url": "https://www.investing.com/news/stock-market-news",
    },
    {
        "name": "Investing.com Economy",
        "url": "https://www.investing.com/rss/news_14.rss",
        "symbol": "Macro",
        "site_url": "https://www.investing.com/news/economy",
    },
    {
        "name": "CoinDesk",
        "url": "https://www.coindesk.com/arc/outboundfeeds/rss/",
        "symbol": "Crypto",
        "site_url": "https://www.coindesk.com/",
    },
    {
        "name": "CoinTelegraph",
        "url": "https://cointelegraph.com/rss",
        "symbol": "Crypto",
        "site_url": "https://cointelegraph.com/",
    },
    {
        "name": "Decrypt",
        "url": "https://decrypt.co/feed",
        "symbol": "Crypto",
        "site_url": "https://decrypt.co/",
    },
    {
        "name": "Nikkei Asia",
        "url": "https://asia.nikkei.com/rss/feed/nar",
        "symbol": "Japan market",
        "site_url": "https://asia.nikkei.com/",
    },
    {
        "name": "Bloomberg Markets",
        "url": "https://feeds.bloomberg.com/markets/news.rss",
        "symbol": "Macro",
        "site_url": "https://www.bloomberg.com/markets",
    },
    {
        "name": "The Economist — Finance",
        "url": "https://www.economist.com/finance-and-economics/rss.xml",
        "symbol": "Macro",
        "site_url": "https://www.economist.com/finance-and-economics",
    },
    {
        "name": "Yahoo Finance",
        "url": "https://finance.yahoo.com/news/rssindex",
        "symbol": "US market",
        "site_url": "https://finance.yahoo.com/",
    },
    {
        "name": "Barron's",
        "url": "https://www.barrons.com/xml/rss/3_7201.xml",
        "symbol": "US market",
        "site_url": "https://www.barrons.com/",
    },
    {
        "name": "Seeking Alpha Market News",
        "url": "https://seekingalpha.com/market_currents.xml",
        "symbol": "US market",
        "site_url": "https://seekingalpha.com/market-news",
    },
    {
        "name": "Financial Times Markets",
        "url": "https://www.ft.com/markets?format=rss",
        "symbol": "Macro",
        "site_url": "https://www.ft.com/markets",
    },
]

# Map category label → RSS feeds
FEED_STATUS: dict[str, bool] = {}  # tracks which feeds successfully fetched


def _parse_pubdate(raw: str) -> str:
    if not raw:
        return datetime.utcnow().strftime("%Y-%m-%d %H:%M")
    try:
        dt = parsedate_to_datetime(raw.strip())
        return dt.strftime("%Y-%m-%d %H:%M")
    except Exception:
        pass
    # Try ISO format (Atom)
    for fmt in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(raw.strip()[:19], fmt[:len(raw.strip()[:19])])
            return dt.strftime("%Y-%m-%d %H:%M")
        except Exception:
            pass
    return datetime.utcnow().strftime("%Y-%m-%d %H:%M")


def _fetch_rss(feed: dict, max_items: int = 8) -> list:
    """Parse one RSS/Atom feed and return a list of article dicts."""
    try:
        r = requests.get(feed["url"], headers=HEADERS, timeout=12)
        r.raise_for_status()
        root = ET.fromstring(r.content)

        # RSS 2.0
        channel = root.find("channel")
        if channel is not None:
            items = channel.findall("item")
        else:
            # Atom
            ns = {"a": "http://www.w3.org/2005/Atom"}
            items = root.findall(".//a:entry", ns) or root.findall("entry")

        dc_ns = "http://purl.org/dc/elements/1.1/"

        result = []
        for item in items[:max_items]:
            title = (item.findtext("title") or "").strip()
            title = title.replace("<![CDATA[", "").replace("]]>", "").strip()
            if not title:
                continue

            # Link: <link>, then <guid isPermaLink="true">, then Atom <link href="">
            link = (item.findtext("link") or "").strip()
            if not link:
                guid = item.find("guid")
                if guid is not None and guid.get("isPermaLink", "true").lower() != "false":
                    link = (guid.text or "").strip()
            if not link:
                link_el = item.find("{http://www.w3.org/2005/Atom}link") or item.find("link")
                if link_el is not None:
                    link = link_el.get("href", "").strip()
            if not link:
                continue

            pub_raw = (
                item.findtext("pubDate")
                or item.findtext(f"{{{dc_ns}}}date")
                or item.findtext("{http://www.w3.org/2005/Atom}updated")
                or item.findtext("{http://www.w3.org/2005/Atom}published")
                or ""
            )
            published = _parse_pubdate(pub_raw)

            result.append({
                "title": title,
                "publisher": feed["name"],
                "published": published,
                "link": link,
                "symbol": feed["symbol"],
                "category": feed["symbol"],
                "source_name": feed["name"],
                "source_url": feed["site_url"],
            })

        FEED_STATUS[feed["name"]] = True
        return result

    except Exception as e:
        print(f"RSS fetch error [{feed['name']}]: {e}")
        FEED_STATUS[feed["name"]] = False
        return []


def _fetch_yahoo_news(query: str, count: int = 5, symbol: str = "") -> list:
    try:
        r = requests.get(
            YF_SEARCH,
            headers=HEADERS,
            params={"q": query, "newsCount": count, "enableFuzzyQuery": "false"},
            timeout=8,
        )
        r.raise_for_status()
        articles = r.json().get("news", [])
        result = []
        for a in articles:
            ts = a.get("providerPublishTime", 0)
            dt = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d %H:%M") if ts else ""
            result.append({
                "title": a.get("title", ""),
                "publisher": a.get("publisher", "Yahoo Finance"),
                "published": dt,
                "link": a.get("link", ""),
                "symbol": symbol or query,
                "category": symbol or query,
                "source_name": "Yahoo Finance",
                "source_url": "https://finance.yahoo.com/",
            })
        return result
    except Exception as e:
        print(f"YF news error for '{query}': {e}")
        return []


def fetch_all_news(symbols: list) -> list:
    """
    Fetch news from all RSS feeds + Yahoo Finance symbol searches.
    Returns a deduplicated, time-sorted list (newest first).
    """
    all_articles: list = []

    # ── 1. RSS feeds (multiple sources) ────────────────────────────────────
    for feed in RSS_FEEDS:
        articles = _fetch_rss(feed, max_items=8)
        all_articles.extend(articles)

    # ── 2. Per-symbol Yahoo Finance search ─────────────────────────────────
    for sym in symbols:
        name = JP_NAMES.get(sym, sym)
        query = name if sym.endswith(".T") else sym
        articles = _fetch_yahoo_news(query, count=4, symbol=sym)
        all_articles.extend(articles)

    # ── 3. Deduplicate by title ─────────────────────────────────────────────
    seen: set = set()
    unique: list = []
    for a in all_articles:
        key = a["title"][:80].lower()
        if key not in seen:
            seen.add(key)
            unique.append(a)

    unique.sort(key=lambda x: x.get("published", ""), reverse=True)
    return unique[:120]


def get_feed_registry() -> list:
    """Return the feed registry with current fetch status (for UI display)."""
    return [
        {
            "name": f["name"],
            "symbol": f["symbol"],
            "site_url": f["site_url"],
            "feed_url": f["url"],
            "ok": FEED_STATUS.get(f["name"], None),
        }
        for f in RSS_FEEDS
    ]


def build_news_context(articles: list, max_articles: int = 30) -> str:
    if not articles:
        return "No recent news available."

    grouped: dict[str, list] = {}
    for a in articles[:max_articles]:
        cat = a.get("symbol", "General")
        grouped.setdefault(cat, []).append(a)

    lines = ["=== RECENT MARKET NEWS ==="]
    for cat, items in grouped.items():
        lines.append(f"\n[{cat}]")
        for a in items[:3]:
            src = a.get("source_name", a.get("publisher", ""))
            lines.append(f"  • {a['published']} | {a['title']} ({src})")

    return "\n".join(lines)
