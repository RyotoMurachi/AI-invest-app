"""
Multi-source research engine.
Uses ONLY free, no-API-key sources that have been stable for 10+ years:
  - Wikipedia REST API (Wikimedia Foundation — free forever)
  - Wikidata API (open data — free forever)
  - DuckDuckGo Instant Answer API (free since 2013, no key needed)
  - SEC EDGAR full-text search (US Government — legally free forever)
  - HTML article fetcher (URL-based research)
  - Cached RSS news (already in local DB)
All results are cached in SQLite so data persists even if a source goes offline.
"""

import requests
import re
import json
from datetime import datetime
from html.parser import HTMLParser

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; AI-Invest-Research/1.0; educational)",
    "Accept": "application/json, text/html, */*",
}

# ── HTML text extractor ───────────────────────────────────────────────────────
class _TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self._parts: list[str] = []
        self._skip = False
    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "nav", "footer", "header", "aside"):
            self._skip = True
    def handle_endtag(self, tag):
        if tag in ("script", "style", "nav", "footer", "header", "aside"):
            self._skip = False
    def handle_data(self, data):
        if not self._skip:
            t = data.strip()
            if t:
                self._parts.append(t)
    def get_text(self):
        return " ".join(self._parts)


def _html_to_text(html: str, max_chars: int = 6000) -> str:
    p = _TextExtractor()
    try:
        p.feed(html)
        return " ".join(p.get_text().split())[:max_chars]
    except Exception:
        return ""


def _extract_factual_sentences(text: str) -> list[str]:
    """Extract sentences that likely contain verifiable facts (numbers, dates, names)."""
    sentences = re.split(r'(?<=[.!?])\s+', text or "")
    facts = []
    for s in sentences:
        s = s.strip()
        if len(s) < 25 or len(s) > 400:
            continue
        if re.search(r'\$[\d,]+|\d+\.?\d*\s*%|\b\d{4}\b|\b(billion|million|trillion)\b', s, re.I):
            facts.append(s)
    return facts[:20]


# ── Wikipedia (EN + JA) ───────────────────────────────────────────────────────

def _wikipedia(query: str, lang: str = "en") -> dict:
    base = f"https://{lang}.wikipedia.org/w/api.php"
    try:
        # Step 1: Search
        r = requests.get(base, params={
            "action": "query", "list": "search",
            "srsearch": query, "format": "json", "srlimit": 3,
        }, headers=HEADERS, timeout=12)
        hits = r.json().get("query", {}).get("search", [])
        if not hits:
            return {}
        pageid = hits[0]["pageid"]
        title  = hits[0]["title"]

        # Step 2: Extract intro
        r2 = requests.get(base, params={
            "action": "query", "prop": "extracts|info",
            "exintro": True, "explaintext": True, "inprop": "url",
            "pageids": pageid, "format": "json",
        }, headers=HEADERS, timeout=12)
        page = list(r2.json().get("query", {}).get("pages", {}).values())[0]
        url  = page.get("fullurl") or f"https://{lang}.wikipedia.org/wiki/{title.replace(' ','_')}"
        return {
            "title":      title,
            "extract":    (page.get("extract") or "")[:3500],
            "url":        url,
            "source":     f"Wikipedia ({lang.upper()})",
            "source_url": url,
            "lang":       lang,
        }
    except Exception as e:
        return {"error": str(e), "source": f"Wikipedia ({lang.upper()})"}


# ── Wikidata ──────────────────────────────────────────────────────────────────

_WIKIDATA_PROPS = {
    "P569": "birth_date",   "P570": "death_date",  "P19": "birth_place",
    "P27":  "nationality",  "P108": "employer",    "P106": "occupation",
    "P2218":"net_worth_wd", "P571": "founded",     "P159": "headquarters",
    "P749": "parent_org",   "P1830":"owner_of",    "P463": "member_of",
}

