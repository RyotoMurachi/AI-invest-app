import requests
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

# ── Configuration ────────────────────────────────────────────────────────────

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/rss+xml, application/xml, text/xml, */*",
}

YF_SEARCH = "https://query2.finance.yahoo.com/v1/finance/search"

JP_NAMES = {
    "7203.T": "Toyota", "6758.T": "Sony", "9984.T": "SoftBank",
    "7974.T": "Nintendo", "9983.T": "Uniqlo Fast Retailing",
}

# RSS feeds from stable sources to avoid 403 Forbidden errors
RSS_FEEDS = [
    {
        "name": "Yahoo Finance US",
        "url": "https://finance.yahoo.com/news/rssindex",
        "symbol": "US market",
        "site_url": "https://finance.yahoo.com/",
    },
    {
        "name": "Google News World",
        "url": "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
        "symbol": "Macro",
        "site_url": "https://news.google.com/",
    },
    {
        "name": "Google News Japan",
        "url": "https://news.google.com/rss?hl=ja&gl=JP&ceid=JP:ja",
        "symbol": "Japan market",
        "site_url": "https://news.google.com/",
    },
    {
        "name": "CNBC Markets",
        "url": "https://www.cnbc.com/id/10001147/device/rss/rss.html",
        "symbol": "US market",
        "site_url": "https://www.cnbc.com/markets/",
    },
    {
        "name": "CoinDesk (Crypto)",
        "url": "https://www.coindesk.com/arc/outboundfeeds/rss/",
        "symbol": "Crypto",
        "site_url": "https://www.coindesk.com/",
    },
    {
        "name": "MarketWatch Top",
        "url": "https://feeds.marketwatch.com/marketwatch/topstories/",
        "symbol": "US market",
        "site_url": "https://www.marketwatch.com/",
    }
]

FEED_STATUS: dict[str, bool] = {}

# ── Helper Functions ─────────────────────────────────────────────────────────

def _parse_pubdate(raw: str) -> str:
    """Helper to convert various RSS date formats to YYYY-MM-DD HH:MM"""
    if not raw:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
    try:
        dt = parsedate_to_datetime(raw.strip())
        return dt.strftime("%Y-%m-%d %H:%M")
    except Exception:
        pass
   
    # Fallback for ISO/Atom formats
    for fmt in ("%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(raw.strip()[:19], fmt[:len(raw.strip()[:19])])
            return dt.strftime("%Y-%m-%d %H:%M")
        except Exception:
            pass
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")


def _fetch_rss(feed: dict, max_items: int = 8) -> list:
    """Fetch and parse a single RSS/Atom feed"""
    try:
        r = requests.get(feed["url"], headers=HEADERS, timeout=12)
        r.raise_for_status()
        root = ET.fromstring(r.content)

        # Look for RSS 2.0 channel or Atom entries
        channel = root.find("channel")
        if channel is not None:
            items = channel.findall("item")
        else:
            ns = {"a": "http://www.w3.org/2005/Atom"}
            items = root.findall(".//a:entry", ns) or root.findall("entry")

        dc_ns = "http://purl.org/dc/elements/1.1/"
        result = []
        for item in items[:max_items]:
            title = (item.findtext("title") or "").strip()
            if not title: continue

            link = (item.findtext("link") or "").strip()
            if not link:
                link_el = item.find("{http://www.w3.org/2005/Atom}link")
                if link_el is not None: link = link_el.get("href", "").strip()
            if not link: continue

            pub_raw = (
                item.findtext("pubDate")
                or item.findtext(f"{{{dc_ns}}}date")
                or item.findtext("{http://www.w3.org/2005/Atom}updated")
                or ""
            )
           
            result.append({
                "title": title,
                "publisher": feed["name"],
                "published": _parse_pubdate(pub_raw),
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
    """Fetch news from Yahoo Finance Search API for specific symbols"""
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

# ── Main Functions ───────────────────────────────────────────────────────────

def fetch_all_news(symbols: list) -> list:
    """Aggregation function to fetch all news, deduplicate, and sort by date"""
    all_articles: list = []
   
    # 1. Fetch from predefined RSS feeds
    for feed in RSS_FEEDS:
        all_articles.extend(_fetch_rss(feed, max_items=8))

    # 2. Fetch symbol-specific news from Yahoo Finance
    for sym in symbols:
        name = JP_NAMES.get(sym, sym)
        query = name if sym.endswith(".T") else sym
        all_articles.extend(_fetch_yahoo_news(query, count=4, symbol=sym))

    # 3. Deduplicate based on title
    seen = set()
    unique = []
    for a in all_articles:
        key = a["title"][:80].lower()
        if key not in seen:
            seen.add(key)
            unique.append(a)

    # Sort by published date descending
    unique.sort(key=lambda x: x.get("published", ""), reverse=True)
    return unique[:120]


def get_feed_registry() -> list:
    """Returns status of each registered feed for UI display"""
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
    """Formats news articles into a string context for AI analysis"""
    if not articles:
        return "No recent news available."
   
    grouped = {}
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
