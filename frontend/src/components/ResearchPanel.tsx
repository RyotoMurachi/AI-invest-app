import React, { useState, useEffect } from "react";
import { Search, ExternalLink, CheckCircle, AlertTriangle, Trash2, RefreshCw } from "lucide-react";
import { useT } from "../i18n";

interface Profile {
  id: number;
  query: string;
  query_type: string;
  fact_check_score: number;
  created_at: string;
  updated_at: string;
}

interface ResearchData {
  id?: number;
  query: string;
  query_type: string;
  created_at: string;
  wikipedia?: { title?: string; extract?: string; url?: string; error?: string };
  wikipedia_ja?: { title?: string; extract?: string; url?: string; error?: string };
  wikipedia_context?: { title?: string; extract?: string; url?: string };
  wikidata?: { label?: string; description?: string; url?: string; facts?: Record<string,string>; entity_id?: string; error?: string };
  ddg?: { abstract?: string; answer?: string; url?: string; source?: string; related?: string[]; infobox?: {label:string;value:string}[]; error?: string };
  article?: { title?: string; url?: string; domain?: string; author?: string; date?: string; text?: string; key_claims?: string[]; error?: string };
  sec_edgar?: { filings?: {form_type:string;filed:string;entity_name:string;url:string}[]; total_hits?: number; error?: string };
  news_mentions?: { id:number; title:string; publisher:string; published:string; link:string; source_name?:string; source_url?:string }[];
  fact_check?: {
    agreement_score: number;
    confirmed_facts: {claim:string; confirmed_by:string[]; confidence:number}[];
    single_source_facts: {claim:string; source:string; source_url:string; confidence:number; note:string}[];
    sources_checked: string[];
    methodology?: string;
  };
  source_registry?: {name:string; url:string; free:boolean; key_required:boolean}[];
}

interface Props {
  onRefresh?: () => void;
}

const SCORE_COLOR = (s: number) => s >= 70 ? "#4ade80" : s >= 45 ? "#facc15" : "#f87171";

