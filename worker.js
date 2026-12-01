const ROUTE_PATHS = ["/route", "/go"];
const WS_ROUTE_PATH = "/ws-route";
const BOOKMARKS_COLLECTION = "bookmarks";
const FILTER_COLLECTION = "filter";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyArICB_5e6dYVaEXwoW-QRW308cGrbSxSk",
  authDomain: "resurrection-d1aa7.firebaseapp.com",
  projectId: "resurrection-d1aa7",
  storageBucket: "resurrection-d1aa7.firebasestorage.app",
  messagingSenderId: "735863506276",
  appId: "1:735863506276:ios:ded15b8acf2225f76e2671"
};

const ADMIN_EMAILS = [
  "mrbeastalt@outlook.com.au",
  "harrythesnacker@gmail.com"
];

const HARDCODED_BOOKMARKS = [
  {
    id: "hc_kesiwufunoru_pdf",
    title: "Kesiwufunoru PDF",
    url: "https://cdn.prod.website-files.com/66f4127dfa701cf1e7cea63e/6710aa44f56ded514705b4d5_kesiwufunoru.pdf",
    order: 1
  },
  {
    id: "hc_kickmx",
    title: "KickMX",
    url: "https://kickmx.com/",
    order: 2
  },
  {
    id: "hc_opus_2k",
    title: "Opus 2K",
    url: "https://genex.games/opus-2k",
    order: 3
  },
  {
    id: "hc_larpgpt",
    title: "LarpGPT",
    url: "https://larpgpt.com/",
    order: 4
  },
  {
    id: "hc_cork7",
    title: "Cork7",
    url: "https://cork7.com/",
    order: 5
  },
  {
    id: "hc_coolmathgames",
    title: "Coolmath Games",
    url: "https://www.coolmathgames.com/",
    order: 6
  },
  {
    id: "hc_jacksonhagen",
    title: "Jackson Hagen",
    url: "https://jacksonhagen.vercel.app",
    order: 7
  }
];

const HARDCODED_FILTER = {
  domains: [
    "pornhub.com",
    "xvideos.com",
    "xnxx.com",
    "redtube.com",
    "youporn.com",
    "onlyfans.com",
    "4chan.org"
  ],
  keywords: [
    "nsfw",
    "porn",
    "xxx",
    "hentai",
    "gore"
  ]
};

function parseTargetUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
  try {
    const parsed = new URL(candidate);
    if (!/^https?:$/i.test(parsed.protocol) || !parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseWsTargetUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^(wss?|https?):\/\//i.test(trimmed)
    ? trimmed.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:")
    : "wss://" + trimmed;
  try {
    const parsed = new URL(candidate);
    if (!/^wss?:$/i.test(parsed.protocol) || !parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

function makeRouteLink(targetHref) {
  return `/route?url=${encodeURIComponent(targetHref)}`;
}

function rerouteUrl(rawRef, baseUrl) {
  if (!rawRef || typeof rawRef !== "string") return rawRef;
  const trimmed = rawRef.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("/route?") ||
    trimmed.startsWith("/go?") ||
    trimmed.startsWith("/ws-route?")
  ) {
    return rawRef;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (/^wss?:$/i.test(resolved.protocol)) {
      return `/ws-route?url=${encodeURIComponent(resolved.toString())}`;
    }
    if (!/^https?:$/i.test(resolved.protocol)) return rawRef;
    return makeRouteLink(resolved.toString());
  } catch {
    return rawRef;
  }
}

function rewriteCss(css, baseUrl) {
  return String(css || "").replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (_, q, inner) => {
    return `url(${q}${rerouteUrl(inner, baseUrl)}${q})`;
  });
}

function rewriteHtml(html, baseUrl) {
  let out = String(html || "")
    .replace(/\s+(?:integrity|nonce)=["'][^"']*["']/gi, "")
    .replace(/<base\b[^>]*>/gi, "");

  out = out.replace(
    /(\s(?:href|src|poster|action|data-src)=)(["'])([^"']*)(\2)/gi,
    (_, prefix, quote, val, endQuote) => `${prefix}${quote}${rerouteUrl(val, baseUrl)}${endQuote}`
  );

  out = out.replace(/(\ssrcset=)(["'])([^"']*)(\2)/gi, (_, prefix, quote, val, endQuote) => {
    const mapped = val
      .split(",")
      .map((item) => {
        const parts = item.trim().split(/\s+/);
        if (!parts[0]) return item;
        parts[0] = rerouteUrl(parts[0], baseUrl);
        return parts.join(" ");
      })
      .join(", ");
    return `${prefix}${quote}${mapped}${endQuote}`;
  });

  out = out.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (full, cssBody) => {
    const open = full.slice(0, full.indexOf(">") + 1);
    return `${open}${rewriteCss(cssBody, baseUrl)}</style>`;
  });

  return out;
}

function fixContentType(pathname, upstreamCt) {
  const cleanCt = (upstreamCt || "").split(";")[0].trim().toLowerCase();
  const ext = ((pathname || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  if ((ext === "js" || ext === "mjs") && (!cleanCt || cleanCt === "text/plain" || cleanCt === "application/octet-stream")) {
    return "application/javascript; charset=utf-8";
  }
  if (ext === "css" && (!cleanCt || cleanCt === "text/plain")) {
    return "text/css; charset=utf-8";
  }
  if (ext === "wasm" && (!cleanCt || cleanCt === "application/octet-stream")) {
    return "application/wasm";
  }
  if (ext === "pdf" && (!cleanCt || cleanCt === "application/octet-stream")) {
    return "application/pdf";
  }
  return upstreamCt || "application/octet-stream";
}

async function firestoreListDocs(collectionName) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_CONFIG.projectId
    )}/databases/(default)/documents/${encodeURIComponent(
      collectionName
    )}?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.documents) ? data.documents : [];
  } catch {
    return [];
  }
}

async function fetchFilterRules() {
  const domains = [...HARDCODED_FILTER.domains];
  const keywords = [...HARDCODED_FILTER.keywords];
  const docs = await firestoreListDocs(FILTER_COLLECTION);

  for (const d of docs) {
    const f = d.fields || {};
    if (Array.isArray(f.domains?.arrayValue?.values)) {
      f.domains.arrayValue.values.forEach((v) => v.stringValue && domains.push(v.stringValue.trim().toLowerCase()));
    }
    if (Array.isArray(f.keywords?.arrayValue?.values)) {
      f.keywords.arrayValue.values.forEach((v) => v.stringValue && keywords.push(v.stringValue.trim().toLowerCase()));
    }
    const val = (f.value?.stringValue || "").trim().toLowerCase();
    const type = (f.type?.stringValue || "").toLowerCase();
    if (val) {
      if (type === "keyword" || type === "query" || type === "search") keywords.push(val);
      else if (type === "domain" || type === "website" || type === "url") domains.push(val);
      else {
        domains.push(val);
        keywords.push(val);
      }
    }
  }

  return {
    domains: [...new Set(domains.filter(Boolean))],
    keywords: [...new Set(keywords.filter(Boolean))]
  };
}

function checkBlocked(targetUrl, rawInput, rules) {
  const host = (targetUrl?.hostname || "").toLowerCase();
  const hay = `${targetUrl?.toString() || ""} ${rawInput || ""}`.toLowerCase();

  for (const rawDom of rules.domains) {
    const dom = rawDom.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].trim();
    if (!dom) continue;
    if (host === dom || host.endsWith("." + dom) || hay.includes(dom)) {
      return `Blocked by filter (domain: ${dom}).`;
    }
  }

  for (const kw of rules.keywords) {
    if (kw && hay.includes(kw)) {
      return `Blocked by filter (keyword: ${kw}).`;
    }
  }

  return null;
}

async function handleWebSocketReroute(request, wsTarget) {
  const upgradeHeader = request.headers.get("Upgrade") || "";
  if (upgradeHeader.toLowerCase() !== "websocket") {
    return new Response("Expected WebSocket upgrade.", { status: 426 });
  }

  const upstreamHttpUrl = new URL(wsTarget.toString());
  upstreamHttpUrl.protocol = wsTarget.protocol === "ws:" ? "http:" : "https:";

  const pair = new WebSocketPair();
  const [clientWs, serverWs] = Object.values(pair);
  serverWs.accept();

  const protocols = request.headers.get("Sec-WebSocket-Protocol");
  const upstreamHeaders = {
    Upgrade: "websocket",
    Connection: "Upgrade",
    Origin: `https://${wsTarget.hostname}`,
    "User-Agent":
      request.headers.get("User-Agent") ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  };
  if (protocols) upstreamHeaders["Sec-WebSocket-Protocol"] = protocols;

  let upstreamWs;
  try {
    const upRes = await fetch(upstreamHttpUrl.toString(), { headers: upstreamHeaders });
    upstreamWs = upRes.webSocket;
    if (!upstreamWs) {
      serverWs.close(1011, "Upstream WebSocket unavailable");
      return new Response(null, { status: 101, webSocket: clientWs });
    }
    upstreamWs.accept();
  } catch {
    serverWs.close(1011, "Upstream connection failed");
    return new Response(null, { status: 101, webSocket: clientWs });
  }

  serverWs.addEventListener("message", (event) => {
    try {
      upstreamWs.send(event.data);
    } catch {}
  });
  upstreamWs.addEventListener("message", (event) => {
    try {
      serverWs.send(event.data);
    } catch {}
  });
  serverWs.addEventListener("close", (event) => {
    try {
      upstreamWs.close(event.code || 1000, event.reason || "Closed");
    } catch {}
  });
  upstreamWs.addEventListener("close", (event) => {
    try {
      serverWs.close(event.code || 1000, event.reason || "Closed");
    } catch {}
  });

  return new Response(null, { status: 101, webSocket: clientWs });
}

