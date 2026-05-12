import { NextRequest, NextResponse } from "next/server";

const YT_API_KEY = process.env.YOUTUBE_API_KEY;
const YT_BASE = "https://www.googleapis.com/youtube/v3";

type SearchItem = {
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

function parseISODuration(d: string): number {
  const m = d.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (parseInt(m[1] || "0") * 3600
        + parseInt(m[2] || "0") * 60
        + parseInt(m[3] || "0"));
}

export async function POST(req: NextRequest) {
  if (!YT_API_KEY) {
    return NextResponse.json({ error: "YOUTUBE_API_KEY not set" }, { status: 500 });
  }

  let body: { query?: string; max?: number; relevance_language?: string; days?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }

  const q = (body.query || "").trim();
  if (!q) return NextResponse.json({ error: "query is required" }, { status: 400 });
  const max = Math.min(Math.max(body.max ?? 10, 1), 25);

  // Step 1 — keyword search (100 quota units)
  const searchUrl = new URL(`${YT_BASE}/search`);
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("q", q);
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("maxResults", String(max));
  searchUrl.searchParams.set("key", YT_API_KEY);
  searchUrl.searchParams.set("regionCode", "IN"); // Indian anonymous SERP — closest to what new students see
  if (body.relevance_language) searchUrl.searchParams.set("relevanceLanguage", body.relevance_language);
  if (body.days && body.days > 0) {
    const after = new Date(Date.now() - body.days * 24 * 60 * 60 * 1000).toISOString();
    searchUrl.searchParams.set("publishedAfter", after);
  }

  const sRes = await fetch(searchUrl.toString());
  const sData = await sRes.json();
  if (!sRes.ok) return NextResponse.json({ error: sData.error?.message || "search failed", details: sData }, { status: sRes.status });

  const ids: string[] = (sData.items || [])
    .map((it: { id?: { videoId?: string } }) => it.id?.videoId)
    .filter((x: string | undefined): x is string => Boolean(x));

  if (ids.length === 0) {
    return NextResponse.json({ query: q, count: 0, results: [] });
  }

  // Step 2 — one batched videos call for statistics + duration (1 quota unit)
  const vUrl = new URL(`${YT_BASE}/videos`);
  vUrl.searchParams.set("part", "snippet,statistics,contentDetails");
  vUrl.searchParams.set("id", ids.join(","));
  vUrl.searchParams.set("key", YT_API_KEY);

  const vRes = await fetch(vUrl.toString());
  const vData = await vRes.json();
  if (!vRes.ok) return NextResponse.json({ error: vData.error?.message || "videos lookup failed", details: vData }, { status: vRes.status });

  const byId: Record<string, SearchItem> = {};
  for (const it of vData.items || []) {
    const s = it.snippet;
    const st = it.statistics || {};
    byId[it.id] = {
      video_id: it.id,
      url: `https://www.youtube.com/watch?v=${it.id}`,
      title: s.title,
      channel: s.channelTitle,
      channel_id: s.channelId,
      description: s.description,
      published_at: s.publishedAt,
      thumbnail: s.thumbnails?.medium?.url || s.thumbnails?.default?.url || "",
      thumbnail_high: s.thumbnails?.maxres?.url || s.thumbnails?.high?.url || s.thumbnails?.medium?.url || "",
      view_count: parseInt(st.viewCount || "0"),
      like_count: parseInt(st.likeCount || "0"),
      comment_count: parseInt(st.commentCount || "0"),
      duration_seconds: parseISODuration(it.contentDetails?.duration || "PT0S"),
    };
  }

  // Preserve search order
  const results = ids.map((id) => byId[id]).filter(Boolean);

  return NextResponse.json({ query: q, count: results.length, results });
}