export default function ResearchPanel({ onRefresh }: Props) {
  const { t } = useT();
  const [query, setQuery]             = useState("");
  const [queryType, setQueryType]     = useState("investor");
  const [loading, setLoading]         = useState(false);
  const [profiles, setProfiles]       = useState<Profile[]>([]);
  const [active, setActive]           = useState<ResearchData | null>(null);
  const [activeSection, setSection]   = useState<string>("overview");
  const [error, setError]             = useState("");

  const QUERY_TYPES = [
    { value: "investor", label: t("researchTypeInvestor") },
    { value: "company",  label: t("researchTypeCompany") },
    { value: "topic",    label: t("researchTypeTopic") },
    { value: "article",  label: t("researchTypeArticle") },
  ];

  const loadProfiles = async () => {
    try {
      const r = await fetch("/api/research");
      const d = await r.json();
      setProfiles(d.profiles || []);
    } catch { /* ignore */ }
  };

  useEffect(() => { loadProfiles(); }, []);

  const handleResearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), query_type: queryType }),
      });
      if (!r.ok) throw new Error(await r.text());
      const data = await r.json();
      setActive(data);
      setSection("overview");
      await loadProfiles();
      setQuery("");
    } catch (e: any) {
      setError(e.message || "Research failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLoadProfile = async (id: number) => {
    try {
      const r = await fetch(`/api/research/${id}`);
      const d = await r.json();
      setActive(d.data || d);
      setSection("overview");
    } catch { /* ignore */ }
  };

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/research/${id}`, { method: "DELETE" });
    if (active && (active as any).id === id) setActive(null);
    await loadProfiles();
  };

  const pill = (label: string, color: string) => (
    <span style={{ fontSize: 11, color, background: color + "18", border: `1px solid ${color}30`, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" }}>
      {label}
    </span>
  );

  const sectionBtn = (id: string, label: string, count?: number) => (
    <button
      onClick={() => setSection(id)}
      style={{
        padding: "7px 14px", border: "none", cursor: "pointer", fontSize: 13,
        borderBottom: `2px solid ${activeSection === id ? "#6366f1" : "transparent"}`,
        background: "transparent",
        color: activeSection === id ? "#818cf8" : "#64748b",
        fontWeight: activeSection === id ? 600 : 400,
      }}
    >
      {label}{count !== undefined ? ` (${count})` : ""}
    </button>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Search bar ── */}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <select
          value={queryType}
          onChange={(e) => setQueryType(e.target.value)}
          style={{
            background: "#1a1d2e", border: "1px solid #2d3148", borderRadius: 8,
            color: "#94a3b8", padding: "9px 12px", fontSize: 13, cursor: "pointer",
          }}
        >
          {QUERY_TYPES.map((qt) => <option key={qt.value} value={qt.value}>{qt.label}</option>)}
        </select>
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setError(""); }}
          onKeyDown={(e) => e.key === "Enter" && handleResearch()}
          placeholder={queryType === "article" ? t("researchPlaceholderURL") : t("researchPlaceholder")}
          style={{
            flex: 1, minWidth: 220, background: "#0f1117", border: "1px solid #334155",
            borderRadius: 8, padding: "9px 14px", color: "#e2e8f0", fontSize: 14, outline: "none",
          }}
        />
        <button
          onClick={handleResearch}
          disabled={loading || !query.trim()}
          style={{
            display: "flex", alignItems: "center", gap: 7,
            padding: "9px 20px", borderRadius: 8, border: "none",
            background: loading || !query.trim() ? "#1e2235" : "#6366f1",
            color: loading || !query.trim() ? "#475569" : "#fff",
            fontWeight: 600, fontSize: 14, cursor: loading || !query.trim() ? "not-allowed" : "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {loading
            ? <><RefreshCw size={14} style={{ animation: "spin 1s linear infinite" }} /> {t("researchBtnLoading")}</>
            : <><Search size={14} /> {t("researchBtn")}</>}
        </button>
      </div>
      {error && <p style={{ color: "#f87171", fontSize: 12 }}>{error}</p>}

      {/* ── Saved profiles ── */}
      {profiles.length > 0 && (
        <div>
          <p style={{ color: "#475569", fontSize: 12, marginBottom: 8 }}>{t("researchSavedProfiles")}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {profiles.map((p) => (
              <div
                key={p.id}
                onClick={() => handleLoadProfile(p.id)}
                style={{
                  display: "flex", alignItems: "center", gap: 8, cursor: "pointer",
                  background: active && (active as any).id === p.id ? "#6366f120" : "#1a1d2e",
                  border: `1px solid ${active && (active as any).id === p.id ? "#6366f1" : "#2d3148"}`,
                  borderRadius: 20, padding: "5px 12px 5px 14px",
                }}
              >
                <span style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600 }}>{p.query}</span>
                <span style={{
                  fontSize: 10, fontWeight: 700, color: SCORE_COLOR(p.fact_check_score),
                  background: SCORE_COLOR(p.fact_check_score) + "18", borderRadius: 8, padding: "1px 5px",
                }}>
                  {p.fact_check_score}%
                </span>
                <button
                  onClick={(e) => handleDelete(p.id, e)}
                  style={{ background: "transparent", border: "none", color: "#334155", cursor: "pointer", padding: 0, lineHeight: 1 }}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Research result ── */}
      {active && (
        <div style={{ background: "#131620", border: "1px solid #2d3148", borderRadius: 12, overflow: "hidden" }}>
          {/* Header */}
          <div style={{ padding: "16px 20px", borderBottom: "1px solid #1e2235", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                <span style={{ color: "#e2e8f0", fontWeight: 800, fontSize: 18 }}>{active.query}</span>
                {pill(active.query_type.toUpperCase(), "#818cf8")}
                {active.fact_check && (
                  <span style={{
                    fontSize: 12, fontWeight: 700,
                    color: SCORE_COLOR(active.fact_check.agreement_score),
                    background: SCORE_COLOR(active.fact_check.agreement_score) + "18",
                    border: `1px solid ${SCORE_COLOR(active.fact_check.agreement_score)}30`,
                    borderRadius: 10, padding: "2px 9px",
                  }}>
                    {active.fact_check.agreement_score}% {t("researchVerifiedCross")}
                  </span>
                )}
              </div>
              <p style={{ color: "#475569", fontSize: 11 }}>
                {active.fact_check?.sources_checked?.join(" · ")} · {active.created_at?.slice(0, 16)} UTC
              </p>
            </div>
          </div>

          {/* Section tabs */}
          <div style={{ display: "flex", borderBottom: "1px solid #1e2235", paddingLeft: 8, overflowX: "auto" }}>
            {sectionBtn("overview", t("researchTabOverview"))}
            {sectionBtn("factcheck", t("researchTabFactCheck"), active.fact_check?.confirmed_facts.length)}
            {sectionBtn("news", t("researchTabNews"), active.news_mentions?.length)}
            {active.sec_edgar?.filings?.length ? sectionBtn("sec", t("researchTabSEC"), active.sec_edgar.filings.length) : null}
            {sectionBtn("sources", t("researchTabSources"))}
          </div>

          <div style={{ padding: "20px 20px" }}>

            {/* OVERVIEW */}
            {activeSection === "overview" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

                {active.article && (
                  <div style={{ background: "#0f1117", borderRadius: 10, padding: "16px 18px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <span style={{ color: "#818cf8", fontWeight: 700, fontSize: 14 }}>{active.article.title}</span>
                      <a href={active.article.url} target="_blank" rel="noopener noreferrer" style={{ color: "#475569" }}>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                    {active.article.author && <p style={{ color: "#64748b", fontSize: 12 }}>By {active.article.author}{active.article.date ? ` · ${active.article.date}` : ""}</p>}
                    <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, marginTop: 8 }}>
                      {active.article.text?.slice(0, 600)}…
                    </p>
                    {active.article.key_claims && active.article.key_claims.length > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <p style={{ color: "#475569", fontSize: 11, marginBottom: 6 }}>{t("researchKeyClaims")}</p>
                        {active.article.key_claims.slice(0, 6).map((c, i) => (
                          <p key={i} style={{ color: "#64748b", fontSize: 12, lineHeight: 1.5, marginBottom: 4 }}>• {c}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {active.wikipedia_context?.extract && (
                  <div style={{ background: "#0f1117", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ color: "#60a5fa", fontWeight: 600, fontSize: 13 }}>Wikipedia Context</span>
                      <a href={active.wikipedia_context.url} target="_blank" rel="noopener noreferrer" style={{ color: "#475569", fontSize: 11, display: "flex", alignItems: "center", gap: 3 }}>
                        <ExternalLink size={10} /> {active.wikipedia_context.title}
                      </a>
                    </div>
                    <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{active.wikipedia_context.extract.slice(0, 800)}</p>
                  </div>
                )}

                {active.wikipedia?.extract && (
                  <div style={{ background: "#0f1117", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ color: "#60a5fa", fontWeight: 600, fontSize: 13 }}>{t("researchWikiEN")}</span>
                      <a href={active.wikipedia.url} target="_blank" rel="noopener noreferrer" style={{ color: "#475569", fontSize: 11, display: "flex", alignItems: "center", gap: 3 }}>
                        <ExternalLink size={10} /> {active.wikipedia.title}
                      </a>
                    </div>
                    <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7 }}>{active.wikipedia.extract.slice(0, 900)}…</p>
                  </div>
                )}

                {active.wikidata && !active.wikidata.error && Object.keys(active.wikidata.facts || {}).length > 0 && (
                  <div style={{ background: "#0f1117", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                      <span style={{ color: "#a78bfa", fontWeight: 600, fontSize: 13 }}>{t("researchWikidata")}</span>
                      <a href={active.wikidata.url} target="_blank" rel="noopener noreferrer" style={{ color: "#475569", fontSize: 11, display: "flex", alignItems: "center", gap: 3 }}>
                        <ExternalLink size={10} /> {active.wikidata.entity_id}
                      </a>
                    </div>
                    <p style={{ color: "#64748b", fontSize: 12, marginBottom: 10 }}>{active.wikidata.description}</p>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
                      {Object.entries(active.wikidata.facts || {}).map(([k, v]) => (
                        <div key={k} style={{ background: "#131620", borderRadius: 8, padding: "8px 12px" }}>
                          <p style={{ color: "#475569", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 3 }}>
                            {k.replace(/_/g, " ")}
                          </p>
                          <p style={{ color: "#e2e8f0", fontSize: 13, fontWeight: 600 }}>{String(v).slice(0, 80)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {active.ddg && !active.ddg.error && (active.ddg.abstract || active.ddg.answer) && (
                  <div style={{ background: "#0f1117", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ color: "#f59e0b", fontWeight: 600, fontSize: 13 }}>{t("researchDDG")}</span>
                      {active.ddg.url && (
                        <a href={active.ddg.url} target="_blank" rel="noopener noreferrer" style={{ color: "#475569", fontSize: 11, display: "flex", alignItems: "center", gap: 3 }}>
                          <ExternalLink size={10} /> {active.ddg.source}
                        </a>
                      )}
                    </div>
                    {active.ddg.answer && (
                      <p style={{ color: "#4ade80", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{active.ddg.answer}</p>
                    )}
                    {active.ddg.abstract && (
                      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7 }}>{active.ddg.abstract.slice(0, 600)}</p>
                    )}
                    {active.ddg.infobox && active.ddg.infobox.length > 0 && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                        {active.ddg.infobox.slice(0, 8).map((row, i) => (
                          <div key={i} style={{ background: "#131620", borderRadius: 8, padding: "6px 10px" }}>
                            <p style={{ color: "#475569", fontSize: 10 }}>{row.label}</p>
                            <p style={{ color: "#cbd5e1", fontSize: 12, fontWeight: 600 }}>{row.value}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {active.wikipedia_ja?.extract && (
                  <div style={{ background: "#0f1117", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ color: "#fb923c", fontWeight: 600, fontSize: 13 }}>{t("researchWikiJA")}</span>
                      <a href={active.wikipedia_ja.url} target="_blank" rel="noopener noreferrer" style={{ color: "#475569", fontSize: 11, display: "flex", alignItems: "center", gap: 3 }}>
                        <ExternalLink size={10} /> {active.wikipedia_ja.title}
                      </a>
                    </div>
                    <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7 }}>{active.wikipedia_ja.extract.slice(0, 700)}…</p>
                  </div>
                )}

                {profiles.length === 0 && !active.wikipedia?.extract && !active.ddg?.abstract && !active.article && (
                  <p style={{ color: "#475569", fontSize: 13, textAlign: "center", padding: "20px 0" }}>
                    No data returned from sources. Try a different query.
                  </p>
                )}
              </div>
            )}

            {/* FACT CHECK */}
            {activeSection === "factcheck" && active.fact_check && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ background: "#0f1117", borderRadius: 10, padding: "16px 18px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                    <span style={{ color: "#e2e8f0", fontWeight: 700, fontSize: 15 }}>{t("researchAgreement")}</span>
                    <span style={{ color: SCORE_COLOR(active.fact_check.agreement_score), fontSize: 20, fontWeight: 800 }}>
                      {active.fact_check.agreement_score}%
                    </span>
                  </div>
                  <div style={{ height: 8, background: "#1e2235", borderRadius: 4, overflow: "hidden", marginBottom: 10 }}>
                    <div style={{
                      height: "100%", borderRadius: 4, transition: "width 0.6s",
                      width: `${active.fact_check.agreement_score}%`,
                      background: `linear-gradient(90deg, ${SCORE_COLOR(active.fact_check.agreement_score)}, ${SCORE_COLOR(active.fact_check.agreement_score)}99)`,
                    }} />
                  </div>
                  <p style={{ color: "#475569", fontSize: 12, lineHeight: 1.6 }}>{active.fact_check.methodology}</p>
                  <p style={{ color: "#334155", fontSize: 11, marginTop: 6 }}>
                    Sources checked: {active.fact_check.sources_checked.join(", ")}
                  </p>
                </div>

                {active.fact_check.confirmed_facts.length > 0 && (
                  <div>
                    <p style={{ color: "#4ade80", fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
                      {t("researchConfirmed")}
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {active.fact_check.confirmed_facts.map((f, i) => (
                        <div key={i} style={{ background: "#0a0d14", border: "1px solid #4ade8020", borderLeft: "3px solid #4ade80", borderRadius: 8, padding: "10px 14px" }}>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                            <CheckCircle size={14} style={{ color: "#4ade80", flexShrink: 0, marginTop: 2 }} />
                            <div style={{ flex: 1 }}>
                              <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.5 }}>{f.claim}</p>
                              <div style={{ display: "flex", gap: 6, marginTop: 5, flexWrap: "wrap" }}>
                                {f.confirmed_by.map((src, j) => (
                                  <span key={j} style={{ fontSize: 10, color: "#4ade80", background: "#4ade8015", borderRadius: 8, padding: "1px 7px" }}>
                                    {src}
                                  </span>
                                ))}
                                <span style={{ fontSize: 10, color: "#64748b", marginLeft: "auto" }}>{f.confidence}% confidence</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {active.fact_check.single_source_facts.length > 0 && (
                  <div>
                    <p style={{ color: "#facc15", fontSize: 12, fontWeight: 700, marginBottom: 8 }}>
                      {t("researchSingle")}
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {active.fact_check.single_source_facts.map((f, i) => (
                        <div key={i} style={{ background: "#0a0d14", border: "1px solid #facc1520", borderLeft: "3px solid #facc15", borderRadius: 8, padding: "10px 14px" }}>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                            <AlertTriangle size={14} style={{ color: "#facc15", flexShrink: 0, marginTop: 2 }} />
                            <div style={{ flex: 1 }}>
                              <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.5 }}>{f.claim}</p>
                              <div style={{ display: "flex", gap: 6, marginTop: 5, alignItems: "center" }}>
                                <a href={f.source_url} target="_blank" rel="noopener noreferrer"
                                  style={{ fontSize: 10, color: "#facc15", background: "#facc1515", borderRadius: 8, padding: "1px 7px", textDecoration: "none", display: "flex", alignItems: "center", gap: 3 }}>
                                  <ExternalLink size={9} /> {f.source}
                                </a>
                                <span style={{ fontSize: 10, color: "#475569" }}>{f.note}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {active.fact_check.confirmed_facts.length === 0 && active.fact_check.single_source_facts.length === 0 && (
                  <p style={{ color: "#475569", fontSize: 13, padding: "20px 0", textAlign: "center" }}>
                    {t("researchNoFacts")}
                  </p>
                )}
              </div>
            )}

            {/* NEWS MENTIONS */}
            {activeSection === "news" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {!active.news_mentions || active.news_mentions.length === 0 ? (
                  <p style={{ color: "#475569", fontSize: 13, padding: "20px 0", textAlign: "center" }}>
                    {t("researchNoNews")}
                  </p>
                ) : (
                  active.news_mentions.map((a) => (
                    <div key={a.id} style={{ background: "#0f1117", border: "1px solid #1e2235", borderRadius: 8, padding: "10px 14px" }}>
                      <a href={a.link} target="_blank" rel="noopener noreferrer"
                        style={{ color: "#cbd5e1", fontSize: 13, textDecoration: "none", lineHeight: 1.5, display: "block", marginBottom: 5 }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "#cbd5e1")}
                      >
                        {a.title}
                      </a>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        {(a.source_url || a.link) && (
                          <a href={a.source_url || a.link} target="_blank" rel="noopener noreferrer"
                            style={{ color: "#475569", fontSize: 11, textDecoration: "none", display: "flex", alignItems: "center", gap: 3 }}
                            onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                            onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
                          >
                            <ExternalLink size={10} /> {a.source_name || a.publisher}
                          </a>
                        )}
                        <span style={{ color: "#334155", fontSize: 11 }}>{a.published?.slice(0, 16)} UTC</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* SEC FILINGS */}
            {activeSection === "sec" && active.sec_edgar && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ background: "#0f1117", borderRadius: 8, padding: "10px 14px", marginBottom: 4 }}>
                  <p style={{ color: "#64748b", fontSize: 12 }}>
                    Source: SEC EDGAR — US Government mandated public disclosure.
                    13F-HR = Quarterly holdings report (≥$100M AUM).
                    SC 13G/13D = 5%+ ownership disclosure.
                  </p>
                  {active.sec_edgar.total_hits !== undefined && (
                    <p style={{ color: "#475569", fontSize: 11, marginTop: 4 }}>
                      {active.sec_edgar.total_hits} total matching filings found
                    </p>
                  )}
                  <a href="https://www.sec.gov/cgi-bin/browse-edgar" target="_blank" rel="noopener noreferrer"
                    style={{ color: "#6366f1", fontSize: 12, textDecoration: "none", display: "flex", alignItems: "center", gap: 4, marginTop: 6 }}>
                    <ExternalLink size={11} /> Search SEC EDGAR directly
                  </a>
                </div>
                {active.sec_edgar.filings?.length === 0 ? (
                  <p style={{ color: "#475569", fontSize: 13, padding: "12px 0" }}>{t("researchNoSEC")}</p>
                ) : (
                  active.sec_edgar.filings?.map((f, i) => (
                    <div key={i} style={{ background: "#0f1117", border: "1px solid #1e2235", borderRadius: 8, padding: "10px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ color: "#818cf8", fontWeight: 700, fontSize: 13, minWidth: 70 }}>{f.form_type}</span>
                      <span style={{ color: "#94a3b8", fontSize: 13, flex: 1 }}>{f.entity_name}</span>
                      <span style={{ color: "#475569", fontSize: 12 }}>{f.filed}</span>
                      <a href={f.url} target="_blank" rel="noopener noreferrer"
                        style={{ color: "#6366f1", fontSize: 12, textDecoration: "none", display: "flex", alignItems: "center", gap: 3 }}>
                        <ExternalLink size={11} /> EDGAR
                      </a>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* SOURCES */}
            {activeSection === "sources" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <p style={{ color: "#475569", fontSize: 12, lineHeight: 1.6 }}>
                  {t("researchSourcesNote")}
                </p>
                {(active.source_registry || []).map((src, i) => (
                  <div key={i} style={{ background: "#0f1117", border: "1px solid #1e2235", borderRadius: 8, padding: "10px 14px", display: "flex", alignItems: "center", gap: 12 }}>
                    <a href={src.url} target="_blank" rel="noopener noreferrer"
                      style={{ color: "#818cf8", fontWeight: 600, fontSize: 14, textDecoration: "none", minWidth: 150 }}
                      onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                      onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                    >
                      {src.name}
                    </a>
                    <ExternalLink size={11} style={{ color: "#334155" }} />
                    <div style={{ display: "flex", gap: 6, marginLeft: 4 }}>
                      {src.free && <span style={{ fontSize: 10, color: "#4ade80", background: "#4ade8015", border: "1px solid #4ade8030", borderRadius: 8, padding: "2px 7px" }}>Free</span>}
                      {!src.key_required && <span style={{ fontSize: 10, color: "#60a5fa", background: "#60a5fa15", border: "1px solid #60a5fa30", borderRadius: 8, padding: "2px 7px" }}>No API Key</span>}
                    </div>
                    <a href={src.url} target="_blank" rel="noopener noreferrer"
                      style={{ color: "#475569", fontSize: 12, textDecoration: "none", marginLeft: "auto" }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = "#818cf8")}
                      onMouseLeave={(e) => (e.currentTarget.style.color = "#475569")}
                    >
                      {src.url}
                    </a>
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform:rotate(0deg) } to { transform:rotate(360deg) } }`}</style>
    </div>
  );
}