async function rerouteRequest(request, targetUrl) {
  const headers = new Headers();
  for (const name of ["accept", "accept-language", "range", "if-none-match", "if-modified-since", "content-type"]) {
    const v = request.headers.get(name);
    if (v) headers.set(name, v);
  }
  headers.set("Host", targetUrl.host);
  headers.set("Referer", targetUrl.origin + "/");
  headers.set(
    "User-Agent",
    request.headers.get("User-Agent") ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  );

  const method = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())
    ? request.method.toUpperCase()
    : "GET";

  const init = {
    method,
    headers,
    redirect: "follow"
  };
  if (method !== "GET" && method !== "HEAD") {
    init.body = request.body;
  }

  let upstream;
  try {
    upstream = await fetch(targetUrl.toString(), init);
  } catch (err) {
    return new Response("Upstream fetch error: " + err.message, {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" }
    });
  }

  if (upstream.url) {
    try {
      targetUrl = new URL(upstream.url);
    } catch {}
  }

  const outHeaders = new Headers();
  for (const name of ["content-length", "content-range", "accept-ranges", "cache-control", "etag", "last-modified"]) {
    const v = upstream.headers.get(name);
    if (v) outHeaders.set(name, v);
  }
  outHeaders.delete("content-security-policy");
  outHeaders.delete("content-security-policy-report-only");
  outHeaders.delete("x-frame-options");
  outHeaders.delete("frame-options");
  outHeaders.delete("cross-origin-resource-policy");
  outHeaders.set("Access-Control-Allow-Origin", "*");

  const contentType = fixContentType(targetUrl.pathname, upstream.headers.get("Content-Type") || "");
  outHeaders.set("Content-Type", contentType);

  if (contentType.toLowerCase().includes("text/html")) {
    const html = await upstream.text();
    outHeaders.delete("Content-Length");
    return new Response(rewriteHtml(html, targetUrl), {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders
    });
  }

  if (contentType.toLowerCase().includes("text/css")) {
    const css = await upstream.text();
    outHeaders.delete("Content-Length");
    return new Response(rewriteCss(css, targetUrl), {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders
    });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders
  });
}

