"use client";

import { useState } from "react";

type Comment = { author: string; text: string; likes: number; published_at: string; reply_count: number };
type Result = {
  video_id: string;
  url: string;
  title: string;
  channel: string;
  description: string;
  published_at: string;
  duration_seconds: number;
  thumbnail: string;
  tags: string[];
  view_count: number;
  like_count: number;
  comment_count: number;
  language: string | null;
  comments: Comment[];
  transcript: {
    available: boolean;
    word_count: number;
    full_text: string | null;
  };
};

function fmt(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}

function fmtDur(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

type SearchResult = {
  video_id: string;
  url: string;
  title: string;
  channel: string;
  channel_id: string;
  description: string;
  published_at: string;
  thumbnail: string;
  thumbnail_high: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  duration_seconds: number;
};

type Mode = "extract" | "search" | "suggest";

export default function Home() {
  const [mode, setMode] = useState<Mode>("extract");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [suggestSeed, setSuggestSeed] = useState("");
  const [searchDays, setSearchDays] = useState<number>(0); // 0 = any time
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"overview" | "transcript" | "comments" | "json">("overview");
  const [copied, setCopied] = useState(false);

  async function extract(urlOverride?: string) {
    const target = (urlOverride ?? url).trim();
    if (!target) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Something went wrong"); return; }
      setResult(data);
      setActiveTab("overview");
      setMode("extract");
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  async function suggest(seedOverride?: string) {
    const seed = (seedOverride ?? url).trim();
    if (!seed) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: seed }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Suggest failed"); return; }
      setSuggestSeed(data.query);
      setSuggestions(data.suggestions);
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  async function runSearch(query: string) {
    setError("");
    setLoading(true);
    try {
      const payload: { query: string; max: number; days?: number } = { query, max: 10 };
      if (searchDays > 0) payload.days = searchDays;
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Search failed"); return; }
      setSearchQuery(data.query);
      setSearchResults(data.results);
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
    }
  }

  async function runSearchFromSuggestion(s: string) {
    setUrl(s);
    setMode("search");
    await runSearch(s);
  }

  async function search() {
    if (!url.trim()) return;
    await runSearch(url.trim());
  }

  function viewsPerDay(views: number, publishedAt: string): number {
    if (!publishedAt) return 0;
    const days = Math.max(1, Math.floor((Date.now() - new Date(publishedAt).getTime()) / (1000 * 60 * 60 * 24)));
    return Math.round(views / days);
  }

  function submit() {
    if (mode === "search") return search();
    if (mode === "suggest") return suggest();
    return extract();
  }

  function copyJson() {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const tabs = ["overview", "transcript", "comments", "json"] as const;

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-[#e8e8e8]" style={{ fontFamily: "system-ui, sans-serif" }}>
      <nav className="border-b border-white/5 px-8 py-4 flex items-center justify-between">
        <div className="font-mono text-xs tracking-[3px] text-[#555] uppercase">YT Data Extractor</div>
        <div className="font-mono text-xs text-[#333] border border-white/5 px-3 py-1 rounded">
          metadata · transcript · comments
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-16">
        {((mode === "extract" && !result) || (mode === "search" && !searchResults) || (mode === "suggest" && !suggestions)) && (
          <div className="text-center mb-10">
            <div className="text-5xl font-light text-white mb-3 tracking-tight">YouTube Data Tools</div>
            <p className="text-[#555] text-sm">
              {mode === "extract" && "Paste a YouTube URL — get metadata, transcript and comments"}
              {mode === "search" && "Search by keyword — see top 10 results side by side (thumbnails, titles, views)"}
              {mode === "suggest" && "Type a seed — see what people actually search on YouTube (autocomplete frequency)"}
            </p>
          </div>
        )}

        <div className="flex gap-2 mb-4 justify-center">
          {(["suggest", "search", "extract"] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(""); }}
              className={`px-4 py-2 text-xs font-mono uppercase tracking-wider rounded-md border transition-colors cursor-pointer ${
                mode === m
                  ? "border-[#7c6aff]/60 bg-[#7c6aff]/10 text-[#a78bfa]"
                  : "border-white/5 text-[#555] hover:text-[#888] hover:border-white/10"
              }`}
            >
              {m === "extract" && "Extract URL"}
              {m === "search" && "Search Keyword"}
              {m === "suggest" && "Suggest Keywords"}
            </button>
          ))}
        </div>

        <div className={`flex gap-3 ${(mode === "extract" && result) || (mode === "search" && searchResults) || (mode === "suggest" && suggestions) ? "mb-8" : "mb-4"}`}>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder={
              mode === "extract" ? "https://youtube.com/watch?v=..."
              : mode === "search" ? "doctor faustus summary in hindi"
              : "doctor faustus"
            }
            className="flex-1 bg-[#111] border border-white/[0.08] text-[#e8e8e8] px-4 py-3 rounded-lg text-sm outline-none focus:border-[#7c6aff]/60 placeholder:text-[#444] transition-colors"
          />
          <button
            onClick={submit}
            disabled={loading}
            className="bg-[#7c6aff] hover:bg-[#6a58e8] disabled:opacity-40 text-white px-6 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            {loading ? (mode === "extract" ? "Extracting..." : mode === "search" ? "Searching..." : "Loading...")
              : (mode === "extract" ? "Extract" : mode === "search" ? "Search" : "Suggest")}
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-lg text-sm mb-6">
            {error}
          </div>
        )}

        {loading && (
          <div className="text-center py-20 text-[#444] text-sm">
            <div className="inline-block w-5 h-5 border-2 border-white/10 border-t-[#7c6aff] rounded-full animate-spin mb-4" />
            <div>{mode === "extract" ? "Fetching metadata, transcript and comments..." : "Searching YouTube..."}</div>
          </div>
        )}

        {mode === "search" && (
          <div className="mb-3 flex items-center gap-3 justify-end">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#555]">Upload date</span>
            <select
              value={searchDays}
              onChange={(e) => setSearchDays(Number(e.target.value))}
              className="bg-[#111] border border-white/10 text-[#ccc] text-xs px-2 py-1.5 rounded outline-none focus:border-[#7c6aff]/60 cursor-pointer"
            >
              <option value={0}>Any time</option>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 3 months</option>
              <option value={180}>Last 6 months</option>
              <option value={365}>Last year</option>
            </select>
            <button
              onClick={() => searchQuery && runSearch(searchQuery)}
              disabled={!searchQuery || loading}
              className="text-[10px] font-mono uppercase tracking-wider text-[#7c6aff] hover:text-[#a78bfa] disabled:text-[#444] cursor-pointer"
            >
              Re-run
            </button>
          </div>
        )}

        {mode === "search" && searchResults && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs font-mono text-[#555] uppercase tracking-wider">
                {searchResults.length} results for &quot;{searchQuery}&quot;{searchDays > 0 ? ` · ≤${searchDays}d old` : ""}
              </div>
            </div>
            <div className="bg-[#0d0d0d] border border-white/5 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/5 text-[10px] font-mono uppercase tracking-wider text-[#555]">
                    <th className="text-left px-3 py-2 w-8">#</th>
                    <th className="text-left px-3 py-2 w-[120px]">Thumb</th>
                    <th className="text-left px-3 py-2">Title / Channel</th>
                    <th className="text-right px-3 py-2 w-20">Views</th>
                    <th className="text-right px-3 py-2 w-20" title="Views per day since publish — freshness signal">Vel/day</th>
                    <th className="text-right px-3 py-2 w-20">Likes</th>
                    <th className="text-right px-3 py-2 w-20">Comments</th>
                    <th className="text-right px-3 py-2 w-20">Duration</th>
                    <th className="text-right px-3 py-2 w-24">Published</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map((r, idx) => (
                    <tr
                      key={r.video_id}
                      onClick={() => extract(r.url)}
                      className="border-b border-white/5 hover:bg-[#161616] cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-3 text-[#555] font-mono text-xs align-middle">{idx + 1}</td>
                      <td className="px-3 py-3 align-middle">
                        {r.thumbnail_high && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.thumbnail_high} alt="" className="w-[110px] aspect-video object-cover rounded" />
                        )}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <div
                          className="text-[#e8e8e8] text-sm leading-snug mb-1"
                          style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                        >
                          {r.title}
                        </div>
                        <div className="text-xs text-[#666]">{r.channel}</div>
                      </td>
                      <td className="px-3 py-3 align-middle text-right font-mono text-xs text-[#ccc] tabular-nums">{fmt(r.view_count)}</td>
                      <td className="px-3 py-3 align-middle text-right font-mono text-xs text-[#a78bfa] tabular-nums">{fmt(viewsPerDay(r.view_count, r.published_at))}</td>
                      <td className="px-3 py-3 align-middle text-right font-mono text-xs text-[#999] tabular-nums">{fmt(r.like_count)}</td>
                      <td className="px-3 py-3 align-middle text-right font-mono text-xs text-[#999] tabular-nums">{fmt(r.comment_count)}</td>
                      <td className="px-3 py-3 align-middle text-right font-mono text-xs text-[#999] tabular-nums">{fmtDur(r.duration_seconds)}</td>
                      <td className="px-3 py-3 align-middle text-right font-mono text-xs text-[#666] tabular-nums">{r.published_at?.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {searchResults.length > 0 && (
              <p className="text-center mt-4 text-[10px] font-mono text-[#444]">
                Click any row to extract full metadata + transcript
              </p>
            )}
          </div>
        )}

        {mode === "suggest" && suggestions && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs font-mono text-[#555] uppercase tracking-wider">
                {suggestions.length} suggestions from YouTube for &quot;{suggestSeed}&quot;
              </div>
            </div>
            <div className="bg-[#0d0d0d] border border-white/5 rounded-lg overflow-hidden">
              {suggestions.map((s, i) => (
                <button
                  key={s + i}
                  onClick={() => runSearchFromSuggestion(s)}
                  className="w-full text-left flex items-center gap-4 px-4 py-3 border-b border-white/5 last:border-b-0 hover:bg-[#161616] cursor-pointer transition-colors group"
                >
                  <span className="text-[#555] font-mono text-xs tabular-nums w-6">{i + 1}</span>
                  <span className="text-[#e8e8e8] text-sm flex-1 group-hover:text-[#a78bfa] transition-colors">{s}</span>
                  <span className="text-[#444] text-[10px] font-mono uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity">
                    Search →
                  </span>
                </button>
              ))}
            </div>
            <p className="text-center mt-4 text-[10px] font-mono text-[#444]">
              Click any suggestion → runs Search Keyword on it
            </p>
          </div>
        )}

        {mode === "extract" && result && (
          <div>
            {/* Video card */}
            <div className="flex gap-5 mb-6 p-5 bg-[#111] border border-white/5 rounded-xl">
              {result.thumbnail && (
                <img src={result.thumbnail} alt="" className="w-36 rounded-lg object-cover flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-white text-base leading-snug mb-1" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {result.title}
                </div>
                <div className="text-[#666] text-sm mb-3">{result.channel}</div>
                <div className="flex flex-wrap gap-3 text-xs text-[#555] font-mono">
                  <span>👁 {fmt(result.view_count)}</span>
                  <span>👍 {fmt(result.like_count)}</span>
                  <span>💬 {fmt(result.comment_count)}</span>
                  <span>⏱ {fmtDur(result.duration_seconds)}</span>
                  {result.language && <span>🌐 {result.language}</span>}
                  <span>📅 {result.published_at?.slice(0, 10)}</span>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mb-6 border-b border-white/5">
              {tabs.map((t) => (
                <button
                  key={t}
                  onClick={() => setActiveTab(t)}
                  className={`px-4 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors border-b-2 -mb-px cursor-pointer ${
                    activeTab === t ? "border-[#7c6aff] text-[#a78bfa]" : "border-transparent text-[#555] hover:text-[#888]"
                  }`}
                >
                  {t}
                  {t === "comments" && ` (${result.comments.length})`}
                  {t === "transcript" && (result.transcript.available ? ` (${fmt(result.transcript.word_count)} words)` : " (none)")}
                </button>
              ))}
              <button
                onClick={copyJson}
                className="ml-auto px-4 py-2.5 text-xs font-mono text-[#555] hover:text-[#7c6aff] transition-colors cursor-pointer"
              >
                {copied ? "✓ Copied" : "Copy JSON"}
              </button>
            </div>

            {/* Overview */}
            {activeTab === "overview" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["Video ID", result.video_id],
                    ["Channel", result.channel],
                    ["Views", fmt(result.view_count)],
                    ["Likes", fmt(result.like_count)],
                    ["Comments", fmt(result.comment_count)],
                    ["Duration", fmtDur(result.duration_seconds)],
                    ["Language", result.language || "—"],
                    ["Published", result.published_at?.slice(0, 10)],
                    ["Transcript", result.transcript.available ? `✓ ${fmt(result.transcript.word_count)} words` : "✗ Unavailable"],
                    ["Tags", result.tags.length ? result.tags.slice(0, 5).join(", ") : "—"],
                  ].map(([label, value]) => (
                    <div key={label as string} className="bg-[#111] border border-white/5 rounded-lg p-4">
                      <div className="text-[#555] text-xs font-mono uppercase tracking-wider mb-1">{label}</div>
                      <div className="text-sm text-[#ccc] truncate">{value}</div>
                    </div>
                  ))}
                </div>
                {result.description && (
                  <div className="bg-[#111] border border-white/5 rounded-lg p-4">
                    <div className="text-[#555] text-xs font-mono uppercase tracking-wider mb-2">Description</div>
                    <div className="text-sm text-[#999] leading-relaxed whitespace-pre-line" style={{ display: "-webkit-box", WebkitLineClamp: 8, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {result.description}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Transcript */}
            {activeTab === "transcript" && (
              result.transcript.available ? (
                <div className="bg-[#0d0d0d] border border-white/5 rounded-lg p-5">
                  <div className="text-xs font-mono text-[#555] uppercase tracking-wider mb-4">
                    Full Transcript — {fmt(result.transcript.word_count)} words
                  </div>
                  <div className="text-sm text-[#999] leading-loose max-h-[520px] overflow-y-auto whitespace-pre-wrap">
                    {result.transcript.full_text}
                  </div>
                </div>
              ) : (
                <div className="text-center py-16 text-[#444] text-sm">No transcript available for this video</div>
              )
            )}

            {/* Comments */}
            {activeTab === "comments" && (
              <div className="space-y-3">
                {result.comments.length === 0 ? (
                  <div className="text-center py-16 text-[#444] text-sm">No comments fetched</div>
                ) : result.comments.map((c, i) => (
                  <div key={i} className="bg-[#111] border border-white/5 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-[#888]">{c.author}</span>
                      <div className="flex gap-3 text-xs text-[#555] font-mono">
                        {c.likes > 0 && <span>👍 {fmt(c.likes)}</span>}
                        {c.reply_count > 0 && <span>↩ {c.reply_count}</span>}
                        <span>{c.published_at?.slice(0, 10)}</span>
                      </div>
                    </div>
                    <div className="text-sm text-[#999] leading-relaxed" dangerouslySetInnerHTML={{ __html: c.text }} />
                  </div>
                ))}
              </div>
            )}

            {/* Raw JSON */}
            {activeTab === "json" && (
              <div className="bg-[#0d0d0d] border border-white/5 rounded-lg p-5 max-h-[600px] overflow-auto">
                <pre className="text-xs text-[#7ec87e] leading-relaxed font-mono">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
