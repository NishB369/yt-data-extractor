import { NextRequest, NextResponse } from "next/server";

// YouTube's undocumented autocomplete endpoint. Returns what people actually
// search on YouTube, sorted by frequency. No API key needed.
const SUGGEST_URL = "https://suggestqueries.google.com/complete/search";

export async function POST(req: NextRequest) {
  let body: { query?: string; lang?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const q = (body.query || "").trim();
  if (!q) return NextResponse.json({ error: "query is required" }, { status: 400 });

  const url = new URL(SUGGEST_URL);
  url.searchParams.set("client", "firefox"); // gives clean JSON: ["query", ["sug1", "sug2", ...]]
  url.searchParams.set("ds", "yt");           // YouTube data source
  url.searchParams.set("q", q);
  if (body.lang) url.searchParams.set("hl", body.lang);

  try {
    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) return NextResponse.json({ error: `suggest endpoint returned ${res.status}` }, { status: res.status });
    const data = await res.json();
    // Shape: [query, [suggestion, suggestion, ...]]
    const suggestions: string[] = Array.isArray(data?.[1]) ? data[1] : [];
    return NextResponse.json({ query: q, count: suggestions.length, suggestions });
  } catch (e) {
    return NextResponse.json({ error: "fetch failed", details: String(e) }, { status: 500 });
  }
}