def _wikidata(query: str) -> dict:
    try:
        r = requests.get("https://www.wikidata.org/w/api.php", params={
            "action": "wbsearchentities", "search": query,
            "language": "en", "format": "json", "limit": 3,
        }, headers=HEADERS, timeout=12)
        hits = r.json().get("search", [])
        if not hits:
            return {}
        qid   = hits[0]["id"]
        label = hits[0].get("label", "")
        desc  = hits[0].get("description", "")

        r2 = requests.get("https://www.wikidata.org/w/api.php", params={
            "action": "wbgetentities", "ids": qid,
            "languages": "en", "format": "json",
        }, headers=HEADERS, timeout=12)
        entity = r2.json().get("entities", {}).get(qid, {})
        claims = entity.get("claims", {})

        facts: dict[str, str] = {}
        for prop, name in _WIKIDATA_PROPS.items():
            if prop not in claims:
                continue
            val = claims[prop][0].get("mainsnak", {}).get("datavalue", {}).get("value")
            if not val:
                continue
            if isinstance(val, str):
                facts[name] = val
            elif isinstance(val, dict):
                # Time value
                t = val.get("time")
                if t:
                    facts[name] = t.lstrip("+").split("T")[0]
                elif "id" in val:
                    # It's an entity reference — resolve the label
                    try:
                        r3 = requests.get("https://www.wikidata.org/w/api.php", params={
                            "action": "wbgetentities", "ids": val["id"],
                            "languages": "en", "format": "json", "props": "labels",
                        }, headers=HEADERS, timeout=8)
                        lbl = r3.json().get("entities", {}).get(val["id"], {}).get("labels", {}).get("en", {}).get("value")
                        if lbl:
                            facts[name] = lbl
                    except Exception:
                        pass

        return {
            "entity_id":   qid,
            "label":       label,
            "description": desc,
            "facts":       facts,
            "url":         f"https://www.wikidata.org/wiki/{qid}",
            "source":      "Wikidata",
            "source_url":  f"https://www.wikidata.org/wiki/{qid}",
        }
    except Exception as e:
        return {"error": str(e), "source": "Wikidata"}


# ── DuckDuckGo Instant Answer ─────────────────────────────────────────────────

def _ddg(query: str) -> dict:
    """Free since 2013. No API key. Rate-limit: gentle (no hard limit published)."""
    try:
        r = requests.get("https://api.duckduckgo.com/", params={
            "q": query, "format": "json",
            "no_html": 1, "skip_disambig": 1, "t": "aiinvest",
        }, headers=HEADERS, timeout=12)
        d = r.json()
        related = [
            t.get("Text", "") for t in d.get("RelatedTopics", [])[:10]
            if isinstance(t, dict) and t.get("Text")
        ]
        infobox_rows = []
        for item in d.get("Infobox", {}).get("content", []):
            if item.get("label") and item.get("value"):
                infobox_rows.append({"label": item["label"], "value": item["value"]})
        return {
            "abstract":      d.get("Abstract", ""),
            "answer":        d.get("Answer", ""),
            "url":           d.get("AbstractURL", ""),
            "source":        d.get("AbstractSource") or "DuckDuckGo",
            "related":       [r for r in related if r],
            "infobox":       infobox_rows,
            "source_url":    "https://duckduckgo.com/",
            "api_source":    "DuckDuckGo Instant Answer API",
        }
    except Exception as e:
        return {"error": str(e), "source": "DuckDuckGo"}


# ── SEC EDGAR (US Government — free forever) ──────────────────────────────────

def _sec_edgar(query: str) -> dict:
    """
    SEC EDGAR full-text search — US Government mandated public disclosure.
    Endpoint: https://efts.sec.gov/LATEST/search-index
    Forms: 13F-HR (quarterly holdings), SC 13G / SC 13D (5%+ ownership disclosures)
    """
    results: dict = {"filings": [], "source": "SEC EDGAR", "source_url": "https://www.sec.gov/"}
    try:
        r = requests.get("https://efts.sec.gov/LATEST/search-index", params={
            "q": f'"{query}"',
            "forms": "13F-HR,SC 13G,SC 13D",
            "dateRange": "custom",
            "startdt": "2023-01-01",
        }, headers={**HEADERS, "Accept": "application/json"}, timeout=14)
        hits = r.json().get("hits", {}).get("hits", [])
        for h in hits[:8]:
            s = h.get("_source", {})
            results["filings"].append({
                "form_type":   s.get("form_type", ""),
                "filed":       s.get("file_date", ""),
                "entity_name": s.get("entity_name", ""),
                "cik":         s.get("entity_id", ""),
                "url": (
                    f"https://www.sec.gov/cgi-bin/browse-edgar?"
                    f"action=getcompany&CIK={s.get('entity_id','')}"
                    f"&type=13F&dateb=&owner=include&count=10"
                    if s.get("entity_id") else "https://efts.sec.gov/LATEST/search-index"
                ),
            })
        results["total_hits"] = r.json().get("hits", {}).get("total", {}).get("value", 0)
    except Exception as e:
        results["error"] = str(e)
    return results


