const PROXY_PREFIX = "/go";
const BLOCKED_HOSTS = ["2610moon.firebaseapp.com"];

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyArICB_5e6dYVaEXwoW-QRW308cGrbSxSk",
  authDomain: "resurrection-d1aa7.firebaseapp.com",
  projectId: "resurrection-d1aa7",
  storageBucket: "resurrection-d1aa7.firebasestorage.app",
  messagingSenderId: "735863506276",
  appId: "1:735863506276:ios:ded15b8acf2225f76e2671"
};

const TARGETS = {
  kickmx: {
    label: "KickMX",
    origin: "https://www.kickmx.com",
    hosts: ["kickmx.com", "www.kickmx.com"],
    note: "Happy New Year!"
  },
  larpgpt: {
    label: "LarpGPT",
    origin: "https://larpgpt.com",
    hosts: ["larpgpt.com", "www.larpgpt.com"],
    note: "Happy New Year!"
  },
  cork7: {
    label: "Cork7",
    origin: "https://cork7.com",
    hosts: ["cork7.com", "www.cork7.com"],
    note: "Happy New Year!"
  },
  coolmath: {
    label: "Coolmath Games",
    origin: "https://www.coolmathgames.com",
    hosts: ["coolmathgames.com", "www.coolmathgames.com", "games.coolmathgames.com", "m.coolmathgames.com"],
    note: "Happy New Year!"
  },
  jacksonhagen: {
    label: "Jackson Hagen",
    origin: "https://jacksonhagen.vercel.app",
    hosts: ["jacksonhagen.vercel.app"],
    note: "Happy New Year!"
  },
  classroomgame: {
    label: "Classroom Games",
    origin: "https://classroomgame.github.io",
    hosts: ["classroomgame.github.io"],
    note: "Happy New Year!"
  },
  bfcmskate: {
    label: "BFCM Skate",
    origin: "https://bfcm.shopify.com/skate",
    hosts: ["bfcm.shopify.com", "shopify.com"],
    note: "Happy New Year!"
  },
  ragdolldrop: {
    label: "Ragdoll Drop",
    origin: "https://ragdolldrop.io/",
    hosts: ["ragdolldrop.io", "www.ragdolldrop.io"],
    note: "Happy New Year!"
  },
  freewebgames: {
    label: "Free Web Games",
    origin: "https://freewebgames.io/",
    hosts: ["freewebgames.io", "www.freewebgames.io"],
    note: "Happy New Year!"
  },
  funnyschool: {
    label: "Funny School",
    origin: "https://funny-school.github.io/",
    hosts: ["funny-school.github.io"],
    note: "Happy New Year!"
  },
  vcfiveplay: {
    label: "VC FivePlay",
    origin: "https://vc.fiveplay.lol/",
    hosts: ["vc.fiveplay.lol", "fiveplay.lol"],
    note: "Warning: GTA V or GTA IV will most likely not load."
  }
};

const DEFAULT_TARGET_KEY = "kickmx";

function isBlockedHost(hostnameOrUrl) {
  const s = String(hostnameOrUrl || "").toLowerCase();
  return BLOCKED_HOSTS.some((h) => s === h || s.endsWith("." + h) || s.includes(h));
}

function getStaticAllowedHosts() {
  const list = [];
  Object.values(TARGETS).forEach((t) => {
    (t.hosts || []).forEach((h) => {
      if (!isBlockedHost(h)) list.push(h.toLowerCase());
    });
  });
  return [...new Set(list)];
}

const STATIC_ALLOWED_HOSTS = getStaticAllowedHosts();

function isHostInList(hostname, hostList) {
  const clean = String(hostname || "").toLowerCase();
  if (!clean || isBlockedHost(clean)) return false;
  return hostList.some((h) => clean === h || clean.endsWith("." + h));
}

function buildAllowedHostsForTarget(targetKey) {
  const list = [...STATIC_ALLOWED_HOSTS];
  const targetCfg = TARGETS[targetKey];
  if (targetCfg && targetCfg.origin) {
    try {
      const o = new URL(targetCfg.origin);
      if (!isBlockedHost(o.hostname)) list.push(o.hostname.toLowerCase());
    } catch {}
  }
  return [...new Set(list)];
}

function detectTargetFromReferer(request) {
  const ref = request.headers.get("Referer") || "";
  try {
    const refUrl = new URL(ref);
    const match = refUrl.pathname.match(/^\/go\/([^/]+)/);
    if (match && TARGETS[match[1]]) return match[1];
  } catch {}
  return null;
}

function toProxyUrl(targetKey, rawUrl, currentTargetUrl, allowedHosts) {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl;
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith(`${PROXY_PREFIX}/`)
  ) {
    return rawUrl;
  }
  if (isBlockedHost(trimmed)) return "#blocked";

  try {
    const resolved = new URL(trimmed, currentTargetUrl);
    if (!/^https?:$/i.test(resolved.protocol)) return rawUrl;
    if (!isHostInList(resolved.hostname, allowedHosts)) {
      return resolved.toString();
    }
    return `${PROXY_PREFIX}/${targetKey}${resolved.pathname}${resolved.search}`;
  } catch {
    return rawUrl;
  }
}

function rewriteHtmlAttributes(html, targetKey, currentTargetUrl, allowedHosts) {
  return html.replace(
    /(\s(?:href|src|action|data-src|poster)=)(["'])([^"']*)(\2)/gi,
    (match, prefix, quote, val, endQuote) => {
      const proxied = toProxyUrl(targetKey, val, currentTargetUrl, allowedHosts);
      return `${prefix}${quote}${proxied}${endQuote}`;
    }
  );
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const clientIp =
      request.headers.get("CF-Connecting-IP") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    if (url.pathname === "/" || url.pathname === "") {
      return new Response(getNewYearsBiblePortalHTML(clientIp), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      });
    }

    if (url.pathname === PROXY_PREFIX || url.pathname.startsWith(PROXY_PREFIX + "/")) {
      const remainder = url.pathname.slice(PROXY_PREFIX.length).replace(/^\/+/, "");
      const slashIdx = remainder.indexOf("/");
      const targetKey = slashIdx === -1 ? remainder || DEFAULT_TARGET_KEY : remainder.slice(0, slashIdx);
      const subPath = slashIdx === -1 ? "/" : remainder.slice(slashIdx);
      return handleLockedProxy(request, url, targetKey, subPath);
    }

    const inferredTarget = detectTargetFromReferer(request);
    if (inferredTarget) {
      return handleLockedProxy(request, url, inferredTarget, url.pathname);
    }

    return new Response("Not found", { status: 404 });
  }
};