function resolveTargetFromReferer(request, url) {
  const refHeader = request.headers.get("Referer") || "";
  if (!refHeader) return null;
  try {
    const refUrl = new URL(refHeader);
    if (refUrl.origin !== url.origin) return null;
    const rawTarget = refUrl.searchParams.get("url") || refUrl.searchParams.get("target") || "";
    const parentTarget = parseTargetUrl(rawTarget);
    if (!parentTarget) return null;
    return new URL(url.pathname + url.search, parentTarget.origin);
  } catch {
    return null;
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const clientIp =
      request.headers.get("CF-Connecting-IP") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    if (url.pathname === "/" || url.pathname === "") {
      return new Response(getPortalHTML(clientIp), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      });
    }

    if (url.pathname === WS_ROUTE_PATH) {
      const explicitWs = url.searchParams.get("url") || url.searchParams.get("target") || "";
      const wsTarget = parseWsTargetUrl(explicitWs);
      if (!wsTarget) {
        return new Response("Invalid WebSocket target URL.", { status: 400 });
      }
      const rules = await fetchFilterRules();
      const blocked = checkBlocked(wsTarget, explicitWs, rules);
      if (blocked) {
        return new Response(blocked, { status: 403 });
      }
      return handleWebSocketReroute(request, wsTarget);
    }

    const explicitRaw = url.searchParams.get("url") || url.searchParams.get("target") || "";
    const targetUrl = ROUTE_PATHS.includes(url.pathname)
      ? parseTargetUrl(explicitRaw)
      : resolveTargetFromReferer(request, url);

    if (targetUrl) {
      const rules = await fetchFilterRules();
      const blocked = checkBlocked(targetUrl, explicitRaw || url.search, rules);
      if (blocked) {
        return new Response(blocked, {
          status: 403,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Access-Control-Allow-Origin": "*"
          }
        });
      }
      return rerouteRequest(request, targetUrl);
    }

    if (ROUTE_PATHS.includes(url.pathname)) {
      return new Response("Missing or invalid target URL.", {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    return new Response("Not found", { status: 404 });
  }
};

function getPortalHTML(clientIp) {
  const booksJson = JSON.stringify([
    { id: "genesis", name: "Genesis", chapters: 50 },
    { id: "exodus", name: "Exodus", chapters: 40 },
    { id: "leviticus", name: "Leviticus", chapters: 27 },
    { id: "numbers", name: "Numbers", chapters: 36 },
    { id: "deuteronomy", name: "Deuteronomy", chapters: 34 },
    { id: "joshua", name: "Joshua", chapters: 24 },
    { id: "judges", name: "Judges", chapters: 21 },
    { id: "ruth", name: "Ruth", chapters: 4 },
    { id: "1-samuel", name: "1 Samuel", chapters: 31 },
    { id: "2-samuel", name: "2 Samuel", chapters: 24 },
    { id: "1-kings", name: "1 Kings", chapters: 22 },
    { id: "2-kings", name: "2 Kings", chapters: 25 },
    { id: "1-chronicles", name: "1 Chronicles", chapters: 29 },
    { id: "2-chronicles", name: "2 Chronicles", chapters: 36 },
    { id: "ezra", name: "Ezra", chapters: 10 },
    { id: "nehemiah", name: "Nehemiah", chapters: 13 },
    { id: "esther", name: "Esther", chapters: 10 },
    { id: "job", name: "Job", chapters: 42 },
    { id: "psalms", name: "Psalms", chapters: 150 },
    { id: "proverbs", name: "Proverbs", chapters: 31 },
    { id: "ecclesiastes", name: "Ecclesiastes", chapters: 12 },
    { id: "song-of-solomon", name: "Song of Solomon", chapters: 8 },
    { id: "isaiah", name: "Isaiah", chapters: 66 },
    { id: "jeremiah", name: "Jeremiah", chapters: 52 },
    { id: "lamentations", name: "Lamentations", chapters: 5 },
    { id: "ezekiel", name: "Ezekiel", chapters: 48 },
    { id: "daniel", name: "Daniel", chapters: 12 },
    { id: "hosea", name: "Hosea", chapters: 14 },
    { id: "joel", name: "Joel", chapters: 3 },
    { id: "amos", name: "Amos", chapters: 9 },
    { id: "obadiah", name: "Obadiah", chapters: 1 },
    { id: "jonah", name: "Jonah", chapters: 4 },
    { id: "micah", name: "Micah", chapters: 7 },
    { id: "nahum", name: "Nahum", chapters: 3 },
    { id: "habakkuk", name: "Habakkuk", chapters: 3 },
    { id: "zephaniah", name: "Zephaniah", chapters: 3 },
    { id: "haggai", name: "Haggai", chapters: 2 },
    { id: "zechariah", name: "Zechariah", chapters: 14 },
    { id: "malachi", name: "Malachi", chapters: 4 },
    { id: "matthew", name: "Matthew", chapters: 28 },
    { id: "mark", name: "Mark", chapters: 16 },
    { id: "luke", name: "Luke", chapters: 24 },
    { id: "john", name: "John", chapters: 21 },
    { id: "acts", name: "Acts", chapters: 28 },
    { id: "romans", name: "Romans", chapters: 16 },
    { id: "1-corinthians", name: "1 Corinthians", chapters: 16 },
    { id: "2-corinthians", name: "2 Corinthians", chapters: 13 },
    { id: "galatians", name: "Galatians", chapters: 6 },
    { id: "ephesians", name: "Ephesians", chapters: 6 },
    { id: "philippians", name: "Philippians", chapters: 4 },
    { id: "colossians", name: "Colossians", chapters: 4 },
    { id: "1-thessalonians", name: "1 Thessalonians", chapters: 5 },
    { id: "2-thessalonians", name: "2 Thessalonians", chapters: 3 },
    { id: "1-timothy", name: "1 Timothy", chapters: 6 },
    { id: "2-timothy", name: "2 Timothy", chapters: 4 },
    { id: "titus", name: "Titus", chapters: 3 },
    { id: "philemon", name: "Philemon", chapters: 1 },
    { id: "hebrews", name: "Hebrews", chapters: 13 },
    { id: "james", name: "James", chapters: 5 },
    { id: "1-peter", name: "1 Peter", chapters: 5 },
    { id: "2-peter", name: "2 Peter", chapters: 3 },
    { id: "1-john", name: "1 John", chapters: 5 },
    { id: "2-john", name: "2 John", chapters: 1 },
    { id: "3-john", name: "3 John", chapters: 1 },
    { id: "jude", name: "Jude", chapters: 1 },
    { id: "revelation", name: "Revelation", chapters: 22 }
  ]);

  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />',
    "  <title>Online Bible</title>",
    "  <style>",
    "    :root { --bg: #0c0e13; --surface: #141821; --surface-2: #1c2230; --text: #eef1f6; --muted: #8c95aa; --accent: #e5b84b; --border: #272e3f; --danger: #ef4444; }",
    "    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }",
    '    body { margin: 0; min-height: 100dvh; font-family: Georgia, "Times New Roman", serif; background: var(--bg); color: var(--text); line-height: 1.75; }',
    "    #readerView.hidden { display: none; }",
    "    header { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.7rem; padding: 0.85rem 1.1rem; background: var(--surface); border-bottom: 1px solid var(--border); font-family: system-ui, -apple-system, sans-serif; }",
    "    .brand { font-size: 1.05rem; font-weight: 800; letter-spacing: 0.1em; color: var(--accent); }",
    "    .controls { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; width: 100%; }",
    "    select, input, button { min-height: 42px; background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 0.45rem 0.75rem; border-radius: 9px; font-size: 15px; }",
    "    select { flex: 1 1 120px; }",
    "    #filterInput { flex: 2 1 180px; }",
    "    select:focus, input:focus { outline: none; border-color: var(--accent); }",
    "    button { cursor: pointer; border-color: var(--accent); color: var(--accent); font-weight: 600; transition: background 0.15s; }",
    "    button:hover { background: rgba(229, 184, 75, 0.15); }",
    "    main { max-width: 760px; margin: 1.35rem auto; padding: 0 1rem calc(4.5rem + env(safe-area-inset-bottom)); }",
    "    .chapter-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding-bottom: 0.65rem; margin-bottom: 1rem; }",
    "    h1 { margin: 0; font-weight: 400; font-size: 1.6rem; }",
    "    .nav-btns { display: flex; gap: 0.45rem; font-family: system-ui, sans-serif; }",
    "    .nav-btns button { min-height: 38px; padding: 0.3rem 0.75rem; font-size: 14px; }",
    "    .verse { margin: 0.4rem 0; padding: 0.42rem 0.6rem; border-radius: 7px; cursor: pointer; }",
    "    .verse:hover { background: rgba(255, 255, 255, 0.04); }",
    "    .verse-num { font-family: system-ui, sans-serif; font-size: 0.75rem; font-weight: 700; color: var(--accent); vertical-align: super; margin-right: 0.4rem; user-select: none; }",
    "    #portalView { display: none; position: fixed; inset: 0; width: 100%; height: 100dvh; background: var(--bg); z-index: 50; flex-direction: column; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; }",
    "    #portalView.active { display: flex; }",
    "    #browserBar { position: sticky; top: 0; z-index: 30; flex-shrink: 0; display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; padding: 0.6rem 0.8rem; background: var(--surface); border-bottom: 1px solid var(--border); }",
    "    .nav-btn { min-height: 36px; padding: 0.3rem 0.65rem; font-size: 13px; border-radius: 8px; }",
    "    #addressBarInput { flex: 1 1 260px; min-height: 36px; padding: 0.35rem 0.75rem; font-size: 14px; }",
    "    #accountPill { font-size: 12px; font-weight: 600; color: var(--accent); background: var(--surface-2); border: 1px solid var(--border); padding: 0.3rem 0.65rem; border-radius: 999px; }",
    "    #bookmarksBar { position: sticky; top: 52px; z-index: 29; flex-shrink: 0; display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; padding: 0.45rem 0.8rem; background: #10131a; border-bottom: 1px solid var(--border); font-size: 12px; }",
    "    .bm-btn { min-height: 28px; padding: 0.2rem 0.65rem; font-size: 12px; border-radius: 999px; border-color: var(--border); color: var(--text); background: var(--surface); }",
    "    .bm-btn:hover { border-color: var(--accent); color: var(--accent); }",
    "    .gate-box { display: none; flex: 1; align-items: center; justify-content: center; padding: 1.25rem; background: radial-gradient(circle at top, #1b2232 0%, #0c0e13 72%); overflow-y: auto; }",
    "    .gate-box.active { display: flex; }",
    "    .gate-card { width: 100%; max-width: 470px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 1.5rem; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.65); }",
    "    .admin-card { width: 100%; max-width: 820px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 1.5rem; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.65); }",
    "    .admin-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; margin-top: 1rem; }",
    "    .admin-panel-box { background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 1rem; }",
    "    .admin-panel-box h3 { margin: 0 0 0.6rem; font-size: 1rem; color: var(--accent); }",
    "    .admin-list { max-height: 170px; overflow-y: auto; margin-top: 0.65rem; display: flex; flex-direction: column; gap: 0.35rem; font-size: 12px; }",
    "    .admin-item { display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; padding: 0.35rem 0.5rem; background: var(--surface-2); border-radius: 7px; }",
    "    .mini-btn { min-height: 28px; padding: 0.15rem 0.55rem; font-size: 12px; border-radius: 7px; }",
    "    .danger-btn { border-color: var(--danger); color: var(--danger); }",
    "    .gate-tag { display: inline-block; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); background: rgba(229, 184, 75, 0.14); border: 1px solid rgba(229, 184, 75, 0.35); padding: 0.22rem 0.6rem; border-radius: 999px; margin-bottom: 0.7rem; }",
    "    .gate-card h2, .admin-card h2 { margin: 0 0 0.5rem; font-size: 1.3rem; }",
    "    .gate-card p, .admin-card p { margin: 0 0 1rem; font-size: 0.9rem; color: var(--muted); line-height: 1.5; }",
    "    .gate-stack { display: flex; flex-direction: column; gap: 0.6rem; }",
    "    .gate-row { display: flex; gap: 0.6rem; flex-direction: column; }",
    "    .btn-primary { background: var(--accent); color: #0c0e13; border-color: var(--accent); }",
    "    .btn-secondary { background: transparent; color: var(--muted); border-color: var(--border); }",
    "    #proxyStage { display: none; flex: 1; width: 100%; height: 100%; overflow: auto; background: #0c0e13; }",
    "    #proxyStage.active { display: block; }",
    "    #proxyViewport { width: 100%; min-height: 100%; background: #0c0e13; color: #eef1f6; padding: 12px 16px 80px; }",
    "    #dock { position: fixed; bottom: calc(14px + env(safe-area-inset-bottom)); right: calc(14px + env(safe-area-inset-right)); z-index: 2147483647; display: flex; gap: 8px; flex-wrap: wrap; }",
    "    .dock-btn { min-height: 40px; padding: 0.45rem 0.9rem; border-radius: 999px; background: rgba(20, 24, 33, 0.94); border: 1px solid var(--accent); color: var(--accent); font-size: 13px; font-weight: 600; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5); }",
    "    .err-msg { color: var(--danger); font-size: 0.85rem; min-height: 1.1em; margin-top: 0.4rem; }",
    "    .info-msg { color: var(--accent); font-size: 0.85rem; min-height: 1.1em; margin-top: 0.4rem; }",
    "    #banScreen { display: none; position: fixed; inset: 0; z-index: 2147483647; background: rgba(12, 14, 19, 0.98); align-items: center; justify-content: center; padding: 1.25rem; font-family: system-ui, -apple-system, sans-serif; }",
    "    #banScreen.active { display: flex; }",
    "    .ban-card { width: 100%; max-width: 450px; background: var(--surface); border: 1px solid var(--danger); border-radius: 16px; padding: 1.5rem; }",
    "    .ban-card h2 { margin: 0 0 0.5rem; color: var(--danger); }",
    "    @media (min-width: 640px) {",
    "      header { padding: 0.9rem 1.75rem; }",
    "      .controls { width: auto; }",
    "      main { margin: 2.25rem auto; padding: 0 1.5rem 5rem; }",
    "      .gate-row { flex-direction: row-reverse; }",
    "      .gate-row button { flex: 1; }",
    "    }",
    "  </style>",
    "</head>",
    "<body>",
    '  <div id="banScreen" role="alertdialog" aria-modal="true">',
    '    <div class="ban-card">',
    "      <h2>Access Denied</h2>",
    "      <p>Your account or connection is restricted from using this portal.</p>",
    "    </div>",
    "  </div>",
    '  <div id="readerView">',
    "    <header>",
    '      <div class="brand">RESURRECTION</div>',
    '      <div class="controls">',
    '        <select id="bookSelect" aria-label="Book"></select>',
    '        <select id="chapterSelect" aria-label="Chapter"></select>',
    '        <input id="filterInput" type="search" placeholder="Filter verses..." aria-label="Filter verses" />',
    '        <button id="openAdminBtn" type="button">Admin</button>',
    "      </div>",
    "    </header>",
    "    <main>",
    '      <div class="chapter-header">',
    '        <h1 id="passageTitle">Genesis 1</h1>',
    '        <div class="nav-btns">',
    '          <button id="prevChap" type="button">&larr; Prev</button>',
    '          <button id="nextChap" type="button">Next &rarr;</button>',
    "        </div>",
    "      </div>",
    '      <div id="versesContainer">Loading scripture...</div>',
    "    </main>",
    "  </div>",
    '  <div id="portalView" aria-label="Resurrection Reverse Proxy">',
    '    <div id="browserBar">',
    '      <button id="backBtn" class="nav-btn" type="button">&larr;</button>',
    '      <button id="forwardBtn" class="nav-btn" type="button">&rarr;</button>',
    '      <button id="barReloadBtn" class="nav-btn" type="button">Reload</button>',
    '      <form id="addressForm" style="display:flex;flex:1 1 260px;gap:0.4rem;margin:0">',
    '        <input id="addressBarInput" type="text" placeholder="Search or enter URL to route..." aria-label="Search or enter URL" />',
    '        <button class="nav-btn" type="submit">Route</button>',
    "      </form>",
    '      <button id="barBibleBtn" class="nav-btn" type="button">Bible</button>',
    '      <button id="barAdminBtn" class="nav-btn" type="button">Admin</button>',
    '      <span id="accountPill">Guest</span>',
    "    </div>",
    '    <div id="bookmarksBar">',
    '      <span style="color:var(--muted)">Bookmarks:</span>',
    '      <div id="bookmarksContainer" style="display:flex;flex-wrap:wrap;gap:0.35rem">Loading bookmarks...</div>',
    "    </div>",
    '    <div id="signUpBox" class="gate-box">',
    '      <div class="gate-card">',
    '        <div class="gate-tag">Account Sign Up</div>',
    "        <h2>Create Your Account</h2>",
    "        <p>Enter your name, email address, and verification code to unlock proxy browsing.</p>",
    '        <form id="signUpForm" class="gate-stack">',
    '          <input id="accNameInput" type="text" maxlength="60" placeholder="Your Name" required />',
    '          <input id="accEmailInput" type="email" maxlength="120" placeholder="Your Email" required />',
    '          <div style="display:flex;gap:0.45rem">',
    '            <input id="accCodeInput" type="text" maxlength="24" placeholder="Verification Code" style="flex:1" required />',
    '            <button id="sendCodeBtn" type="button">Send Code</button>',
    "          </div>",
    '          <div class="gate-row">',
    '            <button id="verifySignUpBtn" class="btn-primary" type="submit">Complete Sign Up</button>',
    '            <button id="cancelSignUpBtn" class="btn-secondary" type="button">Back to Bible</button>',
    "          </div>",
    "        </form>",
    '        <div id="codeInfo" class="info-msg"></div>',
    '        <div id="signUpErr" class="err-msg"></div>',
    "      </div>",
    "    </div>",
    '    <div id="termsBox" class="gate-box">',
    '      <div class="gate-card">',
    '        <div class="gate-tag">Terms &amp; Access</div>',
    "        <h2>Accept Terms to Continue</h2>",
    "        <p>Filtered domains and keywords are blocked. Allowed traffic is fetched through the reverse proxy and rendered directly.</p>",
    '        <div class="gate-row">',
    '          <button id="acceptTermsBtn" class="btn-primary" type="button">Accept &amp; Open</button>',
    '          <button id="backToBibleFromTermsBtn" class="btn-secondary" type="button">Back to Bible</button>',
    "        </div>",
    "      </div>",
    "    </div>",
    '    <div id="adminLoginBox" class="gate-box">',
    '      <div class="gate-card">',
    '        <div class="gate-tag">Admin Auth</div>',
    "        <h2>Admin Sign In</h2>",
    "        <p>Sign in with your admin account in Firebase Authentication.</p>",
    '        <form id="adminLoginForm" class="gate-stack">',
    '          <input id="adminEmailInput" type="email" placeholder="Admin Email" required />',
    '          <input id="adminPasswordInput" type="password" placeholder="Admin Password" required />',
    '          <div class="gate-row">',
    '            <button class="btn-primary" type="submit">Sign In</button>',
    '            <button id="adminLoginBackBtn" class="btn-secondary" type="button">Back to Bible</button>',
    "          </div>",
    "        </form>",
    '        <div id="adminLoginErr" class="err-msg"></div>',
    "      </div>",
    "    </div>",
    '    <div id="adminDashboardBox" class="gate-box">',
    '      <div class="admin-card">',
    '        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem">',
    "          <div>",
    '            <div class="gate-tag">Admin Control Panel</div>',
    '            <h2 style="margin:0">Manage Users, Filter &amp; Bookmarks</h2>',
    "          </div>",
    '          <div style="display:flex;gap:0.45rem">',
    '            <button id="adminSignOutBtn" class="btn-secondary mini-btn" type="button">Sign Out</button>',
    '            <button id="adminCloseBtn" class="mini-btn" type="button">Back to Bible</button>',
    "          </div>",
    "        </div>",
    '        <div id="adminStatusMsg" class="info-msg"></div>',
    '        <div class="admin-grid">',
    '          <div class="admin-panel-box">',
    "            <h3>Ban Users</h3>",
    '            <form id="manualBanForm" class="gate-stack" style="gap:0.45rem">',
    '              <input id="banTargetInput" type="text" placeholder="Email or IP to ban" required />',
    '              <button class="mini-btn danger-btn" type="submit">Ban Target</button>',
    "            </form>",
    '            <div style="font-size:12px;color:var(--muted);margin-top:0.65rem">Registered Users:</div>',
    '            <div id="adminUsersList" class="admin-list">Loading users...</div>',
    '            <div style="font-size:12px;color:var(--muted);margin-top:0.65rem">Banned List:</div>',
    '            <div id="adminBannedList" class="admin-list">Loading bans...</div>',
    "          </div>",
    '          <div class="admin-panel-box">',
    "            <h3>Add Blocked Domain</h3>",
    '            <form id="addDomainForm" class="gate-stack" style="gap:0.45rem">',
    '              <input id="newDomainInput" type="text" placeholder="e.g. badsite.com" required />',
    '              <button class="mini-btn" type="submit">Add Domain</button>',
    "            </form>",
    '            <div style="font-size:12px;color:var(--muted);margin-top:0.65rem">Active Blocked Domains:</div>',
    '            <div id="adminDomainsList" class="admin-list">Loading domains...</div>',
    "          </div>",
    '          <div class="admin-panel-box">',
    "            <h3>Add Bookmark</h3>",
    '            <form id="addBookmarkForm" class="gate-stack" style="gap:0.45rem">',
    '              <input id="bmTitleInput" type="text" placeholder="Bookmark Title" required />',
    '              <input id="bmUrlInput" type="text" placeholder="https://example.com" required />',
    '              <input id="bmOrderInput" type="number" placeholder="Order (e.g. 1)" value="1" />',
    '              <button class="mini-btn" type="submit">Add Bookmark</button>',
    "            </form>",
    '            <div style="font-size:12px;color:var(--muted);margin-top:0.65rem">Saved Bookmarks:</div>',
    '            <div id="adminBookmarksList" class="admin-list">Loading bookmarks...</div>',
    "          </div>",
    "        </div>",
    "      </div>",
    "    </div>",
    '    <div id="proxyStage">',
    '      <div id="proxyViewport"></div>',
    "    </div>",
    '    <div id="dock">',
    '      <button id="dockBibleBtn" class="dock-btn" type="button">Bible</button>',
    '      <button id="dockReloadBtn" class="dock-btn" type="button">Reload</button>',
    '      <button id="dockFullscreenBtn" class="dock-btn" type="button">Fullscreen</button>',
    "    </div>",
    "  </div>",
    '  <script type="module">',
    '    import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";',
    '    import { getFirestore, doc, getDoc, setDoc, deleteDoc, updateDoc, arrayUnion, collection, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";',
    '    import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";',
    "    const FIREBASE_CONFIG = " + JSON.stringify(FIREBASE_CONFIG) + ";",
    "    const CLIENT_IP = " + JSON.stringify(clientIp) + ";",
    "    const HARDCODED_BOOKMARKS = " + JSON.stringify(HARDCODED_BOOKMARKS) + ";",
    "    const HARDCODED_FILTER = " + JSON.stringify(HARDCODED_FILTER) + ";",
    "    const ADMIN_EMAILS = " + JSON.stringify(ADMIN_EMAILS.map((e) => e.toLowerCase())) + ";",
    "    let db = null;",
    "    let auth = null;",
    "    try {",
    "      const app = initializeApp(FIREBASE_CONFIG);",
    "      db = getFirestore(app);",
    "      auth = getAuth(app);",
    "    } catch {}",
    '    const banScreen = document.getElementById("banScreen");',
    '    const readerView = document.getElementById("readerView");',
    '    const portalView = document.getElementById("portalView");',
    '    const signUpBox = document.getElementById("signUpBox");',
    '    const termsBox = document.getElementById("termsBox");',
    '    const adminLoginBox = document.getElementById("adminLoginBox");',
    '    const adminDashboardBox = document.getElementById("adminDashboardBox");',
    '    const proxyStage = document.getElementById("proxyStage");',
    '    const proxyViewport = document.getElementById("proxyViewport");',
    '    const signUpForm = document.getElementById("signUpForm");',
    '    const accNameInput = document.getElementById("accNameInput");',
    '    const accEmailInput = document.getElementById("accEmailInput");',
    '    const accCodeInput = document.getElementById("accCodeInput");',
    '    const sendCodeBtn = document.getElementById("sendCodeBtn");',
    '    const codeInfo = document.getElementById("codeInfo");',
    '    const signUpErr = document.getElementById("signUpErr");',
    '    const accountPill = document.getElementById("accountPill");',
    '    const bookmarksContainer = document.getElementById("bookmarksContainer");',
    '    const openAdminBtn = document.getElementById("openAdminBtn");',
    '    const barAdminBtn = document.getElementById("barAdminBtn");',
    '    const adminLoginForm = document.getElementById("adminLoginForm");',
    '    const adminEmailInput = document.getElementById("adminEmailInput");',
    '    const adminPasswordInput = document.getElementById("adminPasswordInput");',
    '    const adminLoginErr = document.getElementById("adminLoginErr");',
    '    const adminSignOutBtn = document.getElementById("adminSignOutBtn");',
    '    const adminStatusMsg = document.getElementById("adminStatusMsg");',
    '    const manualBanForm = document.getElementById("manualBanForm");',
    '    const banTargetInput = document.getElementById("banTargetInput");',
    '    const adminUsersList = document.getElementById("adminUsersList");',
    '    const adminBannedList = document.getElementById("adminBannedList");',
    '    const addDomainForm = document.getElementById("addDomainForm");',
    '    const newDomainInput = document.getElementById("newDomainInput");',
    '    const adminDomainsList = document.getElementById("adminDomainsList");',
    '    const addBookmarkForm = document.getElementById("addBookmarkForm");',
    '    const bmTitleInput = document.getElementById("bmTitleInput");',
    '    const bmUrlInput = document.getElementById("bmUrlInput");',
    '    const bmOrderInput = document.getElementById("bmOrderInput");',
    '    const adminBookmarksList = document.getElementById("adminBookmarksList");',
    "    let pendingCode = '';",
    "    let loadedBookmarks = [...HARDCODED_BOOKMARKS];",
    "    let activeFilter = { domains: [...HARDCODED_FILTER.domains], keywords: [...HARDCODED_FILTER.keywords] };",
    "    function docKeyFromEmail(email) {",
    "      return String(email || '').trim().toLowerCase().replace(/[^a-z0-9._@-]/g, '_');",
    "    }",
    "    function isAdminEmail(email) {",
    "      const clean = String(email || '').trim().toLowerCase();",
    "      return clean && ADMIN_EMAILS.includes(clean);",
    "    }",
    "    function isCurrentUserAdmin() {",
    "      const u = auth && auth.currentUser;",
    "      return Boolean(u && u.email && isAdminEmail(u.email));",
    "    }",
    "    async function checkBanned(email) {",
    "      if (!db) return false;",
    "      try {",
    "        if (CLIENT_IP && CLIENT_IP !== 'unknown') {",
    "          const ipSnap = await getDoc(doc(db, 'banned_users', CLIENT_IP));",
    "          if (ipSnap.exists()) return true;",
    "          const qIp = await getDocs(query(collection(db, 'banned_users'), where('ip', '==', CLIENT_IP)));",
    "          if (!qIp.empty) return true;",
    "        }",
    "        if (email) {",
    "          const cleanEmail = email.trim().toLowerCase();",
    "          const emSnap = await getDoc(doc(db, 'banned_users', docKeyFromEmail(cleanEmail)));",
    "          if (emSnap.exists()) return true;",
    "          const qEm = await getDocs(query(collection(db, 'banned_users'), where('email', '==', cleanEmail)));",
    "          if (!qEm.empty) return true;",
    "        }",
    "      } catch {}",
    "      return false;",
    "    }",
    "    function renderBookmarksBar(list) {",
    "      bookmarksContainer.innerHTML = '';",
    "      list.forEach((bm) => {",
    "        const btn = document.createElement('button');",
    "        btn.type = 'button';",
    "        btn.className = 'bm-btn';",
    "        btn.textContent = bm.title;",
    "        btn.addEventListener('click', () => {",
    "          if (typeof window.openPortalUrl === 'function') window.openPortalUrl(bm.url);",
    "        });",
    "        bookmarksContainer.appendChild(btn);",
    "      });",
    "    }",
    "    async function syncBookmarks() {",
    "      const mergedMap = new Map();",
    "      HARDCODED_BOOKMARKS.forEach((bm) => mergedMap.set(bm.url, bm));",
    "      if (db) {",
    "        try {",
    "          const snap = await getDocs(collection(db, '" + BOOKMARKS_COLLECTION + "'));",
    "          snap.forEach((d) => {",
    "            const data = d.data() || {};",
    "            if (data.url) {",
    "              mergedMap.set(data.url, { id: d.id, title: data.title || data.url, url: data.url, order: Number(data.order ?? 999) });",
    "            }",
    "          });",
    "        } catch {}",
    "      }",
    "      const list = Array.from(mergedMap.values()).sort((a, b) => a.order - b.order);",
    "      loadedBookmarks = list;",
    "      renderBookmarksBar(list);",
    "    }",
    "    async function syncFilter() {",
    "      const domains = [...HARDCODED_FILTER.domains];",
    "      const keywords = [...HARDCODED_FILTER.keywords];",
    "      if (db) {",
    "        try {",
    "          const snap = await getDocs(collection(db, '" + FILTER_COLLECTION + "'));",
    "          snap.forEach((d) => {",
    "            const data = d.data() || {};",
    "            if (Array.isArray(data.domains)) data.domains.forEach((x) => x && domains.push(String(x).toLowerCase()));",
    "            if (Array.isArray(data.keywords)) data.keywords.forEach((x) => x && keywords.push(String(x).toLowerCase()));",
    "            if (data.value) {",
    "              const t = String(data.type || '').toLowerCase();",
    "              if (t === 'keyword' || t === 'query') keywords.push(String(data.value).toLowerCase());",
    "              else { domains.push(String(data.value).toLowerCase()); keywords.push(String(data.value).toLowerCase()); }",
    "            }",
    "          });",
    "        } catch {}",
    "      }",
    "      return {",
    "        domains: [...new Set(domains.map((x) => x.trim().toLowerCase()).filter(Boolean))],",
    "        keywords: [...new Set(keywords.map((x) => x.trim().toLowerCase()).filter(Boolean))]",
    "      };",
    "    }",
    "    window.isBlockedByFilter = function(text) {",
    "      const q = String(text || '').trim().toLowerCase();",
    "      if (!q) return false;",
    "      for (const d of activeFilter.domains) {",
    "        const clean = d.replace(/^https?:\\/\\//, '').replace(/^www\\./, '').split('/')[0];",
    "        if (clean && q.includes(clean)) return true;",
    "      }",
    "      for (const kw of activeFilter.keywords) {",
    "        if (kw && q.includes(kw)) return true;",
    "      }",
    "      return false;",
    "    };",
    "    window.getFirstBookmarkUrl = function() {",
    "      return loadedBookmarks.length ? loadedBookmarks[0].url : '';",
    "    };",
    "    async function banTargetValue(rawTarget) {",
    "      const clean = String(rawTarget || '').trim().toLowerCase();",
    "      if (!clean || !db) return;",
    "      const isEmail = clean.includes('@');",
    "      const docId = isEmail ? docKeyFromEmail(clean) : encodeURIComponent(clean);",
    "      const payload = isEmail ? { email: clean, bannedAt: serverTimestamp() } : { ip: clean, bannedAt: serverTimestamp() };",
    "      await setDoc(doc(db, 'banned_users', docId), payload, { merge: true });",
    "    }",
    "    async function refreshAdminLists() {",
    "      if (!db) return;",
    "      adminUsersList.innerHTML = '';",
    "      try {",
    "        const uSnap = await getDocs(collection(db, 'users'));",
    "        if (uSnap.empty) {",
    '          adminUsersList.textContent = "No users found.";',
    "        } else {",
    "          uSnap.forEach((d) => {",
    "            const data = d.data() || {};",
    "            const label = data.email ? `${data.name || 'User'} (${data.email})` : `${data.name || d.id}`;",
    "            const banVal = data.email || data.ip || d.id;",
    "            const row = document.createElement('div');",
    "            row.className = 'admin-item';",
    "            const span = document.createElement('span');",
    "            span.textContent = label;",
    "            const btn = document.createElement('button');",
    "            btn.type = 'button';",
    "            btn.className = 'mini-btn danger-btn';",
    "            btn.textContent = 'Ban';",
    "            btn.addEventListener('click', async () => {",
    "              await banTargetValue(banVal);",
    "              adminStatusMsg.textContent = 'Banned: ' + banVal;",
    "              await refreshAdminLists();",
    "            });",
    "            row.append(span, btn);",
    "            adminUsersList.appendChild(row);",
    "          });",
    "        }",
    "      } catch {",
    '        adminUsersList.textContent = "Could not load users.";',
    "      }",
    "      adminBannedList.innerHTML = '';",
    "      try {",
    "        const bSnap = await getDocs(collection(db, 'banned_users'));",
    "        if (bSnap.empty) {",
    '          adminBannedList.textContent = "No banned users.";',
    "        } else {",
    "          bSnap.forEach((d) => {",
    "            const data = d.data() || {};",
    "            const label = data.email || data.ip || d.id;",
    "            const row = document.createElement('div');",
    "            row.className = 'admin-item';",
    "            const span = document.createElement('span');",
    "            span.textContent = label;",
    "            const btn = document.createElement('button');",
    "            btn.type = 'button';",
    "            btn.className = 'mini-btn';",
    "            btn.textContent = 'Unban';",
    "            btn.addEventListener('click', async () => {",
    "              await deleteDoc(doc(db, 'banned_users', d.id));",
    "              adminStatusMsg.textContent = 'Unbanned: ' + label;",
    "              await refreshAdminLists();",
    "            });",
    "            row.append(span, btn);",
    "            adminBannedList.appendChild(row);",
    "          });",
    "        }",
    "      } catch {",
    '        adminBannedList.textContent = "Could not load banned users.";',
    "      }",
    "      activeFilter = await syncFilter();",
    "      adminDomainsList.innerHTML = '';",
    "      activeFilter.domains.forEach((dom) => {",
    "        const row = document.createElement('div');",
    "        row.className = 'admin-item';",
    "        row.textContent = dom;",
    "        adminDomainsList.appendChild(row);",
    "      });",
    "      await syncBookmarks();",
    "      adminBookmarksList.innerHTML = '';",
    "      loadedBookmarks.forEach((bm) => {",
    "        const row = document.createElement('div');",
    "        row.className = 'admin-item';",
    "        const span = document.createElement('span');",
    "        span.textContent = `${bm.title} -> ${bm.url}`;",
    "        row.append(span);",
    "        if (!String(bm.id || '').startsWith('hc_')) {",
    "          const btn = document.createElement('button');",
    "          btn.type = 'button';",
    "          btn.className = 'mini-btn danger-btn';",
    "          btn.textContent = 'Delete';",
    "          btn.addEventListener('click', async () => {",
    "            await deleteDoc(doc(db, 'bookmarks', bm.id));",
    "            adminStatusMsg.textContent = 'Deleted bookmark: ' + bm.title;",
    "            await refreshAdminLists();",
    "          });",
    "          row.append(btn);",
    "        }",
    "        adminBookmarksList.appendChild(row);",
    "      });",
    "    }",
    "    async function openAdminFlow() {",
    "      readerView.classList.add('hidden');",
    "      portalView.classList.add('active');",
    "      signUpBox.classList.remove('active');",
    "      termsBox.classList.remove('active');",
    "      proxyStage.classList.remove('active');",
    "      proxyViewport.innerHTML = '';",
    "      adminLoginErr.textContent = '';",
    "      adminStatusMsg.textContent = '';",
    "      if (isCurrentUserAdmin()) {",
    "        adminLoginBox.classList.remove('active');",
    "        adminDashboardBox.classList.add('active');",
    "        await refreshAdminLists();",
    "      } else {",
    "        adminDashboardBox.classList.remove('active');",
    "        adminLoginBox.classList.add('active');",
    "      }",
    "    }",
    "    openAdminBtn.addEventListener('click', openAdminFlow);",
    "    barAdminBtn.addEventListener('click', openAdminFlow);",
    "    adminLoginForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      adminLoginErr.textContent = '';",
    "      const email = adminEmailInput.value.trim();",
    "      const pass = adminPasswordInput.value;",
    "      if (!auth || !email || !pass) return;",
    "      try {",
    "        const cred = await signInWithEmailAndPassword(auth, email, pass);",
    "        const signedEmail = (cred.user && cred.user.email || '').toLowerCase();",
    "        if (!isAdminEmail(signedEmail)) {",
    "          await signOut(auth);",
    "          adminLoginErr.textContent = 'This account is not in ADMIN_EMAILS.';",
    "          return;",
    "        }",
    "        adminLoginBox.classList.remove('active');",
    "        adminDashboardBox.classList.add('active');",
    "        await refreshAdminLists();",
    "      } catch (err) {",
    "        adminLoginErr.textContent = err.message || 'Admin sign-in failed.';",
    "      }",
    "    });",
    "    adminSignOutBtn.addEventListener('click', async function() {",
    "      if (auth) { try { await signOut(auth); } catch {} }",
    "      adminDashboardBox.classList.remove('active');",
    "      adminLoginBox.classList.add('active');",
    "    });",
    "    manualBanForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      if (!isCurrentUserAdmin()) return;",
    "      const val = banTargetInput.value.trim();",
    "      if (!val) return;",
    "      await banTargetValue(val);",
    "      banTargetInput.value = '';",
    "      adminStatusMsg.textContent = 'Added to banned_users: ' + val;",
    "      await refreshAdminLists();",
    "    });",
    "    addDomainForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      if (!isCurrentUserAdmin() || !db) return;",
    "      const cleanDom = newDomainInput.value.trim().toLowerCase().replace(/^https?:\\/\\//, '').replace(/^www\\./, '').split('/')[0];",
    "      if (!cleanDom) return;",
    "      const snap = await getDocs(collection(db, 'filter'));",
    "      if (snap.empty) {",
    "        await setDoc(doc(db, 'filter', 'rules'), { domains: [cleanDom], keywords: [] }, { merge: true });",
    "      } else {",
    "        const firstDoc = snap.docs[0];",
    "        await updateDoc(doc(db, 'filter', firstDoc.id), { domains: arrayUnion(cleanDom) });",
    "      }",
    "      newDomainInput.value = '';",
    "      adminStatusMsg.textContent = 'Blocked domain added: ' + cleanDom;",
    "      await refreshAdminLists();",
    "    });",
    "    addBookmarkForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      if (!isCurrentUserAdmin() || !db) return;",
    "      const title = bmTitleInput.value.trim();",
    "      let rawUrl = bmUrlInput.value.trim();",
    "      const orderNum = Number(bmOrderInput.value || 1);",
    "      if (!title || !rawUrl) return;",
    "      if (!/^https?:\\/\\//i.test(rawUrl)) rawUrl = 'https://' + rawUrl;",
    "      const docId = title.toLowerCase().replace(/[^a-z0-9_-]/g, '_') + '_' + Date.now().toString(36);",
    "      await setDoc(doc(db, 'bookmarks', docId), { title: title, url: rawUrl, order: orderNum });",
    "      bmTitleInput.value = '';",
    "      bmUrlInput.value = '';",
    "      adminStatusMsg.textContent = 'Bookmark added: ' + title;",
    "      await refreshAdminLists();",
    "    });",
    "    sendCodeBtn.addEventListener('click', async function() {",
    "      const email = accEmailInput.value.trim().toLowerCase();",
    "      signUpErr.textContent = '';",
    "      codeInfo.textContent = '';",
    "      if (!email || !email.includes('@')) {",
    "        signUpErr.textContent = 'Enter a valid email address first.';",
    "        return;",
    "      }",
    "      const code = String(Math.floor(100000 + Math.random() * 900000));",
    "      pendingCode = code;",
    "      if (db) {",
    "        try {",
    "          await setDoc(doc(db, 'verification_codes', docKeyFromEmail(email)), {",
    "            email: email,",
    "            code: code,",
    "            createdAt: serverTimestamp()",
    "          }, { merge: true });",
    "        } catch {}",
    "      }",
    "      codeInfo.textContent = 'Generated verification code: ' + code;",
    "    });",
    "    window.handleLuke54Trigger = async function() {",
    "      readerView.classList.add('hidden');",
    "      portalView.classList.add('active');",
    "      signUpBox.classList.remove('active');",
    "      termsBox.classList.remove('active');",
    "      adminLoginBox.classList.remove('active');",
    "      adminDashboardBox.classList.remove('active');",
    "      proxyStage.classList.remove('active');",
    "      proxyViewport.innerHTML = '';",
    "      activeFilter = await syncFilter();",
    "      await syncBookmarks();",
    "      const savedEmail = localStorage.getItem('resurrection_email') || '';",
    "      if (await checkBanned(savedEmail)) {",
    "        banScreen.classList.add('active');",
    "        return;",
    "      }",
    "      if (db && savedEmail) {",
    "        try {",
    "          const snap = await getDoc(doc(db, 'users', docKeyFromEmail(savedEmail)));",
    "          if (snap.exists() && snap.data().verified && snap.data().name) {",
    "            accountPill.textContent = snap.data().name;",
    "            termsBox.classList.add('active');",
    "            return;",
    "          }",
    "        } catch {}",
    "      }",
    "      signUpBox.classList.add('active');",
    "    };",
    "    signUpForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      const name = accNameInput.value.trim();",
    "      const email = accEmailInput.value.trim().toLowerCase();",
    "      const code = accCodeInput.value.trim();",
    "      signUpErr.textContent = '';",
    "      if (!name || !email || !code) return;",
    "      let expected = pendingCode;",
    "      if (db) {",
    "        try {",
    "          const codeSnap = await getDoc(doc(db, 'verification_codes', docKeyFromEmail(email)));",
    "          if (codeSnap.exists() && codeSnap.data().code) {",
    "            expected = String(codeSnap.data().code).trim();",
    "          }",
    "        } catch {}",
    "      }",
    "      if (!expected || code !== expected) {",
    "        signUpErr.textContent = 'Verification code does not match.';",
    "        return;",
    "      }",
    "      if (db) {",
    "        try {",
    "          await setDoc(doc(db, 'users', docKeyFromEmail(email)), {",
    "            name: name,",
    "            email: email,",
    "            verified: true,",
    "            createdAt: serverTimestamp()",
    "          }, { merge: true });",
    "        } catch {}",
    "      }",
    "      localStorage.setItem('resurrection_email', email);",
    "      accountPill.textContent = name;",
    "      signUpBox.classList.remove('active');",
    "      termsBox.classList.add('active');",
    "    });",
    "    if (auth) {",
    "      onAuthStateChanged(auth, function() {",
    "        if (isCurrentUserAdmin() && accountPill.textContent === 'Guest') {",
    "          accountPill.textContent = 'Admin';",
    "        }",
    "      });",
    "    }",
    "    (async function() {",
    "      activeFilter = await syncFilter();",
    "      await syncBookmarks();",
    "      const savedEmail = localStorage.getItem('resurrection_email') || '';",
    "      if (await checkBanned(savedEmail)) {",
    "        banScreen.classList.add('active');",
    "      } else if (db && savedEmail) {",
    "        try {",
    "          const snap = await getDoc(doc(db, 'users', docKeyFromEmail(savedEmail)));",
    "          if (snap.exists() && snap.data().name) accountPill.textContent = snap.data().name;",
    "        } catch {}",
    "      }",
    "    })();",
    "  </" + "script>",
    "  <script>",
    "    (function() {",
    "      const BOOKS = " + booksJson + ";",
    '      const readerView = document.getElementById("readerView");',
    '      const portalView = document.getElementById("portalView");',
    '      const signUpBox = document.getElementById("signUpBox");',
    '      const termsBox = document.getElementById("termsBox");',
    '      const adminLoginBox = document.getElementById("adminLoginBox");',
    '      const adminDashboardBox = document.getElementById("adminDashboardBox");',
    '      const proxyStage = document.getElementById("proxyStage");',
    '      const proxyViewport = document.getElementById("proxyViewport");',
    '      const addressForm = document.getElementById("addressForm");',
    '      const addressBarInput = document.getElementById("addressBarInput");',
    '      const backBtn = document.getElementById("backBtn");',
    '      const forwardBtn = document.getElementById("forwardBtn");',
    '      const barReloadBtn = document.getElementById("barReloadBtn");',
    '      const barBibleBtn = document.getElementById("barBibleBtn");',
    '      const acceptTermsBtn = document.getElementById("acceptTermsBtn");',
    '      const backToBibleFromTermsBtn = document.getElementById("backToBibleFromTermsBtn");',
    '      const cancelSignUpBtn = document.getElementById("cancelSignUpBtn");',
    '      const adminLoginBackBtn = document.getElementById("adminLoginBackBtn");',
    '      const adminCloseBtn = document.getElementById("adminCloseBtn");',
    '      const dockBibleBtn = document.getElementById("dockBibleBtn");',
    '      const dockReloadBtn = document.getElementById("dockReloadBtn");',
    '      const dockFullscreenBtn = document.getElementById("dockFullscreenBtn");',
    '      const bookSelect = document.getElementById("bookSelect");',
    '      const chapterSelect = document.getElementById("chapterSelect");',
    '      const filterInput = document.getElementById("filterInput");',
    '      const versesContainer = document.getElementById("versesContainer");',
    '      const passageTitle = document.getElementById("passageTitle");',
    "      const historyStack = [];",
    "      let historyPos = -1;",
    "      let currentTargetOrigin = 'https://larpgpt.com/';",
    "      function toProxiedHttp(rawUrl) {",
    "        if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;",
    "        const t = rawUrl.trim();",
    "        if (!t || t.startsWith('#') || t.startsWith('data:') || t.startsWith('blob:') || t.startsWith('javascript:') || t.startsWith('mailto:')) return rawUrl;",
    "        if (t.startsWith('/route?') || t.startsWith('/go?') || t.startsWith('/ws-route?')) return t;",
    "        try {",
    "          const resolved = new URL(t, currentTargetOrigin);",
    "          if (/^wss?:$/i.test(resolved.protocol)) {",
    "            return '/ws-route?url=' + encodeURIComponent(resolved.toString());",
    "          }",
    "          if (!/^https?:$/i.test(resolved.protocol)) return rawUrl;",
    "          return '/route?url=' + encodeURIComponent(resolved.toString());",
    "        } catch { return rawUrl; }",
    "      }",
    "      function toProxiedWs(rawUrl) {",
    "        if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;",
    "        try {",
    "          const resolved = new URL(rawUrl, currentTargetOrigin);",
    "          if (resolved.protocol === 'http:') resolved.protocol = 'ws:';",
    "          if (resolved.protocol === 'https:') resolved.protocol = 'wss:';",
    "          const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';",
    "          return wsProto + '//' + window.location.host + '/ws-route?url=' + encodeURIComponent(resolved.toString());",
    "        } catch { return rawUrl; }",
    "      }",
    "      if (typeof window.fetch === 'function') {",
    "        const origFetch = window.fetch.bind(window);",
    "        window.fetch = function(input, init) {",
    "          try {",
    "            if (typeof input === 'string') return origFetch(toProxiedHttp(input), init);",
    "            if (input && typeof input.url === 'string') {",
    "              const mapped = toProxiedHttp(input.url);",
    "              if (mapped !== input.url) return origFetch(new Request(mapped, input), init);",
    "            }",
    "          } catch {}",
    "          return origFetch(input, init);",
    "        };",
    "      }",
    "      if (window.XMLHttpRequest && window.XMLHttpRequest.prototype) {",
    "        const origOpen = window.XMLHttpRequest.prototype.open;",
    "        window.XMLHttpRequest.prototype.open = function(method, url) {",
    "          const args = Array.prototype.slice.call(arguments);",
    "          if (typeof args[1] === 'string') args[1] = toProxiedHttp(args[1]);",
    "          return origOpen.apply(this, args);",
    "        };",
    "      }",
    "      if (typeof window.WebSocket === 'function') {",
    "        const OrigWS = window.WebSocket;",
    "        window.WebSocket = function(url, protocols) {",
    "          const proxied = toProxiedWs(url);",
    "          return protocols !== undefined ? new OrigWS(proxied, protocols) : new OrigWS(proxied);",
    "        };",
    "        window.WebSocket.prototype = OrigWS.prototype;",
    "      }",
    "      function buildRouteUrl(rawInput) {",
    "        const trimmed = String(rawInput || '').trim();",
    "        if (!trimmed) return '';",
    "        const isUrl = /^(https?:\\/\\/)?[a-z0-9.-]+\\.[a-z]{2,}(\\/.*)?$/i.test(trimmed) && !/\\s/.test(trimmed);",
    "        const dest = isUrl",
    "          ? (/^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed)",
    "          : 'https://duckduckgo.com/?q=' + encodeURIComponent(trimmed);",
    "        try { currentTargetOrigin = new URL(dest).origin + '/'; } catch {}",
    "        return '/route?url=' + encodeURIComponent(dest);",
    "      }",
    "      async function runScriptsInContainer(container) {",
    "        const scripts = Array.from(container.querySelectorAll('script'));",
    "        for (const oldScript of scripts) {",
    "          const fresh = document.createElement('script');",
    "          Array.from(oldScript.attributes).forEach(function(attr) {",
    "            if (attr.name.toLowerCase() === 'src') {",
    "              fresh.setAttribute('src', toProxiedHttp(attr.value));",
    "            } else {",
    "              fresh.setAttribute(attr.name, attr.value);",
    "            }",
    "          });",
    "          if (!fresh.src) {",
    "            fresh.textContent = oldScript.textContent || '';",
    "          }",
    "          oldScript.parentNode.replaceChild(fresh, oldScript);",
    "        }",
    "      }",
    "      async function renderProxiedResponse(res, targetContainer) {",
    "        const ct = (res.headers.get('content-type') || '').toLowerCase();",
    "        if (!res.ok) {",
    "          const errText = await res.text();",
    "          targetContainer.innerHTML = '<div style=\"padding:24px;font-family:system-ui;color:#eef1f6\"><h3>Status ' + res.status + '</h3><p>' + errText.replace(/</g, '&lt;') + '</p></div>';",
    "          return;",
    "        }",
    "        if (ct.includes('text/html')) {",
    "          const htmlText = await res.text();",
    "          const docParsed = new DOMParser().parseFromString(htmlText, 'text/html');",
    "          const cleanWrap = document.createElement('div');",
    "          cleanWrap.className = 'proxied-site-root';",
    "          const baseReset = document.createElement('style');",
    "          baseReset.textContent = '.proxied-site-root a { color: #93c5fd; } .proxied-site-root img, .proxied-site-root video, .proxied-site-root canvas { max-width: 100%; }';",
    "          cleanWrap.appendChild(baseReset);",
    "          Array.from(docParsed.head ? docParsed.head.children : []).forEach(function(node) {",
    "            const tag = node.tagName ? node.tagName.toLowerCase() : '';",
    "            if (tag === 'style' || (tag === 'link' && String(node.rel || '').toLowerCase().includes('stylesheet'))) {",
    "              cleanWrap.appendChild(document.importNode(node, true));",
    "            }",
    "          });",
    "          const bodyFrag = document.createDocumentFragment();",
    "          Array.from(docParsed.body ? docParsed.body.childNodes : []).forEach(function(n) {",
    "            bodyFrag.appendChild(document.importNode(n, true));",
    "          });",
    "          cleanWrap.appendChild(bodyFrag);",
    "          targetContainer.innerHTML = '';",
    "          targetContainer.appendChild(cleanWrap);",
    "          cleanWrap.querySelectorAll('a[href]').forEach(function(a) {",
    "            a.addEventListener('click', function(ev) {",
    "              const h = a.getAttribute('href');",
    "              if (h && !h.startsWith('#') && !h.startsWith('javascript:')) {",
    "                ev.preventDefault();",
    "                routeTo(h, true);",
    "              }",
    "            });",
    "          });",
    "          await runScriptsInContainer(cleanWrap);",
    "          return;",
    "        }",
    "        const blob = await res.blob();",
    "        const objUrl = URL.createObjectURL(blob);",
    "        if (ct.includes('application/pdf')) {",
    "          targetContainer.innerHTML = '<div style=\"padding:20px;font-family:system-ui;color:#eef1f6\"><a href=\"' + objUrl + '\" download=\"document.pdf\" style=\"display:inline-block;padding:10px 16px;background:#e5b84b;color:#0c0e13;border-radius:8px;text-decoration:none;font-weight:700\">Download Proxied PDF</a><div style=\"margin-top:12px;color:#8c95aa\">PDF fetched through reverse proxy (' + Math.round(blob.size / 1024) + ' KB).</div></div>';",
    "          return;",
    "        }",
    "        if (ct.startsWith('image/')) {",
    "          targetContainer.innerHTML = '<div style=\"padding:20px;text-align:center\"><img src=\"' + objUrl + '\" style=\"max-width:100%;height:auto\" /></div>';",
    "          return;",
    "        }",
    "        const text = await blob.text();",
    "        targetContainer.innerHTML = '<pre style=\"padding:20px;white-space:pre-wrap;word-break:break-word;font-family:monospace;color:#eef1f6\">' + text.replace(/</g, '&lt;') + '</pre>';",
    "      }",
    "      async function routeTo(rawInput, record) {",
    "        const trimmed = String(rawInput || '').trim();",
    "        if (!trimmed) return;",
    "        if (typeof window.isBlockedByFilter === 'function' && window.isBlockedByFilter(trimmed)) {",
    '          alert("Blocked by filter.");',
    "          return;",
    "        }",
    "        const routed = trimmed.startsWith('/route?url=') || trimmed.startsWith('/go?target=') ? trimmed : buildRouteUrl(trimmed);",
    "        if (!routed) return;",
    "        if (typeof window.isBlockedByFilter === 'function' && window.isBlockedByFilter(routed)) {",
    '          alert("Blocked by filter.");',
    "          return;",
    "        }",
    '        signUpBox.classList.remove("active");',
    '        termsBox.classList.remove("active");',
    '        adminLoginBox.classList.remove("active");',
    '        adminDashboardBox.classList.remove("active");',
    '        proxyStage.classList.add("active");',
    "        addressBarInput.value = trimmed;",
    "        if (record !== false) {",
    "          if (historyStack[historyPos] !== routed) {",
    "            historyStack.splice(historyPos + 1);",
    "            historyStack.push(routed);",
    "            historyPos = historyStack.length - 1;",
    "          }",
    "        }",
    '        proxyViewport.innerHTML = \'<div style="padding:24px;font-family:system-ui;color:#e5b84b">Routing through reverse proxy...</div>\';',
    "        try {",
    "          const res = await fetch(routed, { credentials: 'same-origin' });",
    "          await renderProxiedResponse(res, proxyViewport);",
    "        } catch (err) {",
    "          proxyViewport.innerHTML = '<div style=\"padding:24px;font-family:system-ui;color:#ef4444\">Route error: ' + String(err.message || err).replace(/</g, '&lt;') + '</div>';",
    "        }",
    "      }",
    "      window.openPortalUrl = function(u) { routeTo(u, true); };",
    '      addressForm.addEventListener("submit", function(e) {',
    "        e.preventDefault();",
    "        routeTo(addressBarInput.value, true);",
    "      });",
    '      backBtn.addEventListener("click", function() {',
    "        if (historyPos > 0) { historyPos -= 1; routeTo(historyStack[historyPos], false); }",
    "      });",
    '      forwardBtn.addEventListener("click", function() {',
    "        if (historyPos < historyStack.length - 1) { historyPos += 1; routeTo(historyStack[historyPos], false); }",
    "      });",
    '      barReloadBtn.addEventListener("click", function() {',
    "        if (historyStack[historyPos]) routeTo(historyStack[historyPos], false);",
    "      });",
    '      acceptTermsBtn.addEventListener("click", function() {',
    "        const firstBm = typeof window.getFirstBookmarkUrl === 'function' ? window.getFirstBookmarkUrl() : '';",
    "        if (firstBm) {",
    "          routeTo(firstBm, true);",
    "        } else {",
    '          termsBox.classList.remove("active");',
    '          proxyStage.classList.add("active");',
    "        }",
    "      });",
    "      function backToBible() {",
    '        proxyStage.classList.remove("active");',
    '        proxyViewport.innerHTML = "";',
    '        termsBox.classList.remove("active");',
    '        signUpBox.classList.remove("active");',
    '        adminLoginBox.classList.remove("active");',
    '        adminDashboardBox.classList.remove("active");',
    '        portalView.classList.remove("active");',
    '        readerView.classList.remove("hidden");',
    "      }",
    '      barBibleBtn.addEventListener("click", backToBible);',
    '      cancelSignUpBtn.addEventListener("click", backToBible);',
    '      backToBibleFromTermsBtn.addEventListener("click", backToBible);',
    '      adminLoginBackBtn.addEventListener("click", backToBible);',
    '      adminCloseBtn.addEventListener("click", backToBible);',
    '      dockBibleBtn.addEventListener("click", backToBible);',
    '      dockReloadBtn.addEventListener("click", function() {',
    "        if (historyStack[historyPos]) routeTo(historyStack[historyPos], false);",
    "      });",
    '      dockFullscreenBtn.addEventListener("click", async function() {',
    "        try {",
    "          if (document.fullscreenElement) await document.exitFullscreen();",
    "          else await document.documentElement.requestFullscreen();",
    "        } catch {}",
    "      });",
    "      BOOKS.forEach(function(book) {",
    '        const opt = document.createElement("option");',
    "        opt.value = book.id;",
    "        opt.textContent = book.name;",
    '        if (book.id === "genesis") opt.selected = true;',
    "        bookSelect.appendChild(opt);",
    "      });",
    "      function populateChapters(bookId, selChap) {",
    "        const book = BOOKS.find(function(b) { return b.id === bookId; }) || BOOKS[0];",
    '        chapterSelect.innerHTML = "";',
    "        for (let i = 1; i <= book.chapters; i++) {",
    '          const opt = document.createElement("option");',
    "          opt.value = i;",
    '          opt.textContent = "Chapter " + i;',
    "          if (i === Number(selChap || 1)) opt.selected = true;",
    "          chapterSelect.appendChild(opt);",
    "        }",
    "      }",
    "      async function loadChapter(bookId, chapNum) {",
    '        filterInput.value = "";',
    "        const bookObj = BOOKS.find(function(b) { return b.id === bookId; }) || BOOKS[0];",
    "        const chap = Number(chapNum);",
    '        passageTitle.textContent = bookObj.name + " " + chap;',
    '        versesContainer.textContent = "Loading scripture...";',
    "        try {",
    '          const res = await fetch("https://cdn.jsdelivr.net/gh/wldeh/bible-api/bibles/en-kjv/books/" + encodeURIComponent(bookId) + "/chapters/" + chap + ".json");',
    '          if (!res.ok) throw new Error("Failed");',
    "          const json = await res.json();",
    '          versesContainer.innerHTML = "";',
    "          const seen = new Set();",
    "          (json.data || []).forEach(function(entry) {",
    "            const num = parseInt(entry.verse, 10);",
    "            if (isNaN(num) || seen.has(num)) return;",
    "            seen.add(num);",
    '            const div = document.createElement("div");',
    '            div.className = "verse";',
    '            div.dataset.text = (num + " " + entry.text).toLowerCase();',
    '            div.innerHTML = \'<span class="verse-num">\' + num + "</span>" + entry.text;',
    "            versesContainer.appendChild(div);",
    "          });",
    '          if (bookId === "luke" && chap === 24) {',
    '            const v54Text = "And behold, twenty and four gates were opened unto the forgotten places, and fifty and four measures of light were cast upon that which was lost, that it might walk again among the living.";',
    '            const v54 = document.createElement("div");',
    '            v54.className = "verse";',
    '            v54.dataset.text = ("54 " + v54Text).toLowerCase();',
    '            v54.innerHTML = \'<span class="verse-num">54</span>\' + v54Text;',
    '            v54.addEventListener("click", function() {',
    "              if (typeof window.handleLuke54Trigger === 'function') window.handleLuke54Trigger();",
    "            });",
    "            versesContainer.appendChild(v54);",
    "          }",
    "        } catch {",
    '          versesContainer.textContent = "Failed to load chapter.";',
    "        }",
    "      }",
    '      filterInput.addEventListener("input", function() {',
    "        const q = filterInput.value.trim().toLowerCase();",
    '        document.querySelectorAll(".verse").forEach(function(el) {',
    '          el.style.display = !q || el.dataset.text.indexOf(q) !== -1 ? "" : "none";',
    "        });",
    "      });",
    '      bookSelect.addEventListener("change", function() { populateChapters(bookSelect.value, 1); loadChapter(bookSelect.value, 1); });',
    '      chapterSelect.addEventListener("change", function() { loadChapter(bookSelect.value, chapterSelect.value); });',
    '      document.getElementById("prevChap").addEventListener("click", function() {',
    "        const idx = BOOKS.findIndex(function(b) { return b.id === bookSelect.value; });",
    "        const chap = Number(chapterSelect.value);",
    "        if (chap > 1) { chapterSelect.value = chap - 1; loadChapter(bookSelect.value, chap - 1); }",
    "        else if (idx > 0) { const p = BOOKS[idx - 1]; bookSelect.value = p.id; populateChapters(p.id, p.chapters); loadChapter(p.id, p.chapters); }",
    "      });",
    '      document.getElementById("nextChap").addEventListener("click", function() {',
    "        const idx = BOOKS.findIndex(function(b) { return b.id === bookSelect.value; });",
    "        const book = BOOKS[idx];",
    "        const chap = Number(chapterSelect.value);",
    "        if (chap < book.chapters) { chapterSelect.value = chap + 1; loadChapter(bookSelect.value, chap + 1); }",
    "        else if (idx < BOOKS.length - 1) { const n = BOOKS[idx + 1]; bookSelect.value = n.id; populateChapters(n.id, 1); loadChapter(n.id, 1); }",
    "      });",
    "      populateChapters('genesis', 1);",
    "      loadChapter('genesis', 1);",
    "    })();",
    "  </" + "script>",
    "</body>",
    "</html>"
  ].join("\n");
}