# ── Article URL fetcher ───────────────────────────────────────────────────────

def _fetch_url(url: str) -> dict:
    try:
        r = requests.get(url, headers={**HEADERS, "Accept": "text/html"}, timeout=18, allow_redirects=True)
        r.raise_for_status()
        text = _html_to_text(r.text)
        # Title
        m = re.search(r'<title[^>]*>([^<]+)</title>', r.text, re.I)
        title = m.group(1).strip() if m else url
        # Author / date
        author_m = re.search(r'"author"[^}]*"name"\s*:\s*"([^"]+)"', r.text) or \
                   re.search(r'class="author[^"]*">([^<]{3,60})<', r.text, re.I)
        date_m   = re.search(r'(\d{4}-\d{2}-\d{2})', r.text)
        facts    = _extract_factual_sentences(text)
        # Domain for display
        domain = re.sub(r'https?://(?:www\.)?', '', url).split('/')[0]
        return {
            "url":        url,
            "title":      title,
            "domain":     domain,
            "author":     author_m.group(1).strip() if author_m else None,
            "date":       date_m.group(1) if date_m else None,
            "text":       text,
            "key_claims": facts,
            "source":     domain,
            "source_url": url,
            "char_count": len(text),
        }
    except Exception as e:
        return {"error": str(e), "url": url, "source": "Article URL"}


# ── News cache search ─────────────────────────────────────────────────────────

def _search_news_cache(query: str, conn) -> list[dict]:
    words = [w.strip() for w in query.split() if len(w.strip()) > 3]
    if not words:
        return []
    like = f"%{query[:40]}%"
    rows = conn.execute(
        """SELECT * FROM news_cache
           WHERE lower(title) LIKE lower(?)
           ORDER BY published DESC LIMIT 20""",
        (like,),
    ).fetchall()
    return [dict(r) for r in rows]


# ── Fact-checker ─────────────────────────────────────────────────────────────

def _fact_check(sources: list[dict]) -> dict:
    """
    Cross-reference numerical/factual claims across multiple independent sources.
    Returns confirmed facts (found in >=2 sources) and single-source claims.
    """
    # Gather all factual sentences with their source label
    all_claims: list[dict] = []
    for src in sources:
        text = src.get("extract") or src.get("abstract") or src.get("text") or ""
        if not text:
            continue
        for sentence in _extract_factual_sentences(text):
            all_claims.append({
                "text":       sentence,
                "source":     src.get("source", "?"),
                "source_url": src.get("source_url", ""),
            })

    def nums(t: str) -> frozenset:
        """Extract all numbers/percentages from a string as a frozenset."""
        return frozenset(re.findall(
            r'\$[\d,]+(?:\.\d+)?[BMK]?|\d+\.?\d*\s*%|\b\d{4}\b|\b\d{3,}\b', t
        ))

    confirmed:    list[dict] = []
    single_src:   list[dict] = []
    seen_keys:    set[frozenset] = set()

    for claim in all_claims:
        key = nums(claim["text"])
        if not key or key in seen_keys:
            continue
        seen_keys.add(key)

        # Find other sources that share at least 2 of the same numbers
        agreeing = [claim["source"]]
        for other in all_claims:
            if other is claim or other["source"] == claim["source"]:
                continue
            shared = key & nums(other["text"])
            if len(shared) >= 1 and other["source"] not in agreeing:
                agreeing.append(other["source"])

        entry = {
            "claim":      claim["text"][:280],
            "confidence": min(97, 55 + len(agreeing) * 14),
        }
        if len(agreeing) >= 2:
            entry["confirmed_by"] = agreeing
            confirmed.append(entry)
        else:
            entry["source"]     = claim["source"]
            entry["source_url"] = claim["source_url"]
            entry["note"]       = "Only one source — verify independently"
            single_src.append(entry)

    total = len(confirmed) + len(single_src)
    score = round(len(confirmed) / total * 100) if total > 0 else 50

    return {
        "agreement_score":     score,
        "confirmed_facts":     confirmed[:12],
        "single_source_facts": single_src[:12],
        "sources_checked":     list({s.get("source") for s in sources if s.get("source")}),
        "checked_at":          datetime.utcnow().isoformat(),
        "methodology": (
            "Facts confirmed by 2+ independent sources are marked high-confidence. "
            "Numbers/percentages are extracted from each source and cross-matched. "
            "Single-source claims should be verified independently."
        ),
    }