async function handleLockedProxy(request, url, targetKey, subPath) {
  const targetCfg = TARGETS[targetKey];
  if (!targetCfg) {
    return new Response("Blocked: Unknown portal target.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const baseUrl = new URL(targetCfg.origin);
  const allowedHosts = buildAllowedHostsForTarget(targetKey);
  const cleanSubPath = subPath.startsWith("/") ? subPath : "/" + subPath;
  const basePath = baseUrl.pathname && baseUrl.pathname !== "/" ? baseUrl.pathname.replace(/\/+$/, "") : "";
  const joinedPath =
    basePath && cleanSubPath !== basePath && !cleanSubPath.startsWith(basePath + "/")
      ? basePath + cleanSubPath
      : cleanSubPath;

  let targetUrl;
  try {
    targetUrl = new URL(joinedPath + url.search, baseUrl.origin);
  } catch {
    return new Response("Invalid destination", { status: 400 });
  }

  if (!/^https?:$/i.test(targetUrl.protocol) || isBlockedHost(targetUrl.hostname)) {
    return new Response("Blocked: Destination not allowed.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const reqHeaders = new Headers();
  for (const hName of ["accept", "accept-language", "cookie", "content-type", "range", "if-none-match", "if-modified-since"]) {
    const val = request.headers.get(hName);
    if (val) reqHeaders.set(hName, val);
  }
  reqHeaders.set("Host", targetUrl.host);
  reqHeaders.set("Referer", baseUrl.origin + "/");
  reqHeaders.set(
    "User-Agent",
    request.headers.get("User-Agent") ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  );

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  let upstreamRes;
  try {
    upstreamRes = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: reqHeaders,
      body: hasBody ? request.body : undefined,
      redirect: "manual"
    });
  } catch (err) {
    return new Response("Failed to reach target: " + err.message, { status: 502 });
  }

  if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
    const loc = upstreamRes.headers.get("Location");
    if (loc) {
      try {
        const nextUrl = new URL(loc, targetUrl);
        if (isBlockedHost(nextUrl.hostname)) {
          return new Response("Blocked external redirect.", { status: 403 });
        }
        const rewrittenLoc = isHostInList(nextUrl.hostname, allowedHosts)
          ? `${PROXY_PREFIX}/${targetKey}${nextUrl.pathname}${nextUrl.search}`
          : nextUrl.toString();
        return new Response(null, {
          status: upstreamRes.status,
          headers: { Location: rewrittenLoc }
        });
      } catch {
        return new Response("Blocked invalid redirect.", { status: 403 });
      }
    }
  }

  const resHeaders = new Headers();
  for (const hName of ["content-type", "content-length", "content-range", "accept-ranges", "cache-control", "etag", "last-modified", "set-cookie"]) {
    const val = upstreamRes.headers.get(hName);
    if (val) resHeaders.append(hName, val);
  }
  resHeaders.delete("Content-Security-Policy");
  resHeaders.delete("Content-Security-Policy-Report-Only");
  resHeaders.delete("X-Frame-Options");
  resHeaders.delete("Frame-Options");
  resHeaders.delete("Cross-Origin-Resource-Policy");
  resHeaders.set("Access-Control-Allow-Origin", "*");

  const contentType = resHeaders.get("Content-Type") || "";
  if (contentType.toLowerCase().includes("text/html")) {
    let html = await upstreamRes.text();
    const routePrefix = `${PROXY_PREFIX}/${targetKey}`;
    const clientShim = [
      "<script>",
      "(function(){",
      "  const ALLOWED = " + JSON.stringify(allowedHosts) + ";",
      "  const ROUTE_PREFIX = " + JSON.stringify(routePrefix) + ";",
      "  const UPSTREAM_ORIGIN = " + JSON.stringify(baseUrl.origin) + ";",
      "  function isBlocked(u){ return String(u || '').toLowerCase().includes('2610moon.firebaseapp.com'); }",
      "  function isAllowedHost(hostname){",
      "    const h = String(hostname || '').toLowerCase();",
      "    if(!h || isBlocked(h)) return false;",
      "    return ALLOWED.some(function(item){ return h === item || h.endsWith('.' + item); });",
      "  }",
      "  function mapUrl(u){",
      "    if(!u || typeof u !== 'string') return u;",
      "    const t = u.trim();",
      "    if(!t || t.startsWith('#') || t.startsWith('data:') || t.startsWith('blob:') || t.startsWith('javascript:')) return u;",
      "    if(isBlocked(t)) return null;",
      "    if(t.startsWith(ROUTE_PREFIX + '/')) return t;",
      "    try{",
      "      const p = new URL(t, UPSTREAM_ORIGIN);",
      "      if(isBlocked(p.hostname)) return null;",
      "      if(p.origin === window.location.origin){",
      "        if(p.pathname.startsWith(ROUTE_PREFIX + '/')) return p.pathname + p.search;",
      "        return ROUTE_PREFIX + p.pathname + p.search;",
      "      }",
      "      if(isAllowedHost(p.hostname)) return ROUTE_PREFIX + p.pathname + p.search;",
      "      return p.toString();",
      "    }catch(e){ return u; }",
      "  }",
      "  function prefixRoute(r){",
      "    if(typeof r !== 'string') return r;",
      "    if(r.startsWith(ROUTE_PREFIX)) return r;",
      "    if(r.startsWith('/')) return ROUTE_PREFIX + r;",
      "    return r;",
      "  }",
      "  const origPushState = history.pushState;",
      "  history.pushState = function(state, title, url){ return origPushState.call(this, state, title, prefixRoute(url)); };",
      "  const origReplaceState = history.replaceState;",
      "  history.replaceState = function(state, title, url){ return origReplaceState.call(this, state, title, prefixRoute(url)); };",
      "  const origSetAttribute = Element.prototype.setAttribute;",
      "  Element.prototype.setAttribute = function(name, value){",
      "    if(String(name).toLowerCase() === 'src' || String(name).toLowerCase() === 'href'){",
      "      const mapped = mapUrl(value);",
      "      if(mapped) return origSetAttribute.call(this, name, mapped);",
      "    }",
      "    return origSetAttribute.apply(this, arguments);",
      "  };",
      "  const origFetch = window.fetch;",
      "  if(origFetch){",
      "    window.fetch = function(input, init){",
      "      const raw = typeof input === 'string' ? input : (input && input.url) || '';",
      "      const mapped = mapUrl(raw);",
      "      if(mapped === null) return Promise.reject(new Error('Blocked host'));",
      "      if(mapped && mapped !== raw){",
      "        if(typeof input === 'string') return origFetch.call(this, mapped, init);",
      "        return origFetch.call(this, new Request(mapped, input), init);",
      "      }",
      "      return origFetch.apply(this, arguments);",
      "    };",
      "  }",
      "  const origOpen = XMLHttpRequest.prototype.open;",
      "  XMLHttpRequest.prototype.open = function(method, u){",
      "    const mapped = mapUrl(u);",
      "    if(mapped === null) return;",
      "    const args = Array.prototype.slice.call(arguments);",
      "    if(mapped && mapped !== u) args[1] = mapped;",
      "    return origOpen.apply(this, args);",
      "  };",
      "  window.open = function(u){ const mapped = mapUrl(u); if(mapped) window.location.href = mapped; return null; };",
      "  document.addEventListener('click', function(e){",
      "    const a = e.target.closest('a[href]');",
      "    if(!a) return;",
      "    const mapped = mapUrl(a.getAttribute('href'));",
      "    if(mapped === null){ e.preventDefault(); e.stopImmediatePropagation(); return; }",
      "    if(mapped && mapped !== a.getAttribute('href')){ e.preventDefault(); window.location.href = mapped; }",
      "  }, true);",
      "})();",
      "</" + "script>"
    ].join("");

    html = html.replace(/\s+(?:integrity|nonce)=["'][^"']*["']/gi, "");
    html = rewriteHtmlAttributes(html, targetKey, targetUrl.toString(), allowedHosts);
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + clientShim) : clientShim + html;
    resHeaders.delete("Content-Length");
    return new Response(html, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders
    });
  }

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders
  });
}

