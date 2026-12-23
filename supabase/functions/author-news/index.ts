// Recent books coverage of an author, from the Guardian's free content service.
// It runs on Supabase so the Guardian key stays private. Add the key in Supabase under
// Edge Functions > Secrets, named GUARDIAN_API_KEY. Without it, this answers "not set up"
// and the site shows only its link to Google News.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type",
  "Content-Type": "application/json",
};
// The site's publishable key. It is public, and only keeps out callers that aren't the site at all.
const SITE_KEY = "sb_publishable_WZmxwII3RN71nvluVnXPNA_pzi6_r1F";
const HOURS = 6;
const kept = new Map<string, { until: number; articles: unknown[] }>();

const reply = (body: unknown, status = 200, cache = false) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Cache-Control": cache ? `public, max-age=${HOURS * 3600}` : "no-store" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "GET") return reply({ error: "Use GET" }, 405);
  if (req.headers.get("apikey") !== SITE_KEY) return reply({ error: "Not allowed" }, 401);
  const name = (new URL(req.url).searchParams.get("name") ?? "").replace(/["\\]/g, " ").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 100) return reply({ error: "Give an author's name" }, 400);

  const key = Deno.env.get("GUARDIAN_API_KEY");
  if (!key) return reply({ ready: false, articles: [] });

  const hit = kept.get(name.toLowerCase());
  if (hit && hit.until > Date.now()) return reply({ ready: true, articles: hit.articles }, 200, true);

  const from = new Date(Date.now() - 548 * 864e5).toISOString().slice(0, 10); // about 18 months
  const q = new URLSearchParams({
    q: `"${name}"`, "query-fields": "headline,standfirst,trailText", section: "books",
    "order-by": "newest", "from-date": from, "page-size": "6", "api-key": key,
  });
  try {
    const res = await fetch(`https://content.guardianapis.com/search?${q}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Guardian answered ${res.status}`);
    const data = await res.json();
    const articles = (data.response?.results ?? [])
      .filter((r: { webUrl?: string }) => r.webUrl?.startsWith("https://www.theguardian.com/"))
      .map((r: { webTitle: string; webUrl: string; webPublicationDate: string }) => ({
        title: r.webTitle, url: r.webUrl, date: String(r.webPublicationDate).slice(0, 10),
      }));
    if (kept.size > 500) kept.clear();
    kept.set(name.toLowerCase(), { until: Date.now() + HOURS * 36e5, articles });
    return reply({ ready: true, articles }, 200, true);
  } catch (e) {
    console.error("author-news:", (e as Error).message);
    return reply({ error: "News isn't available right now" }, 502);
  }
});