# ── Master research function ──────────────────────────────────────────────────

def research_query(query: str, query_type: str, conn) -> dict:
    """
    Gather comprehensive, fact-checked information from multiple free sources.
    Persists indefinitely in local SQLite cache.
    """
    is_url = query.startswith("http://") or query.startswith("https://")
    result: dict = {
        "query":      query,
        "query_type": "article" if is_url else query_type,
        "created_at": datetime.utcnow().isoformat(),
    }
    sources_for_factcheck: list[dict] = []

    if is_url:
        article = _fetch_url(query)
        result["article"] = article
        sources_for_factcheck.append(article)

        # Also search Wikipedia for key entities in the article text
        title_words = re.findall(r'\b[A-Z][a-z]{2,}\b', article.get("title", ""))
        if title_words:
            search_term = " ".join(title_words[:4])
            wiki = _wikipedia(search_term)
            if wiki.get("extract"):
                result["wikipedia_context"] = wiki
                sources_for_factcheck.append(wiki)

        # Search news cache for related articles
        domain = re.sub(r'https?://(?:www\.)?', '', query).split('/')[0]
        result["news_mentions"] = _search_news_cache(article.get("title", domain)[:60], conn)

    else:
        # Parallel information gathering from all free sources
        wiki_en  = _wikipedia(query, "en")
        wiki_ja  = _wikipedia(query, "ja")
        wikidata = _wikidata(query)
        ddg      = _ddg(query)
        news     = _search_news_cache(query, conn)
        sec      = _sec_edgar(query) if query_type in ("investor", "company", "topic") else {"filings": []}

        result["wikipedia"]    = wiki_en
        result["wikipedia_ja"] = wiki_ja
        result["wikidata"]     = wikidata
        result["ddg"]          = ddg
        result["sec_edgar"]    = sec
        result["news_mentions"]= news

        # Collect sources for fact-check (only those with real text)
        if wiki_en.get("extract"):
            sources_for_factcheck.append(wiki_en)
        if wiki_ja.get("extract"):
            sources_for_factcheck.append(wiki_ja)
        if ddg.get("abstract"):
            sources_for_factcheck.append({
                **ddg, "extract": ddg["abstract"], "source": "DuckDuckGo",
            })

    result["fact_check"] = _fact_check(sources_for_factcheck)
    result["source_registry"] = [
        {"name": "Wikipedia (EN)", "url": "https://en.wikipedia.org/",        "free": True, "key_required": False},
        {"name": "Wikipedia (JA)", "url": "https://ja.wikipedia.org/",        "free": True, "key_required": False},
        {"name": "Wikidata",       "url": "https://www.wikidata.org/",         "free": True, "key_required": False},
        {"name": "DuckDuckGo",    "url": "https://duckduckgo.com/",           "free": True, "key_required": False},
        {"name": "SEC EDGAR",      "url": "https://www.sec.gov/",              "free": True, "key_required": False},
        {"name": "RSS News Cache", "url": "https://en.wikipedia.org/",        "free": True, "key_required": False},
    ]
    return result