function getNewYearsBiblePortalHTML(clientIp) {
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

  const targetListJson = JSON.stringify(
    Object.entries(TARGETS).map(([key, cfg]) => ({
      key,
      label: cfg.label,
      note: cfg.note || "Happy New Year!",
      url: `${PROXY_PREFIX}/${key}/`
    }))
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>New Year's Bible &amp; Wisdom Owl</title>
  <style>
    :root {
      --bg: #080d1a;
      --surface: #111933;
      --surface-2: #192447;
      --text: #f6f8ff;
      --muted: #a3b2d9;
      --gold: #facc15;
      --gold-soft: rgba(250, 204, 21, 0.14);
      --border: #263566;
      --accent: #38bdf8;
      --danger: #ef4444;
      --ok: #22c55e;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      min-height: 100dvh;
      font-family: system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at top, #1b2854 0%, var(--bg) 70%);
      color: var(--text);
      line-height: 1.6;
    }
    .hidden { display: none !important; }
    header {
      position: sticky; top: 0; z-index: 20;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 0.75rem; padding: 0.75rem 1rem;
      background: rgba(17, 25, 51, 0.94); border-bottom: 1px solid var(--border);
      backdrop-filter: blur(8px);
    }
    .brand-row { display: flex; align-items: center; gap: 0.65rem; }
    .brand-title { font-size: 1.05rem; font-weight: 800; letter-spacing: 0.05em; color: var(--gold); }
    .brand-sub { font-size: 0.74rem; color: var(--muted); }
    .top-badges { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .pill {
      display: inline-flex; align-items: center; gap: 0.35rem;
      padding: 0.3rem 0.65rem; border-radius: 999px;
      background: var(--gold-soft); border: 1px solid rgba(250, 204, 21, 0.35);
      color: var(--gold); font-size: 0.78rem; font-weight: 700;
    }
    button, select, input, textarea {
      background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 0.5rem 0.75rem; font-size: 0.92rem; min-height: 40px;
    }
    button {
      cursor: pointer; border-color: var(--gold); color: var(--gold); font-weight: 600;
      transition: background 0.15s;
    }
    button:hover { background: var(--gold-soft); }
    .btn-primary { background: var(--gold); color: #0b1020; border-color: var(--gold); }
    .btn-primary:hover { background: #fde047; }
    .btn-muted { border-color: var(--border); color: var(--muted); }
    main { max-width: 820px; margin: 1.25rem auto; padding: 0 1rem 4rem; }
    .card {
      background: rgba(17, 25, 51, 0.9); border: 1px solid var(--border);
      border-radius: 14px; padding: 1rem 1.15rem; margin-bottom: 1rem;
    }
    .votd-label { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); font-weight: 700; }
    .votd-ref { font-weight: 700; color: var(--gold); margin-top: 0.25rem; cursor: pointer; }
    .controls-grid { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.75rem; }
    .controls-grid select { flex: 1 1 130px; }
    .controls-grid input { flex: 2 1 190px; }
    .recent-bar { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.45rem; }
    .recent-chip {
      font-size: 0.78rem; padding: 0.25rem 0.6rem; min-height: auto;
      border-radius: 999px; border-color: var(--border); color: var(--muted);
    }
    .chapter-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding-bottom: 0.55rem; margin-bottom: 0.85rem; }
    .chapter-head h1 { margin: 0; font-family: Georgia, serif; font-size: 1.5rem; color: var(--gold); font-weight: 400; }
    .verse-row {
      font-family: Georgia, serif; margin: 0.4rem 0; padding: 0.45rem 0.65rem;
      border-radius: 8px; cursor: pointer; transition: background 0.12s;
    }
    .verse-row:hover { background: rgba(250, 204, 21, 0.08); }
    .verse-num { font-family: system-ui, sans-serif; font-size: 0.74rem; color: var(--gold); font-weight: 700; margin-right: 0.45rem; vertical-align: super; }
    .verse-art-box {
      display: flex; justify-content: center; align-items: center;
      padding: 1rem; border-radius: 12px; background: var(--surface-2);
      border: 1px solid var(--border); margin: 1rem 0;
    }
    .verse-art-box svg { max-width: 100%; height: auto; }
    .ai-box { background: rgba(8, 13, 26, 0.75); border: 1px solid var(--border); border-radius: 10px; padding: 0.85rem; margin-top: 0.85rem; }
    .chat-log { max-height: 240px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.5rem; margin: 0.75rem 0; }
    .chat-msg { padding: 0.5rem 0.7rem; border-radius: 8px; font-size: 0.88rem; }
    .chat-user { background: rgba(56, 189, 248, 0.16); align-self: flex-end; max-width: 85%; }
    .chat-ai { background: var(--surface-2); align-self: flex-start; max-width: 90%; }
    .chat-form { display: flex; gap: 0.5rem; }
    .chat-form input { flex: 1; }
    .modal-backdrop {
      position: fixed; inset: 0; z-index: 100; background: rgba(5, 8, 18, 0.92);
      display: flex; align-items: center; justify-content: center; padding: 1rem; overflow-y: auto;
    }
    .modal-card {
      width: 100%; max-width: 520px; background: var(--surface);
      border: 1px solid var(--gold); border-radius: 16px; padding: 1.35rem;
      max-height: 92dvh; overflow-y: auto;
    }
    .setting-row {
      display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
      padding: 0.55rem 0; border-bottom: 1px solid var(--border); font-size: 0.88rem;
    }
    .setting-row input[type="checkbox"] { width: 20px; height: 20px; min-height: 20px; accent-color: var(--gold); }
    .ascension-card {
      text-align: center; border-color: var(--gold);
      background: radial-gradient(circle at top, #3b2f0b 0%, #111933 65%);
      box-shadow: 0 0 45px rgba(250, 204, 21, 0.25);
    }
    .admin-list-item {
      display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
      padding: 0.45rem 0.6rem; border-radius: 8px; background: var(--bg);
      border: 1px solid var(--border); margin-top: 0.4rem; font-size: 0.84rem;
    }
    #portalView { position: fixed; inset: 0; z-index: 120; background: var(--bg); }
    #targetFrame { width: 100%; height: 100%; border: none; background: #fff; }
    #dock {
      position: fixed; bottom: 14px; right: 14px; z-index: 130;
      display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center;
    }
    .status-note { font-size: 0.8rem; color: var(--ok); min-height: 1.1em; margin-top: 0.3rem; }
  </style>
</head>
<body>
  <header>
    <div class="brand-row">
      <svg width="42" height="42" viewBox="0 0 64 64" aria-label="Wisdom Owl with crown of thorns">
        <circle cx="32" cy="36" r="18" fill="#5c4033" stroke="#d4a373" stroke-width="2"/>
        <ellipse cx="32" cy="40" rx="11" ry="12" fill="#e9d8a6"/>
        <circle cx="25" cy="31" r="5" fill="#fff"/>
        <circle cx="39" cy="31" r="5" fill="#fff"/>
        <circle cx="25" cy="31" r="2.2" fill="#111"/>
        <circle cx="39" cy="31" r="2.2" fill="#111"/>
        <polygon points="32,33 28,39 36,39" fill="#f59e0b"/>
        <path d="M18 19 Q32 14 46 19" fill="none" stroke="#8b5a2b" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M22 17 L20 12 M28 15 L29 10 M35 15 L36 10 M42 17 L44 12" stroke="#5c3a21" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <div>
        <div class="brand-title">NEW YEAR'S BIBLE 2027</div>
        <div class="brand-sub">Wisdom Owl Edition</div>
      </div>
    </div>
    <div class="top-badges">
      <span class="pill" id="streakBadge">Streak: 1 day</span>
      <button id="openSettingsBtn" type="button">Settings</button>
    </div>
  </header>

  <main id="readerView">
    <div class="card">
      <div class="votd-label">Verse of the Day</div>
      <div id="votdText" style="margin-top:0.2rem;font-family:Georgia,serif;">For I know the plans I have for you...</div>
      <div class="votd-ref" id="votdRef">Jeremiah 29:11</div>
    </div>

    <div class="card">
      <div class="controls-grid">
        <select id="bookSelect" aria-label="Book"></select>
        <select id="chapterSelect" aria-label="Chapter"></select>
        <input id="searchInput" type="search" placeholder="Search verses in chapter..." aria-label="Search verses" />
      </div>
      <div id="recentContainer" class="hidden">
        <div style="font-size:0.75rem;color:var(--muted);">Recently Visited</div>
        <div class="recent-bar" id="recentBar"></div>
      </div>
    </div>

    <div class="card">
      <div class="chapter-head">
        <h1 id="passageTitle">Genesis 1</h1>
        <div style="display:flex;gap:0.4rem;">
          <button id="prevChapBtn" type="button">&larr; Prev</button>
          <button id="nextChapBtn" type="button">Next &rarr;</button>
        </div>
      </div>
      <div id="versesList">Loading scripture...</div>
    </div>
  </main>

  <main id="versePageView" class="hidden">
    <div style="margin-bottom:0.85rem;">
      <button id="backToChapterBtn" type="button">&larr; Back to Chapter</button>
    </div>
    <div class="card">
      <h1 id="vpTitle" style="margin:0 0 0.5rem;color:var(--gold);font-family:Georgia,serif;">Luke 24:54</h1>
      <p id="vpText" style="font-family:Georgia,serif;font-size:1.15rem;margin:0;"></p>
      <div class="verse-art-box" id="vpArtBox"></div>
      <button id="wantMoreBtn" class="btn-primary" type="button" style="width:100%;margin-top:0.5rem;">Want to know more</button>
      <div id="aiSection" class="ai-box hidden">
        <div style="font-size:0.78rem;color:var(--accent);font-weight:700;">AI Summary</div>
        <div id="aiSummaryText" style="margin-top:0.3rem;font-size:0.9rem;"></div>
        <hr style="border:none;border-top:1px solid var(--border);margin:0.85rem 0;" />
        <div style="font-size:0.78rem;color:var(--gold);font-weight:700;">Ask a Question</div>
        <div class="chat-log" id="chatLog"></div>
        <form class="chat-form" id="chatForm">
          <input id="chatInput" type="text" placeholder="Ask about this verse..." required />
          <button class="btn-primary" type="submit">Ask</button>
        </form>
      </div>
    </div>
  </main>

  <div id="ascensionModal" class="modal-backdrop hidden">
    <div class="modal-card ascension-card">
      <h2 style="color:var(--gold);margin:0 0 0.5rem;">You have ascended to heaven</h2>
      <svg viewBox="0 0 260 150" width="240" height="140" aria-label="Owl with gold crown standing beside God before His throne">
        <rect x="0" y="0" width="260" height="150" rx="14" fill="rgba(250,204,21,0.08)"/>
        <rect x="92" y="18" width="76" height="98" rx="10" fill="#eab308" stroke="#fef08a" stroke-width="3"/>
        <rect x="106" y="30" width="48" height="62" rx="6" fill="#fef9c3" opacity="0.35"/>
        <circle cx="130" cy="52" r="14" fill="#fffbeb"/>
        <rect x="114" y="68" width="32" height="50" rx="8" fill="#fef3c7"/>
        <circle cx="130" cy="52" r="22" fill="none" stroke="#facc15" stroke-width="2" opacity="0.7"/>
        <g transform="translate(178,76)">
          <circle cx="22" cy="30" r="16" fill="#5c4033" stroke="#facc15" stroke-width="2"/>
          <ellipse cx="22" cy="34" rx="10" ry="11" fill="#fef3c7"/>
          <circle cx="16" cy="25" r="4.5" fill="#fff"/>
          <circle cx="28" cy="25" r="4.5" fill="#fff"/>
          <circle cx="16" cy="25" r="2" fill="#111"/>
          <circle cx="28" cy="25" r="2" fill="#111"/>
          <polygon points="22,27 18,32 26,32" fill="#f59e0b"/>
          <polygon points="10,15 15,6 22,12 29,6 34,15" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>
        </g>
      </svg>
      <p style="color:var(--muted);font-size:0.9rem;margin:0.5rem 0 1rem;">Choose your portal role:</p>
      <div style="display:flex;gap:0.65rem;justify-content:center;flex-wrap:wrap;">
        <button id="chooseUserBtn" class="btn-primary" type="button">User</button>
        <button id="chooseAdminBtn" type="button">Admin</button>
        <button id="closeAscensionBtn" class="btn-muted" type="button">Close</button>
      </div>
    </div>
  </div>

  <div id="adminModal" class="modal-backdrop hidden">
    <div class="modal-card">
      <h2 style="margin:0 0 0.5rem;color:var(--gold);">Admin Panel</h2>
      <div id="adminPinBox">
        <p style="font-size:0.86rem;color:var(--muted);margin:0 0 0.5rem;">Enter admin passcode (default: <code>2027</code>):</p>
        <div style="display:flex;gap:0.5rem;">
          <input id="adminPinInput" type="password" placeholder="Passcode" style="flex:1;" />
          <button id="adminLoginBtn" class="btn-primary" type="button">Unlock</button>
        </div>
        <div id="adminPinErr" style="color:var(--danger);font-size:0.82rem;margin-top:0.35rem;"></div>
      </div>
      <div id="adminControls" class="hidden">
        <h3 style="margin:0.75rem 0 0.35rem;font-size:0.95rem;color:var(--accent);">Manage Proxied Websites</h3>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.4rem;">
          <input id="adminSiteLabel" type="text" placeholder="Label" style="flex:1 1 110px;" />
          <input id="adminSiteUrl" type="url" placeholder="https://..." style="flex:2 1 170px;" />
          <button id="adminAddSiteBtn" type="button">Add</button>
        </div>
        <div id="adminSiteList"></div>

        <h3 style="margin:0.85rem 0 0.35rem;font-size:0.95rem;color:var(--accent);">Manage People / Users</h3>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.4rem;">
          <input id="adminPersonInput" type="text" placeholder="Name or IP" style="flex:1;" />
          <button id="adminBanBtn" type="button">Ban</button>
        </div>
        <div id="adminBanList"></div>
      </div>
      <div style="margin-top:1rem;text-align:right;">
        <button id="closeAdminBtn" class="btn-muted" type="button">Close</button>
      </div>
    </div>
  </div>

  <div id="settingsModal" class="modal-backdrop hidden">
    <div class="modal-card">
      <h2 style="margin:0 0 0.5rem;color:var(--gold);">Settings</h2>
      <label class="setting-row"><span>Enable AI (FreeLLMAPI)</span><input id="setAiEnabled" type="checkbox" checked /></label>
      <label class="setting-row"><span>Focus Mode (disables Luke 24:54 trigger)</span><input id="setFocusMode" type="checkbox" /></label>
      <div style="margin-top:0.75rem;">
        <div style="font-size:0.8rem;color:var(--muted);margin-bottom:0.25rem;">FreeLLMAPI URL</div>
        <input id="setApiUrl" type="url" style="width:100%;" placeholder="http://127.0.0.1:31415/v1/chat/completions" />
      </div>
      <div style="margin-top:0.55rem;">
        <div style="font-size:0.8rem;color:var(--muted);margin-bottom:0.25rem;">FreeLLMAPI Key (stored locally in your browser)</div>
        <input id="setApiKey" type="password" style="width:100%;" placeholder="freellmapi-..." />
      </div>
      <div style="margin-top:0.85rem;display:flex;gap:0.5rem;flex-wrap:wrap;">
        <button id="clearHistoryBtn" class="btn-muted" type="button">Clear History</button>
        <button id="saveSettingsBtn" class="btn-primary" type="button">Save Settings</button>
        <button id="closeSettingsBtn" class="btn-muted" type="button">Close</button>
      </div>
      <div id="settingsStatus" class="status-note"></div>
    </div>
  </div>

  <div id="portalView" class="hidden">
    <iframe id="targetFrame" src="" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock" allowfullscreen></iframe>
    <div id="dock">
      <select id="targetSelect" aria-label="Destination"></select>
      <button id="dockWarningBtn" class="hidden" type="button" style="border-color:var(--danger);color:#fca5a5;">Warning</button>
      <button id="backBibleBtn" type="button">Bible</button>
      <button id="reloadFrameBtn" type="button">Reload</button>
    </div>
  </div>

  <script>
    (function() {
      const BOOKS = ${booksJson};
      const DEFAULT_TARGETS = ${targetListJson};
      const CLIENT_IP = ${JSON.stringify(clientIp)};
      const LS_SETTINGS = "ny_bible_settings";
      const LS_HISTORY = "ny_bible_recent";
      const LS_STREAK = "ny_bible_streak";
      const LS_CUSTOM_SITES = "ny_bible_custom_sites";
      const LS_BANNED = "ny_bible_banned";

      let settings = Object.assign({
        aiEnabled: true,
        focusMode: false,
        apiUrl: "http://127.0.0.1:31415/v1/chat/completions",
        apiKey: ""
      }, JSON.parse(localStorage.getItem(LS_SETTINGS) || "{}"));

      let currentBook = BOOKS[0];
      let currentChapter = 1;
      let currentVerses = [];
      let activeVerse = null;
      let chatHistory = [];

      const bookSelect = document.getElementById("bookSelect");
      const chapterSelect = document.getElementById("chapterSelect");
      const searchInput = document.getElementById("searchInput");
      const passageTitle = document.getElementById("passageTitle");
      const versesList = document.getElementById("versesList");
      const readerView = document.getElementById("readerView");
      const versePageView = document.getElementById("versePageView");
      const recentContainer = document.getElementById("recentContainer");
      const recentBar = document.getElementById("recentBar");
      const vpTitle = document.getElementById("vpTitle");
      const vpText = document.getElementById("vpText");
      const vpArtBox = document.getElementById("vpArtBox");
      const aiSection = document.getElementById("aiSection");
      const aiSummaryText = document.getElementById("aiSummaryText");
      const chatLog = document.getElementById("chatLog");
      const ascensionModal = document.getElementById("ascensionModal");
      const adminModal = document.getElementById("adminModal");
      const settingsModal = document.getElementById("settingsModal");
      const portalView = document.getElementById("portalView");
      const targetFrame = document.getElementById("targetFrame");
      const targetSelect = document.getElementById("targetSelect");
      const dockWarningBtn = document.getElementById("dockWarningBtn");

      function updateStreak() {
        const today = new Date().toISOString().slice(0, 10);
        let data = JSON.parse(localStorage.getItem(LS_STREAK) || '{"count":1,"last":""}');
        if (data.last !== today) {
          const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
          data.count = (data.last === y) ? (data.count + 1) : 1;
          data.last = today;
          localStorage.setItem(LS_STREAK, JSON.stringify(data));
        }
        document.getElementById("streakBadge").textContent = "Streak: " + data.count + (data.count === 1 ? " day" : " days");
      }
      updateStreak();

      function getAllTargets() {
        const extra = JSON.parse(localStorage.getItem(LS_CUSTOM_SITES) || "[]");
        return DEFAULT_TARGETS.concat(extra);
      }

      function populateTargets() {
        targetSelect.innerHTML = "";
        getAllTargets().forEach((t) => {
          const o = document.createElement("option");
          o.value = t.url;
          o.textContent = t.label;
          o.dataset.note = t.note || "";
          targetSelect.appendChild(o);
        });
      }
      populateTargets();

      function syncWarningBtn() {
        const opt = targetSelect.options[targetSelect.selectedIndex];
        const note = opt ? (opt.dataset.note || "") : "";
        if (note && note.toLowerCase().includes("warning")) {
          dockWarningBtn.classList.remove("hidden");
          dockWarningBtn.onclick = () => alert(note);
        } else {
          dockWarningBtn.classList.add("hidden");
        }
      }

      function renderRecent() {
        const list = JSON.parse(localStorage.getItem(LS_HISTORY) || "[]");
        if (!list.length) { recentContainer.classList.add("hidden"); return; }
        recentContainer.classList.remove("hidden");
        recentBar.innerHTML = list.map((item) => '<button type="button" class="recent-chip" data-book="' + item.bookId + '" data-chap="' + item.chap + '">' + item.label + '</button>').join("");
      }
      recentBar.addEventListener("click", (e) => {
        const btn = e.target.closest(".recent-chip");
        if (!btn) return;
        const b = BOOKS.find((x) => x.id === btn.dataset.book) || BOOKS[0];
        loadChapter(b, Number(btn.dataset.chap) || 1);
      });
      renderRecent();

      function pushRecent(book, chap) {
        let list = JSON.parse(localStorage.getItem(LS_HISTORY) || "[]");
        const label = book.name + " " + chap;
        list = list.filter((x) => x.label !== label);
        list.unshift({ bookId: book.id, chap, label });
        localStorage.setItem(LS_HISTORY, JSON.stringify(list.slice(0, 6)));
        renderRecent();
      }

      BOOKS.forEach((b) => {
        const o = document.createElement("option");
        o.value = b.id;
        o.textContent = b.name;
        bookSelect.appendChild(o);
      });

      function populateChapters(book, chap) {
        chapterSelect.innerHTML = "";
        for (let i = 1; i <= book.chapters; i++) {
          const o = document.createElement("option");
          o.value = i;
          o.textContent = "Chapter " + i;
          if (i === chap) o.selected = true;
          chapterSelect.appendChild(o);
        }
      }

      async function loadChapter(book, chap) {
        currentBook = book;
        currentChapter = chap;
        bookSelect.value = book.id;
        populateChapters(book, chap);
        passageTitle.textContent = book.name + " " + chap;
        versesList.textContent = "Loading scripture...";
        pushRecent(book, chap);
        try {
          const res = await fetch("https://bible-api.com/" + encodeURIComponent(book.name + " " + chap));
          const data = await res.json();
          currentVerses = Array.isArray(data.verses) ? data.verses : [];
        } catch {
          currentVerses = [];
        }
        if (book.id === "luke" && chap === 24 && !currentVerses.some((v) => v.verse === 54)) {
          currentVerses.push({ verse: 54, text: "And looking unto the cross, the light of the New Year shone upon them." });
        }
        renderVerses();
      }

      function renderVerses() {
        const q = (searchInput.value || "").trim().toLowerCase();
        const filtered = q ? currentVerses.filter((v) => v.text.toLowerCase().includes(q)) : currentVerses;
        if (!filtered.length) { versesList.textContent = "No matching verses."; return; }
        versesList.innerHTML = filtered.map((v) => '<div class="verse-row" data-v="' + v.verse + '"><span class="verse-num">' + v.verse + '</span>' + v.text + '</div>').join("");
      }

      versesList.addEventListener("click", (e) => {
        const row = e.target.closest(".verse-row");
        if (!row) return;
        const vNum = Number(row.dataset.v);
        const found = currentVerses.find((v) => v.verse === vNum);
        if (found) openVersePage(currentBook, currentChapter, found);
      });

      function openVersePage(book, chap, verseObj) {
        activeVerse = { book, chap, verse: verseObj.verse, text: verseObj.text };
        chatHistory = [];
        chatLog.innerHTML = "";
        aiSection.classList.add("hidden");
        readerView.classList.add("hidden");
        versePageView.classList.remove("hidden");
        vpTitle.textContent = book.name + " " + chap + ":" + verseObj.verse;
        vpText.textContent = verseObj.text;
        const isLuke2454 = book.id === "luke" && chap === 24 && verseObj.verse === 54;
        if (isLuke2454) {
          vpArtBox.innerHTML = '<svg viewBox="0 0 260 150" width="260" height="150"><rect width="260" height="150" rx="10" fill="#0f172a"/><circle cx="130" cy="40" r="32" fill="#facc15" opacity="0.2"/><g id="crossTrigger" style="cursor:pointer;"><rect x="122" y="20" width="16" height="110" rx="3" fill="#8b5a2b"/><rect x="86" y="48" width="88" height="15" rx="3" fill="#8b5a2b"/></g><text x="130" y="142" text-anchor="middle" fill="#a3b2d9" font-size="11">Click the cross</text></svg>';
          const crossEl = document.getElementById("crossTrigger");
          if (crossEl) {
            crossEl.addEventListener("click", () => {
              if (settings.focusMode) { alert("Focus Mode is enabled."); return; }
              ascensionModal.classList.remove("hidden");
            });
          }
        } else {
          vpArtBox.innerHTML = '<svg viewBox="0 0 260 130" width="260" height="130"><rect width="260" height="130" rx="10" fill="#0f172a"/><path d="M0 95 Q130 55 260 95 L260 130 L0 130 Z" fill="#1e293b"/><circle cx="130" cy="46" r="22" fill="#facc15" opacity="0.75"/><text x="130" y="114" text-anchor="middle" fill="#e2e8f0" font-size="12">' + book.name + " " + chap + ":" + verseObj.verse + '</text></svg>';
        }
      }

      document.getElementById("backToChapterBtn").addEventListener("click", () => {
        versePageView.classList.add("hidden");
        readerView.classList.remove("hidden");
      });

      async function callFreeLLM(messages) {
        if (!settings.aiEnabled) return "AI is turned off in Settings.";
        try {
          const headers = { "Content-Type": "application/json" };
          if (settings.apiKey) headers["Authorization"] = "Bearer " + settings.apiKey;
          const res = await fetch(settings.apiUrl, {
            method: "POST",
            headers,
            body: JSON.stringify({ model: "auto", messages })
          });
          if (!res.ok) return "FreeLLMAPI returned HTTP " + res.status + ". Check your URL/key or VPN.";
          const data = await res.json();
          return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "No response.";
        } catch (err) {
          return "Could not reach FreeLLMAPI at " + settings.apiUrl + " (" + err.message + ").";
        }
      }

      document.getElementById("wantMoreBtn").addEventListener("click", async () => {
        if (!activeVerse) return;
        aiSection.classList.remove("hidden");
        aiSummaryText.textContent = "Generating AI summary...";
        const reply = await callFreeLLM([
          { role: "system", content: "You are a concise, helpful Bible study assistant." },
          { role: "user", content: "Briefly summarize the meaning of " + activeVerse.book.name + " " + activeVerse.chap + ":" + activeVerse.verse + ": " + activeVerse.text }
        ]);
        aiSummaryText.textContent = reply;
      });

      document.getElementById("chatForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.getElementById("chatInput");
        const q = input.value.trim();
        if (!q || !activeVerse) return;
        input.value = "";
        chatLog.innerHTML += '<div class="chat-msg chat-user">' + q + '</div>';
        chatHistory.push({ role: "user", content: q });
        const reply = await callFreeLLM([
          { role: "system", content: "Answer questions about " + activeVerse.book.name + " " + activeVerse.chap + ":" + activeVerse.verse + "." },
          ...chatHistory
        ]);
        chatHistory.push({ role: "assistant", content: reply });
        chatLog.innerHTML += '<div class="chat-msg chat-ai">' + reply + '</div>';
        chatLog.scrollTop = chatLog.scrollHeight;
      });

      document.getElementById("chooseUserBtn").addEventListener("click", () => {
        const banned = JSON.parse(localStorage.getItem(LS_BANNED) || "[]");
        if (banned.includes(CLIENT_IP)) { alert("You are banned from this portal."); return; }
        ascensionModal.classList.add("hidden");
        portalView.classList.remove("hidden");
        targetFrame.src = targetSelect.value;
        syncWarningBtn();
      });

      document.getElementById("chooseAdminBtn").addEventListener("click", () => {
        ascensionModal.classList.add("hidden");
        adminModal.classList.remove("hidden");
      });

      document.getElementById("closeAscensionBtn").addEventListener("click", () => ascensionModal.classList.add("hidden"));
      document.getElementById("closeAdminBtn").addEventListener("click", () => adminModal.classList.add("hidden"));
      document.getElementById("backBibleBtn").addEventListener("click", () => {
        portalView.classList.add("hidden");
        targetFrame.src = "";
      });
      document.getElementById("reloadFrameBtn").addEventListener("click", () => { targetFrame.src = targetSelect.value; });
      targetSelect.addEventListener("change", () => { targetFrame.src = targetSelect.value; syncWarningBtn(); });

      document.getElementById("adminLoginBtn").addEventListener("click", () => {
        const pin = document.getElementById("adminPinInput").value.trim();
        if (pin === "2027") {
          document.getElementById("adminPinBox").classList.add("hidden");
          document.getElementById("adminControls").classList.remove("hidden");
          renderAdminLists();
        } else {
          document.getElementById("adminPinErr").textContent = "Wrong passcode.";
        }
      });

      function renderAdminLists() {
        const extra = JSON.parse(localStorage.getItem(LS_CUSTOM_SITES) || "[]");
        document.getElementById("adminSiteList").innerHTML = extra.map((s, i) =>
          '<div class="admin-list-item"><span>' + s.label + '</span><button type="button" data-rm-site="' + i + '">Remove</button></div>'
        ).join("");
        const banned = JSON.parse(localStorage.getItem(LS_BANNED) || "[]");
        document.getElementById("adminBanList").innerHTML = banned.map((p, i) =>
          '<div class="admin-list-item"><span>' + p + '</span><button type="button" data-rm-ban="' + i + '">Unban</button></div>'
        ).join("");
      }

      document.getElementById("adminAddSiteBtn").addEventListener("click", () => {
        const label = document.getElementById("adminSiteLabel").value.trim();
        const url = document.getElementById("adminSiteUrl").value.trim();
        if (!label || !url) return;
        const extra = JSON.parse(localStorage.getItem(LS_CUSTOM_SITES) || "[]");
        extra.push({ key: label.toLowerCase().replace(/[^a-z0-9]/g, ""), label, url, note: "" });
        localStorage.setItem(LS_CUSTOM_SITES, JSON.stringify(extra));
        document.getElementById("adminSiteLabel").value = "";
        document.getElementById("adminSiteUrl").value = "";
        populateTargets();
        renderAdminLists();
      });

      document.getElementById("adminSiteList").addEventListener("click", (e) => {
        const idx = e.target.dataset.rmSite;
        if (idx === undefined) return;
        const extra = JSON.parse(localStorage.getItem(LS_CUSTOM_SITES) || "[]");
        extra.splice(Number(idx), 1);
        localStorage.setItem(LS_CUSTOM_SITES, JSON.stringify(extra));
        populateTargets();
        renderAdminLists();
      });

      document.getElementById("adminBanBtn").addEventListener("click", () => {
        const val = document.getElementById("adminPersonInput").value.trim();
        if (!val) return;
        const banned = JSON.parse(localStorage.getItem(LS_BANNED) || "[]");
        if (!banned.includes(val)) banned.push(val);
        localStorage.setItem(LS_BANNED, JSON.stringify(banned));
        document.getElementById("adminPersonInput").value = "";
        renderAdminLists();
      });

      document.getElementById("adminBanList").addEventListener("click", (e) => {
        const idx = e.target.dataset.rmBan;
        if (idx === undefined) return;
        const banned = JSON.parse(localStorage.getItem(LS_BANNED) || "[]");
        banned.splice(Number(idx), 1);
        localStorage.setItem(LS_BANNED, JSON.stringify(banned));
        renderAdminLists();
      });

      document.getElementById("openSettingsBtn").addEventListener("click", () => {
        document.getElementById("setAiEnabled").checked = settings.aiEnabled;
        document.getElementById("setFocusMode").checked = settings.focusMode;
        document.getElementById("setApiUrl").value = settings.apiUrl;
        document.getElementById("setApiKey").value = settings.apiKey;
        document.getElementById("settingsStatus").textContent = "";
        settingsModal.classList.remove("hidden");
      });
      document.getElementById("saveSettingsBtn").addEventListener("click", () => {
        settings.aiEnabled = document.getElementById("setAiEnabled").checked;
        settings.focusMode = document.getElementById("setFocusMode").checked;
        settings.apiUrl = document.getElementById("setApiUrl").value.trim() || "http://127.0.0.1:31415/v1/chat/completions";
        settings.apiKey = document.getElementById("setApiKey").value.trim();
        localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
        document.getElementById("settingsStatus").textContent = "Saved!";
      });
      document.getElementById("clearHistoryBtn").addEventListener("click", () => {
        localStorage.removeItem(LS_HISTORY);
        renderRecent();
        document.getElementById("settingsStatus").textContent = "History cleared.";
      });
      document.getElementById("closeSettingsBtn").addEventListener("click", () => settingsModal.classList.add("hidden"));

      document.getElementById("votdRef").addEventListener("click", () => {
        const jer = BOOKS.find((b) => b.id === "jeremiah");
        if (jer) loadChapter(jer, 29);
      });
      bookSelect.addEventListener("change", () => loadChapter(BOOKS.find((b) => b.id === bookSelect.value) || BOOKS[0], 1));
      chapterSelect.addEventListener("change", () => loadChapter(currentBook, Number(chapterSelect.value) || 1));
      searchInput.addEventListener("input", renderVerses);
      document.getElementById("prevChapBtn").addEventListener("click", () => {
        if (currentChapter > 1) loadChapter(currentBook, currentChapter - 1);
      });
      document.getElementById("nextChapBtn").addEventListener("click", () => {
        if (currentChapter < currentBook.chapters) loadChapter(currentBook, currentChapter + 1);
      });

      loadChapter(BOOKS[0], 1);
    })();
  </script>
</body>
</html>`;
}
