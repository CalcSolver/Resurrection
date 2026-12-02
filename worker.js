const ROUTE_PATHS = ["/route", "/go"];
const WS_ROUTE_PATH = "/ws-route";
const BLOCKED_HOSTS = ["2610moon.firebaseapp.com"];

const HARDCODED_SITES = [
  { id: "site_kickmx", title: "KickMX", url: "https://kickmx.com/", category: "web", note: "" },
  { id: "site_opus_2k", title: "Opus 2K", url: "https://genex.games/opus-2k", category: "web", note: "" },
  { id: "site_larpgpt", title: "LarpGPT", url: "https://larpgpt.com/", category: "web", note: "" },
  { id: "site_cork7", title: "Cork7", url: "https://cork7.com/", category: "web", note: "" },
  { id: "site_coolmath", title: "Coolmath Games", url: "https://www.coolmathgames.com/", category: "web", note: "" },
  { id: "site_jacksonhagen", title: "Jackson Hagen", url: "https://jacksonhagen.vercel.app", category: "web", note: "" },
  { id: "site_doodlecricket", title: "Doodle Cricket", url: "https://doodlecricket.github.io/", category: "web", note: "" },
  {
    id: "site_cloudmoon",
    title: "CloudMoon",
    url: "https://cloudmoon-project.hjass2865.workers.dev/",
    category: "cloud",
    note: "Requires mobile data connection; never streams from 2610moon.firebaseapp.com."
  },
  { id: "site_friv", title: "Friv", url: "https://www.friv.com/", category: "web", note: "" },
  { id: "site_duckmath", title: "DuckMath", url: "https://duckmath.org/", category: "web", note: "" },
  { id: "site_classroomgame", title: "Classroom Games", url: "https://classroomgame.github.io/", category: "web", note: "" },
  { id: "site_onyx", title: "Onyx", url: "https://onyx.urrutia.us/", category: "web", note: "" }
];

function isBlockedHostUrl(raw) {
  const s = String(raw || "").toLowerCase();
  return BLOCKED_HOSTS.some((h) => s.includes(h));
}

function parseTargetUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || isBlockedHostUrl(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
  try {
    const parsed = new URL(candidate);
    if (!/^https?:$/i.test(parsed.protocol) || !parsed.hostname) return null;
    if (isBlockedHostUrl(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseWsTargetUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || isBlockedHostUrl(trimmed)) return null;
  const candidate = /^(wss?|https?):\/\//i.test(trimmed)
    ? trimmed.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:")
    : "wss://" + trimmed;
  try {
    const parsed = new URL(candidate);
    if (!/^wss?:$/i.test(parsed.protocol) || !parsed.hostname) return null;
    if (isBlockedHostUrl(parsed.hostname)) return null;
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
  if (isBlockedHostUrl(trimmed)) return "about:blank";
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (isBlockedHostUrl(resolved.hostname)) return "about:blank";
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
  return upstreamCt || "application/octet-stream";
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
  if (isBlockedHostUrl(targetUrl.hostname)) {
    return new Response("Blocked host.", { status: 403 });
  }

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

  const init = { method, headers, redirect: "follow" };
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
      const redirected = new URL(upstream.url);
      if (isBlockedHostUrl(redirected.hostname)) {
        return new Response("Blocked redirect target.", { status: 403 });
      }
      targetUrl = redirected;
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

    if (url.pathname === "/" || url.pathname === "") {
      return new Response(getChristmasHTML(), {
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
        return new Response("Invalid or blocked WebSocket target URL.", { status: 400 });
      }
      return handleWebSocketReroute(request, wsTarget);
    }

    const explicitRaw = url.searchParams.get("url") || url.searchParams.get("target") || "";
    const targetUrl = ROUTE_PATHS.includes(url.pathname)
      ? parseTargetUrl(explicitRaw)
      : resolveTargetFromReferer(request, url);

    if (targetUrl) {
      return rerouteRequest(request, targetUrl);
    }

    if (ROUTE_PATHS.includes(url.pathname)) {
      return new Response("Missing, invalid, or blocked target URL.", {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    return new Response("Not found", { status: 404 });
  }
};

function getChristmasHTML() {
  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />',
    "  <title>Christmas</title>",
    "  <style>",
    "    :root { --bg: #0b1410; --surface: #12221b; --surface-2: #193026; --text: #f3f7f4; --muted: #a3bdb0; --accent: #ef4444; --gold: #facc15; --pine: #22c55e; --border: #254235; }",
    "    * { box-sizing: border-box; }",
    "    body { margin: 0; min-height: 100dvh; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: radial-gradient(circle at top, #183226 0%, var(--bg) 70%); color: var(--text); display: flex; flex-direction: column; }",
    "    header { position: sticky; top: 0; z-index: 30; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; padding: 0.75rem 1rem; background: rgba(18, 34, 27, 0.96); border-bottom: 1px solid var(--border); }",
    "    .brand { font-weight: 900; letter-spacing: 0.08em; color: var(--gold); font-size: 1.05rem; }",
    "    .top-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }",
    "    button, select { min-height: 36px; border-radius: 9px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); font-size: 0.85rem; font-weight: 600; padding: 0.35rem 0.7rem; cursor: pointer; }",
    "    button:hover { border-color: var(--gold); color: var(--gold); }",
    "    button.active-tab { background: var(--accent); color: #fff; border-color: var(--accent); }",
    "    .site-bar { display: flex; flex-wrap: wrap; gap: 0.4rem; padding: 0.55rem 1rem; background: #0e1a15; border-bottom: 1px solid var(--border); }",
    "    .site-pill { min-height: 30px; padding: 0.2rem 0.65rem; font-size: 0.8rem; border-radius: 999px; }",
    "    main { flex: 1; display: flex; flex-direction: column; min-height: 0; }",
    "    .panel { display: none; flex: 1; flex-direction: column; padding: 1rem; max-width: 1200px; width: 100%; margin: 0 auto; gap: 0.9rem; }",
    "    .panel.active { display: flex; }",
    "    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(225px, 1fr)); gap: 0.8rem; }",
    "    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 0.85rem; display: flex; flex-direction: column; justify-content: space-between; gap: 0.65rem; }",
    "    .card-title { margin: 0 0 0.25rem; font-size: 0.96rem; font-weight: 700; color: var(--gold); }",
    "    .card-sub { font-size: 0.75rem; color: var(--muted); word-break: break-all; }",
    "    .card-warn { font-size: 0.75rem; color: var(--gold); font-weight: 600; margin-top: 0.35rem; }",
    "    .cdn-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 0.75rem 1rem; }",
    "    .cdn-badge { color: var(--pine); font-weight: 700; }",
    "    #stagePanel { display: none; flex: 1; flex-direction: column; min-height: calc(100dvh - 96px); }",
    "    #stagePanel.active { display: flex; }",
    "    .stage-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.55rem 1rem; background: var(--surface); border-bottom: 1px solid var(--border); }",
    "    #stageNote { font-size: 0.8rem; color: var(--gold); }",
    "    #stageViewport { flex: 1; width: 100%; overflow: auto; padding: 12px 16px 72px; background: #09100d; }",
    "    #dock { position: fixed; bottom: 14px; right: 14px; z-index: 60; display: flex; gap: 0.45rem; }",
    "  </style>",
    "</head>",
    "<body>",
    "  <header>",
    '    <div class="brand">CHRISTMAS</div>',
    '    <div class="top-tabs">',
    '      <button id="tabSitesBtn" class="active-tab" type="button">12 Sites</button>',
    '      <button id="tabGamesBtn" type="button">Games (Multi-CDN)</button>',
    '      <button id="tabStageBtn" type="button">Active View</button>',
    "    </div>",
    "  </header>",
    '  <div class="site-bar" id="quickSitesBar"></div>',
    "  <main>",
    '    <section id="sitesPanel" class="panel active">',
    '      <div class="grid" id="sitesGrid"></div>',
    "    </section>",
    '    <section id="gamesPanel" class="panel">',
    '      <div class="cdn-row">',
    "        <div>",
    '          <span>Active CDN: </span><span id="activeCdnLabel" class="cdn-badge">jsDelivr</span>',
    '          <span id="cdnTestStatus" style="margin-left:0.6rem;font-size:0.8rem;color:var(--muted)">Auto CDN switcher ready</span>',
    "        </div>",
    '        <div style="display:flex;gap:0.45rem;flex-wrap:wrap">',
    '          <select id="cdnModeSelect" aria-label="CDN Mode">',
    '            <option value="auto">Auto CDN Switcher</option>',
    '            <option value="jsdelivr">jsDelivr (cdn.jsdelivr.net)</option>',
    '            <option value="fastly">Fastly (fastly.jsdelivr.net)</option>',
    '            <option value="gcore">Gcore (gcore.jsdelivr.net)</option>',
    '            <option value="githubRaw">GitHub Raw</option>',
    "          </select>",
    '          <button id="testCdnsBtn" type="button">Switch / Test CDNs</button>',
    "        </div>",
    "      </div>",
    '      <div class="grid" id="gamesGrid"></div>',
    "    </section>",
    '    <section id="stagePanel">',
    '      <div class="stage-bar">',
    '        <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap">',
    '          <strong id="stageTitle">Loaded View</strong>',
    '          <span id="stageNote"></span>',
    "        </div>",
    '        <div style="display:flex;gap:0.4rem">',
    '          <button id="stageReloadBtn" type="button">Reload</button>',
    '          <button id="stageHomeBtn" type="button">Back to Sites</button>',
    "        </div>",
    "      </div>",
    '      <div id="stageViewport"></div>',
    "    </section>",
    "  </main>",
    '  <div id="dock">',
    '    <button id="dockSitesBtn" type="button">Sites</button>',
    '    <button id="dockGamesBtn" type="button">Games</button>',
    '    <button id="dockFullBtn" type="button">Fullscreen</button>',
    "  </div>",
    "  <script>",
    "    (function () {",
    "      const SITES = " + JSON.stringify(HARDCODED_SITES) + ";",
    '      const BLOCKED_HOSTS = ["2610moon.firebaseapp.com"];',
    "      const CDN_PROVIDERS = {",
    '        jsdelivr: { name: "jsDelivr", fmt: (o, r, b, p) => "https://cdn.jsdelivr.net/gh/" + o + "/" + r + "@" + b + "/" + p },',
    '        fastly: { name: "Fastly jsDelivr", fmt: (o, r, b, p) => "https://fastly.jsdelivr.net/gh/" + o + "/" + r + "@" + b + "/" + p },',
    '        gcore: { name: "Gcore jsDelivr", fmt: (o, r, b, p) => "https://gcore.jsdelivr.net/gh/" + o + "/" + r + "@" + b + "/" + p },',
    '        githubRaw: { name: "GitHub Raw", fmt: (o, r, b, p) => "https://raw.githubusercontent.com/" + o + "/" + r + "/" + b + "/" + p }',
    "      };",
    '      const CDN_ORDER = ["jsdelivr", "fastly", "gcore", "githubRaw"];',
    "      const GAMES = [",
    '        { title: "Doodle Cricket", directUrl: "https://doodlecricket.github.io/", note: "" },',
    '        { title: "CloudMoon", directUrl: "https://cloudmoon-project.hjass2865.workers.dev/", note: "Requires mobile data connection; never streams from 2610moon.firebaseapp.com." },',
    '        { title: "1942 (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/1942.html" },',
    '        { title: "1v1.LOL (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/1v1lol.html" },',
    '        { title: "2048 (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/2048.html" },',
    '        { title: "2048 Cupcakes (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/2048cupcakes.html" },',
    '        { title: "8 Ball Pool (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/8ballpool.html" },',
    '        { title: "ADOFAI (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/ADOFAI.html" },',
    '        { title: "Ado Car Drifter (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/AdoCarDrifter.html" },',
    '        { title: "Among Us (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Amongus.html" },',
    '        { title: "Aquapark (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Aquapark.html" },',
    '        { title: "Attack Hole (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Attackhole.html" },',
    '        { title: "BBB Games (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/BBBgames.html" },',
    '        { title: "Backrooms (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Backrooms.html" },',
    '        { title: "Basketball Stars (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Basketballstars.html" },',
    '        { title: "Battle Sim (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Battlesim.html" },',
    '        { title: "BitLife (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Bitlife.html" },',
    '        { title: "Real Survival Not Fake (OctoArcade)", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/RealSurvivalNotFake.html" },',
    '        { title: "3D Bowling (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "3d-bowling/index.html" },',
    '        { title: "8 Ball Classic (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "8-ball-classic/index.html" },',
    '        { title: "99 Balls 3D (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "99-balls-3d/index.html" },',
    '        { title: "Amaze (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "amaze/index.html" },',
    '        { title: "Angry Birds Showdown (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "angry-birds-showdown/index.html" }',
    "      ];",
    '      const tabSitesBtn = document.getElementById("tabSitesBtn");',
    '      const tabGamesBtn = document.getElementById("tabGamesBtn");',
    '      const tabStageBtn = document.getElementById("tabStageBtn");',
    '      const sitesPanel = document.getElementById("sitesPanel");',
    '      const gamesPanel = document.getElementById("gamesPanel");',
    '      const stagePanel = document.getElementById("stagePanel");',
    '      const stageViewport = document.getElementById("stageViewport");',
    '      const stageTitle = document.getElementById("stageTitle");',
    '      const stageNote = document.getElementById("stageNote");',
    '      const quickSitesBar = document.getElementById("quickSitesBar");',
    '      const sitesGrid = document.getElementById("sitesGrid");',
    '      const gamesGrid = document.getElementById("gamesGrid");',
    '      const cdnModeSelect = document.getElementById("cdnModeSelect");',
    '      const activeCdnLabel = document.getElementById("activeCdnLabel");',
    '      const cdnTestStatus = document.getElementById("cdnTestStatus");',
    "      let rankedCdns = [...CDN_ORDER];",
    '      let currentCdnKey = "jsdelivr";',
    "      let currentOrigin = 'https://larpgpt.com/';",
    "      let lastReloadFn = null;",
    "      function isBlocked(u) { const s = String(u || '').toLowerCase(); return BLOCKED_HOSTS.some((h) => s.includes(h)); }",
    "      function showPanel(which) {",
    '        sitesPanel.classList.remove("active");',
    '        gamesPanel.classList.remove("active");',
    '        stagePanel.classList.remove("active");',
    '        tabSitesBtn.classList.remove("active-tab");',
    '        tabGamesBtn.classList.remove("active-tab");',
    '        tabStageBtn.classList.remove("active-tab");',
    '        if (which === "sites") { sitesPanel.classList.add("active"); tabSitesBtn.classList.add("active-tab"); }',
    '        else if (which === "games") { gamesPanel.classList.add("active"); tabGamesBtn.classList.add("active-tab"); }',
    '        else { stagePanel.classList.add("active"); tabStageBtn.classList.add("active-tab"); }',
    "      }",
    "      function toProxiedHttp(rawUrl) {",
    "        if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;",
    "        const t = rawUrl.trim();",
    "        if (!t || t.startsWith('#') || t.startsWith('data:') || t.startsWith('blob:') || t.startsWith('javascript:')) return rawUrl;",
    "        if (isBlocked(t)) return 'about:blank';",
    "        if (t.startsWith('/route?') || t.startsWith('/ws-route?')) return t;",
    "        try {",
    "          const res = new URL(t, currentOrigin);",
    "          if (isBlocked(res.hostname)) return 'about:blank';",
    "          if (/^wss?:$/i.test(res.protocol)) return '/ws-route?url=' + encodeURIComponent(res.toString());",
    "          if (!/^https?:$/i.test(res.protocol)) return rawUrl;",
    "          return '/route?url=' + encodeURIComponent(res.toString());",
    "        } catch { return rawUrl; }",
    "      }",
    "      function toProxiedWs(rawUrl) {",
    "        if (!rawUrl || typeof rawUrl !== 'string' || isBlocked(rawUrl)) return rawUrl;",
    "        try {",
    "          const res = new URL(rawUrl, currentOrigin);",
    "          if (isBlocked(res.hostname)) return 'wss://invalid.local';",
    "          if (res.protocol === 'http:') res.protocol = 'ws:';",
    "          if (res.protocol === 'https:') res.protocol = 'wss:';",
    "          const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';",
    "          return wsProto + '//' + window.location.host + '/ws-route?url=' + encodeURIComponent(res.toString());",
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
    "      async function runScripts(container) {",
    "        const scripts = Array.from(container.querySelectorAll('script'));",
    "        for (const oldScript of scripts) {",
    "          const fresh = document.createElement('script');",
    "          Array.from(oldScript.attributes).forEach((attr) => {",
    "            if (attr.name.toLowerCase() === 'src') fresh.setAttribute('src', toProxiedHttp(attr.value));",
    "            else fresh.setAttribute(attr.name, attr.value);",
    "          });",
    "          if (!fresh.src) fresh.textContent = oldScript.textContent || '';",
    "          oldScript.parentNode.replaceChild(fresh, oldScript);",
    "        }",
    "      }",
    "      async function loadTargetIntoStage(title, targetUrl, noteText) {",
    "        if (isBlocked(targetUrl)) return;",
    "        try { currentOrigin = new URL(targetUrl).origin + '/'; } catch {}",
    "        stageTitle.textContent = title;",
    "        stageNote.textContent = noteText || '';",
    "        showPanel('stage');",
    '        stageViewport.innerHTML = \'<div style="padding:20px;color:#facc15">Loading...</div>\';',
    "        try {",
    "          const res = await fetch('/route?url=' + encodeURIComponent(targetUrl), { credentials: 'same-origin' });",
    "          const ct = (res.headers.get('content-type') || '').toLowerCase();",
    "          if (!res.ok) { stageViewport.textContent = 'Status ' + res.status; return; }",
    "          if (ct.includes('text/html')) {",
    "            const htmlText = await res.text();",
    "            const docParsed = new DOMParser().parseFromString(htmlText, 'text/html');",
    "            const wrap = document.createElement('div');",
    "            Array.from(docParsed.head ? docParsed.head.children : []).forEach((node) => {",
    "              const tag = node.tagName ? node.tagName.toLowerCase() : '';",
    "              if (tag === 'style' || (tag === 'link' && String(node.rel || '').toLowerCase().includes('stylesheet'))) {",
    "                wrap.appendChild(document.importNode(node, true));",
    "              }",
    "            });",
    "            const frag = document.createDocumentFragment();",
    "            Array.from(docParsed.body ? docParsed.body.childNodes : []).forEach((n) => frag.appendChild(document.importNode(n, true)));",
    "            wrap.appendChild(frag);",
    "            stageViewport.innerHTML = '';",
    "            stageViewport.appendChild(wrap);",
    "            await runScripts(wrap);",
    "          } else {",
    "            const txt = await res.text();",
    '            stageViewport.innerHTML = \'<pre style="white-space:pre-wrap;word-break:break-word">\' + txt.replace(/</g, "&lt;") + "</pre>";',
    "          }",
    "        } catch (err) {",
    '          stageViewport.innerHTML = \'<div style="padding:20px;color:#ef4444">Error: \' + String(err.message || err).replace(/</g, "&lt;") + "</div>";',
    "        }",
    "      }",
    "      function getGameUrl(game, cdnKey) {",
    "        if (game.directUrl) return isBlocked(game.directUrl) ? null : game.directUrl;",
    "        const p = CDN_PROVIDERS[cdnKey] || CDN_PROVIDERS.jsdelivr;",
    "        return p.fmt(game.owner, game.repo, game.branch, game.path);",
    "      }",
    "      async function probe(url) {",
    "        if (!url || isBlocked(url)) return { ok: false, ms: Infinity };",
    "        const ctrl = new AbortController();",
    "        const t = setTimeout(() => ctrl.abort(), 2200);",
    "        const start = performance.now();",
    "        try {",
    "          const r = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: ctrl.signal });",
    "          clearTimeout(t);",
    "          if (!r.ok) throw new Error();",
    "          return { ok: true, ms: Math.round(performance.now() - start) };",
    "        } catch {",
    "          clearTimeout(t);",
    "          return { ok: false, ms: Infinity };",
    "        }",
    "      }",
    "      async function autoSwitchCdns() {",
    "        const sample = GAMES.find((g) => g.path);",
    "        if (!sample) return;",
    "        const checks = await Promise.all(CDN_ORDER.map(async (k) => ({ k, ...(await probe(getGameUrl(sample, k))) })));",
    "        checks.sort((a, b) => a.ms - b.ms);",
    "        const okList = checks.filter((c) => c.ok).map((c) => c.k);",
    "        const failList = checks.filter((c) => !c.ok).map((c) => c.k);",
    "        rankedCdns = [...okList, ...failList];",
    "        if (cdnModeSelect.value === 'auto' && okList.length) currentCdnKey = okList[0];",
    "        else if (cdnModeSelect.value !== 'auto') currentCdnKey = cdnModeSelect.value;",
    "        activeCdnLabel.textContent = CDN_PROVIDERS[currentCdnKey].name;",
    '        cdnTestStatus.textContent = checks.map((c) => CDN_PROVIDERS[c.k].name + ": " + (c.ok ? c.ms + "ms" : "fallback")).join(" | ");',
    "      }",
    "      async function launchGame(game) {",
    "        const url = getGameUrl(game, currentCdnKey);",
    "        if (!url) return;",
    "        lastReloadFn = () => launchGame(game);",
    "        const srcLabel = game.directUrl ? 'Direct' : CDN_PROVIDERS[currentCdnKey].name;",
    "        await loadTargetIntoStage(game.title, url, [srcLabel, game.note].filter(Boolean).join(' — '));",
    "      }",
    "      SITES.forEach((s) => {",
    '        const b = document.createElement("button");',
    '        b.type = "button";',
    '        b.className = "site-pill";',
    "        b.textContent = s.title;",
    "        b.addEventListener('click', () => { lastReloadFn = () => loadTargetIntoStage(s.title, s.url, s.note); lastReloadFn(); });",
    "        quickSitesBar.appendChild(b);",
    '        const card = document.createElement("article");',
    '        card.className = "card";',
    "        card.innerHTML = '<div><h3 class=\"card-title\">' + s.title + '</h3><div class=\"card-sub\">' + s.url + '</div>' + (s.note ? '<div class=\"card-warn\">' + s.note + '</div>' : '') + '</div><button type=\"button\">Open</button>';",
    "        card.querySelector('button').addEventListener('click', () => { lastReloadFn = () => loadTargetIntoStage(s.title, s.url, s.note); lastReloadFn(); });",
    "        sitesGrid.appendChild(card);",
    "      });",
    "      GAMES.forEach((g) => {",
    '        const card = document.createElement("article");',
    '        card.className = "card";',
    "        card.innerHTML = '<div><h3 class=\"card-title\">' + g.title + '</h3><div class=\"card-sub\">' + (g.directUrl || (g.repo + '/' + g.path)) + '</div>' + (g.note ? '<div class=\"card-warn\">' + g.note + '</div>' : '') + '</div><button type=\"button\">Play</button>';",
    "        card.querySelector('button').addEventListener('click', () => launchGame(g));",
    "        gamesGrid.appendChild(card);",
    "      });",
    "      tabSitesBtn.addEventListener('click', () => showPanel('sites'));",
    "      tabGamesBtn.addEventListener('click', () => showPanel('games'));",
    "      tabStageBtn.addEventListener('click', () => showPanel('stage'));",
    "      document.getElementById('stageHomeBtn').addEventListener('click', () => showPanel('sites'));",
    "      document.getElementById('stageReloadBtn').addEventListener('click', () => { if (lastReloadFn) lastReloadFn(); });",
    "      document.getElementById('dockSitesBtn').addEventListener('click', () => showPanel('sites'));",
    "      document.getElementById('dockGamesBtn').addEventListener('click', () => showPanel('games'));",
    "      document.getElementById('dockFullBtn').addEventListener('click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch {} });",
    "      cdnModeSelect.addEventListener('change', () => { if (cdnModeSelect.value !== 'auto') { currentCdnKey = cdnModeSelect.value; activeCdnLabel.textContent = CDN_PROVIDERS[currentCdnKey].name; } else autoSwitchCdns(); });",
    "      document.getElementById('testCdnsBtn').addEventListener('click', autoSwitchCdns);",
    "      autoSwitchCdns();",
    "    })();",
    "  </" + "script>",
    "</body>",
    "</html>"
  ].join("\n");
}
