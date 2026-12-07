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
    note: "Merry Christmas and have a Happy New Year!"
  },
  larpgpt: {
    label: "LarpGPT",
    origin: "https://larpgpt.com",
    hosts: ["larpgpt.com", "www.larpgpt.com"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  cork7: {
    label: "Cork7",
    origin: "https://cork7.com",
    hosts: ["cork7.com", "www.cork7.com"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  coolmath: {
    label: "Coolmath Games",
    origin: "https://www.coolmathgames.com",
    hosts: ["coolmathgames.com", "www.coolmathgames.com", "games.coolmathgames.com", "m.coolmathgames.com"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  jacksonhagen: {
    label: "Jackson Hagen",
    origin: "https://jacksonhagen.vercel.app",
    hosts: ["jacksonhagen.vercel.app"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  cloudmoon: {
    label: "CloudMoon",
    origin: "https://cloudmoon-project.hjass2865.workers.dev",
    hosts: ["cloudmoon-project.hjass2865.workers.dev"],
    note: "Merry Christmas and have a Happy New Year! Requires a mobile data connection to work; never streams from 2610moon.firebaseapp.com."
  },
  akinator: {
    label: "Akinator",
    origin: "https://en.akinator.com/",
    hosts: ["akinator.com", "www.akinator.com", "en.akinator.com"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  duckmath: {
    label: "DuckMath",
    origin: "https://duckmath.org",
    hosts: ["duckmath.org", "www.duckmath.org"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  classroomgame: {
    label: "Classroom Games",
    origin: "https://classroomgame.github.io",
    hosts: ["classroomgame.github.io"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  poki: {
    label: "Poki",
    origin: "https://poki.com",
    hosts: ["poki.com", "www.poki.com", "game-cdn.poki.com", "a.poki-cdn.com"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  crazygames: {
    label: "CrazyGames",
    origin: "https://www.crazygames.com",
    hosts: ["crazygames.com", "www.crazygames.com", "games.crazygames.com", "builds.crazygames.com"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  itchio: {
    label: "itch.io Web Games",
    origin: "https://itch.io/games/platform-web",
    hosts: ["itch.io", "www.itch.io", "html.itch.zone", "itch.zone"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  nealfun: {
    label: "Neal.fun",
    origin: "https://neal.fun",
    hosts: ["neal.fun", "www.neal.fun"],
    note: "Merry Christmas and have a Happy New Year!"
  },
  polytrack: {
    label: "PolyTrack",
    origin: "https://www.kodub.com/apps/polytrack",
    hosts: ["kodub.com", "www.kodub.com"],
    note: "Merry Christmas and have a Happy New Year!"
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
      return new Response(getChristmasBiblePortalHTML(clientIp), {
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
  const joinedPath =
    baseUrl.pathname && baseUrl.pathname !== "/"
      ? baseUrl.pathname.replace(/\/+$/, "") + cleanSubPath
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
      "      if(isAllowedHost(p.hostname)){",
      "        return ROUTE_PREFIX + p.pathname + p.search;",
      "      }",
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
      "  history.pushState = function(state, title, url){",
      "    return origPushState.call(this, state, title, prefixRoute(url));",
      "  };",
      "  const origReplaceState = history.replaceState;",
      "  history.replaceState = function(state, title, url){",
      "    return origReplaceState.call(this, state, title, prefixRoute(url));",
      "  };",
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
      "  window.open = function(u){",
      "    const mapped = mapUrl(u);",
      "    if(mapped) window.location.href = mapped;",
      "    return null;",
      "  };",
      "  document.addEventListener('click', function(e){",
      "    const a = e.target.closest('a[href]');",
      "    if(!a) return;",
      "    const mapped = mapUrl(a.getAttribute('href'));",
      "    if(mapped === null){",
      "      e.preventDefault();",
      "      e.stopImmediatePropagation();",
      "      return;",
      "    }",
      "    if(mapped && mapped !== a.getAttribute('href')){",
      "      e.preventDefault();",
      "      window.location.href = mapped;",
      "    }",
      "  }, true);",
      "})();",
      "</" + "script>"
    ].join("");

    html = html.replace(/\s+(?:integrity|nonce)=["'][^"']*["']/gi, "");
    html = rewriteHtmlAttributes(html, targetKey, targetUrl.toString(), allowedHosts);

    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (m) => m + clientShim);
    } else {
      html = clientShim + html;
    }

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

function getChristmasBiblePortalHTML(clientIp) {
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
      note: cfg.note || "Merry Christmas and have a Happy New Year!",
      url: `${PROXY_PREFIX}/${key}/`
    }))
  );

  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />',
    "  <title>Christmas Bible</title>",
    "  <style>",
    "    :root { --bg: #0b1510; --surface: #12241b; --surface-2: #183024; --text: #f1f7f3; --muted: #9eb9ab; --accent: #facc15; --crimson: #ef4444; --pine: #22c55e; --border: #254636; --danger: #ef4444; --warn: #f59e0b; }",
    "    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }",
    '    body { margin: 0; min-height: 100dvh; font-family: Georgia, "Times New Roman", serif; background: radial-gradient(circle at top, #173326 0%, var(--bg) 72%); color: var(--text); line-height: 1.75; }',
    "    #readerView { display: block; }",
    "    #readerView.hidden { display: none; }",
    "    header { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.65rem; padding: 0.8rem 1rem; background: rgba(18, 36, 27, 0.96); border-bottom: 1px solid var(--border); font-family: system-ui, -apple-system, sans-serif; }",
    "    .brand { font-size: 1.05rem; font-weight: 800; letter-spacing: 0.08em; color: var(--accent); }",
    "    .controls { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; width: 100%; }",
    "    select, input, button { min-height: 44px; background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 0.5rem 0.75rem; border-radius: 8px; font-size: 16px; }",
    "    select { flex: 1 1 120px; }",
    "    #filterInput { flex: 2 1 180px; }",
    "    select:focus, input:focus { outline: none; border-color: var(--accent); }",
    "    button { cursor: pointer; border-color: var(--accent); color: var(--accent); font-weight: 600; touch-action: manipulation; transition: background 0.15s; }",
    "    button:hover, button:active { background: rgba(250, 204, 21, 0.16); }",
    "    main { max-width: 760px; margin: 1.25rem auto; padding: 0 1rem calc(4.5rem + env(safe-area-inset-bottom)); }",
    "    .chapter-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding-bottom: 0.6rem; margin-bottom: 1rem; }",
    "    h1 { margin: 0; font-weight: 400; font-size: 1.55rem; color: var(--accent); }",
    "    .nav-btns { display: flex; gap: 0.45rem; font-family: system-ui, sans-serif; }",
    "    .nav-btns button { min-height: 40px; padding: 0.35rem 0.75rem; font-size: 14px; }",
    "    .verse { margin: 0.45rem 0; padding: 0.4rem 0.55rem; border-radius: 6px; cursor: pointer; touch-action: manipulation; transition: background 0.12s; }",
    "    .verse:hover, .verse:active { background: rgba(255, 255, 255, 0.05); }",
    "    .verse.xmas-note { border-left: 3px solid var(--accent); background: rgba(250, 204, 21, 0.08); color: var(--accent); font-style: italic; }",
    "    .verse-num { font-family: system-ui, sans-serif; font-size: 0.74rem; font-weight: 600; color: var(--accent); vertical-align: super; margin-right: 0.4rem; user-select: none; }",
    "    #portalView { display: none; position: fixed; inset: 0; width: 100%; height: 100dvh; background: var(--bg); z-index: 50; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; }",
    "    #portalView.active { display: block; }",
    "    #gamesHubView { display: none; position: fixed; inset: 0; width: 100%; height: 100dvh; background: var(--bg); z-index: 55; overflow-y: auto; padding: 1.25rem 1rem 5rem; font-family: system-ui, -apple-system, sans-serif; }",
    "    #gamesHubView.active { display: block; }",
    "    .hub-wrap { max-width: 1120px; margin: 0 auto; }",
    "    .hub-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 0.85rem 1rem; margin-bottom: 1rem; }",
    "    .hub-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr)); gap: 0.8rem; }",
    "    .hub-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 0.85rem; display: flex; flex-direction: column; justify-content: space-between; gap: 0.65rem; }",
    "    .hub-card h3 { margin: 0 0 0.25rem; font-size: 0.96rem; color: var(--accent); }",
    "    .hub-meta { font-size: 0.75rem; color: var(--muted); word-break: break-all; }",
    "    .hub-warn { font-size: 0.75rem; color: var(--accent); font-weight: 600; margin-top: 0.3rem; }",
    "    #namePromptBox, #warningScreen, #settingsModal { display: none; align-items: center; justify-content: center; width: 100%; height: 100%; padding: 1.25rem; background: radial-gradient(circle at top, #183326 0%, #0b1510 72%); }",
    "    #settingsModal { position: fixed; inset: 0; z-index: 2147483646; background: rgba(11, 21, 16, 0.9); }",
    "    #namePromptBox.active, #warningScreen.active, #settingsModal.active { display: flex; }",
    "    .warning-card { width: 100%; max-width: 480px; background: var(--surface); border: 1px solid var(--warn); border-radius: 14px; padding: 1.5rem; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6); }",
    "    .warning-badge { display: inline-block; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--warn); background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.4); padding: 0.25rem 0.6rem; border-radius: 999px; margin-bottom: 0.75rem; }",
    "    .warning-card h2 { margin: 0 0 0.6rem; font-size: 1.3rem; color: var(--text); }",
    "    .warning-card p { margin: 0 0 1.25rem; font-size: 0.92rem; color: var(--muted); line-height: 1.55; }",
    "    .setting-row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.65rem 0; border-bottom: 1px solid var(--border); font-size: 0.9rem; color: var(--text); }",
    "    .setting-row:last-of-type { border-bottom: none; margin-bottom: 1rem; }",
    "    .setting-row input[type=\"checkbox\"] { width: 20px; height: 20px; min-height: 20px; accent-color: var(--accent); cursor: pointer; }",
    "    .warning-actions { display: flex; flex-direction: column; gap: 0.65rem; }",
    "    #acceptTermsBtn, #nameSubmitBtn, #saveSettingsBtn { background: var(--accent); color: #0b1510; border-color: var(--accent); font-size: 15px; }",
    "    #cancelWarningBtn, #nameCancelBtn, #closeSettingsBtn, .secondary-btn { background: transparent; color: var(--muted); border-color: var(--border); font-size: 14px; }",
    "    #targetFrame { display: none; width: 100%; height: 100%; border: none; background: #ffffff; }",
    "    #targetFrame.active { display: block; }",
    "    #dock { position: fixed; bottom: calc(14px + env(safe-area-inset-bottom)); right: calc(14px + env(safe-area-inset-right)); z-index: 2147483647; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }",
    "    #dock.controls-hidden .dock-collapsible { display: none; }",
    "    #targetSelect, #cdnSelect { min-height: 42px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--accent); background: rgba(18, 36, 27, 0.95); color: var(--text); font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 600; }",
    "    .dock-btn { min-height: 42px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--accent); background: rgba(18, 36, 27, 0.95); color: var(--accent); font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 600; cursor: pointer; backdrop-filter: blur(6px); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); touch-action: manipulation; }",
    "    #banScreen { display: none; position: fixed; inset: 0; z-index: 2147483647; background: rgba(11, 21, 16, 0.98); align-items: center; justify-content: center; padding: 1.25rem; font-family: system-ui, -apple-system, sans-serif; }",
    "    #banScreen.active { display: flex; }",
    "    .ban-card { width: 100%; max-width: 460px; background: var(--surface); border: 1px solid var(--danger); border-radius: 14px; padding: 1.5rem; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.75); }",
    "    .ban-card h2 { margin: 0 0 0.6rem; font-size: 1.25rem; color: var(--danger); }",
    "    .ban-card p { margin: 0; font-size: 0.95rem; color: var(--text); line-height: 1.55; }",
    "    .gate-err { color: var(--danger); font-size: 0.85rem; min-height: 1.1em; margin-top: 0.5rem; }",
    "    @media (min-width: 640px) {",
    "      header { padding: 0.9rem 1.75rem; }",
    "      .controls { width: auto; }",
    "      select, input, button { font-size: 0.9rem; min-height: 38px; }",
    "      main { margin: 2.25rem auto; padding: 0 1.5rem 5rem; }",
    "      h1 { font-size: 1.85rem; }",
    "      .warning-actions { flex-direction: row-reverse; }",
    "      .warning-actions button { flex: 1; }",
    "    }",
    "  </style>",
    "</head>",
    "<body>",
    '  <div id="banScreen" role="alertdialog" aria-modal="true">',
    '    <div class="ban-card">',
    "      <h2>Access Denied</h2>",
    "      <p>You have been banned from this website due to not complying with the terms and conditions.</p>",
    "    </div>",
    "  </div>",
    '  <div id="readerView">',
    "    <header>",
    '      <div class="brand">CHRISTMAS BIBLE</div>',
    '      <div class="controls">',
    '        <select id="bookSelect" aria-label="Book"></select>',
    '        <select id="chapterSelect" aria-label="Chapter"></select>',
    '        <input id="filterInput" type="search" placeholder="Filter verses..." aria-label="Filter verses" />',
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
    '  <div id="gamesHubView" aria-label="Games Multi-CDN Hub">',
    '    <div class="hub-wrap">',
    '      <div class="hub-top">',
    "        <div>",
    '          <strong style="color:var(--accent)">Christmas Games Hub (Multi-CDN)</strong>',
    '          <div id="cdnStatusLine" class="hub-meta">Active CDN: jsDelivr — Auto switcher ready</div>',
    "        </div>",
    '        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center">',
    '          <select id="cdnSelect" aria-label="CDN Switcher">',
    '            <option value="auto">Auto CDN Switcher</option>',
    '            <option value="jsdelivr">jsDelivr (cdn.jsdelivr.net)</option>',
    '            <option value="fastly">Fastly (fastly.jsdelivr.net)</option>',
    '            <option value="gcore">Gcore (gcore.jsdelivr.net)</option>',
    '            <option value="githubRaw">GitHub Raw</option>',
    "          </select>",
    '          <button id="switchCdnNowBtn" type="button">Switch CDN</button>',
    '          <button id="closeGamesHubBtn" type="button">Back</button>',
    "        </div>",
    "      </div>",
    '      <div class="hub-grid" id="gamesHubGrid"></div>',
    "    </div>",
    "  </div>",
    '  <div id="portalView" aria-label="Embedded Portal">',
    '    <div id="namePromptBox" role="dialog" aria-modal="true" aria-labelledby="namePromptTitle">',
    '      <div class="warning-card" style="border-color:var(--accent)">',
    '        <div class="warning-badge" style="color:var(--accent);background:rgba(250,204,21,0.14);border-color:rgba(250,204,21,0.4)">Verification</div>',
    '        <h2 id="namePromptTitle">Enter Your Name</h2>',
    "        <p>Merry Christmas and have a Happy New Year! Please enter your name before continuing.</p>",
    '        <form id="namePromptForm" class="warning-actions" style="flex-direction:column">',
    '          <input id="portalNameInput" type="text" maxlength="60" placeholder="Your name" required />',
    '          <div class="warning-actions">',
    '            <button id="nameSubmitBtn" type="submit">Continue</button>',
    '            <button id="nameCancelBtn" type="button">Back to Bible</button>',
    "          </div>",
    "        </form>",
    '        <div id="portalNameErr" class="gate-err"></div>',
    "      </div>",
    "    </div>",
    '    <div id="warningScreen" role="dialog" aria-modal="true" aria-labelledby="warningTitle">',
    '      <div class="warning-card">',
    '        <div class="warning-badge">Merry Christmas &amp; Happy New Year!</div>',
    '        <h2 id="warningTitle">Merry Christmas and have a Happy New Year!</h2>',
    '        <p id="warningDetail">Merry Christmas and have a Happy New Year! Please review and accept the terms and conditions before continuing.</p>',
    '        <div class="warning-actions">',
    '          <button id="acceptTermsBtn" type="button">I Accept Terms and Conditions</button>',
    '          <button id="cancelWarningBtn" type="button">Back to Bible</button>',
    "        </div>",
    "      </div>",
    "    </div>",
    '    <div id="settingsModal" role="dialog" aria-modal="true" aria-labelledby="settingsTitle">',
    '      <div class="warning-card" style="border-color:var(--accent)">',
    '        <div class="warning-badge" style="color:var(--accent);background:rgba(250,204,21,0.14);border-color:rgba(250,204,21,0.4)">Settings</div>',
    '        <h2 id="settingsTitle">Portal Settings</h2>',
    '        <label class="setting-row"><span>Auto-hide dock controls in fullscreen</span><input id="autoHideFullscreenCheckbox" type="checkbox" checked /></label>',
    '        <label class="setting-row"><span>Remember terms acceptance for this session</span><input id="rememberTermsCheckbox" type="checkbox" checked /></label>',
    '        <div class="warning-actions" style="margin-bottom:0.65rem">',
    '          <button id="resetSavedNameBtn" class="secondary-btn" type="button">Change Saved Name</button>',
    "        </div>",
    '        <div class="warning-actions">',
    '          <button id="saveSettingsBtn" type="button">Save</button>',
    '          <button id="closeSettingsBtn" type="button">Close</button>',
    "        </div>",
    "      </div>",
    "    </div>",
    '    <iframe id="targetFrame" src="" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock" allow="accelerometer; camera; encrypted-media; geolocation; gyroscope; hid; microphone; midi; clipboard-read; clipboard-write; xr-spatial-tracking; gamepad; fullscreen" allowfullscreen></iframe>',
    '    <div id="dock">',
    '      <select id="targetSelect" class="dock-collapsible" aria-label="Portal Destination"></select>',
    '      <button id="gamesHubBtn" class="dock-btn dock-collapsible" type="button">Games</button>',
    '      <button id="bibleBtn" class="dock-btn dock-collapsible" type="button">Bible</button>',
    '      <button id="reloadBtn" class="dock-btn dock-collapsible" type="button">Reload</button>',
    '      <button id="fullscreenBtn" class="dock-btn dock-collapsible" type="button">Fullscreen</button>',
    '      <button id="settingsBtn" class="dock-btn dock-collapsible" type="button">Settings</button>',
    '      <button id="toggleControlsBtn" class="dock-btn" type="button" aria-pressed="false">Toggle Controls</button>',
    "    </div>",
    "  </div>",
    '  <script type="module">',
    '    import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";',
    '    import { getFirestore, doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";',
    "    const FIREBASE_CONFIG = " + JSON.stringify(FIREBASE_CONFIG) + ";",
    "    const CLIENT_IP = " + JSON.stringify(clientIp) + ";",
    "    let db = null;",
    "    try { db = getFirestore(initializeApp(FIREBASE_CONFIG)); } catch {}",
    '    const banScreen = document.getElementById("banScreen");',
    '    const readerView = document.getElementById("readerView");',
    '    const portalView = document.getElementById("portalView");',
    '    const gamesHubView = document.getElementById("gamesHubView");',
    '    const namePromptBox = document.getElementById("namePromptBox");',
    '    const warningScreen = document.getElementById("warningScreen");',
    '    const targetFrame = document.getElementById("targetFrame");',
    '    const namePromptForm = document.getElementById("namePromptForm");',
    '    const portalNameInput = document.getElementById("portalNameInput");',
    '    const portalNameErr = document.getElementById("portalNameErr");',
    "    function showBanScreen() {",
    "      targetFrame.classList.remove('active');",
    "      targetFrame.src = '';",
    "      gamesHubView.classList.remove('active');",
    "      banScreen.classList.add('active');",
    "    }",
    "    async function isIpBanned(ip) {",
    "      if (!db || !ip || ip === 'unknown') return false;",
    "      try {",
    "        const directSnap = await getDoc(doc(db, 'banned_users', ip));",
    "        if (directSnap.exists()) return true;",
    "        const encodedSnap = await getDoc(doc(db, 'banned_users', encodeURIComponent(ip)));",
    "        if (encodedSnap.exists()) return true;",
    "        const qSnap = await getDocs(query(collection(db, 'banned_users'), where('ip', '==', ip)));",
    "        return !qSnap.empty;",
    "      } catch { return false; }",
    "    }",
    "    window.handleLuke2454Trigger = async function() {",
    "      readerView.classList.add('hidden');",
    "      gamesHubView.classList.remove('active');",
    "      portalView.classList.add('active');",
    "      namePromptBox.classList.remove('active');",
    "      warningScreen.classList.remove('active');",
    "      targetFrame.classList.remove('active');",
    "      targetFrame.src = '';",
    "      if (await isIpBanned(CLIENT_IP)) { showBanScreen(); return; }",
    "      const localName = (localStorage.getItem('portal_user_name') || '').trim();",
    "      if (!localName) { namePromptBox.classList.add('active'); portalNameInput.focus(); return; }",
    "      window.openPortalAfterGate();",
    "    };",
    "    namePromptForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      const entered = (portalNameInput.value || '').trim();",
    "      if (!entered) { portalNameErr.textContent = 'Please enter your name.'; return; }",
    "      localStorage.setItem('portal_user_name', entered);",
    "      if (db && CLIENT_IP && CLIENT_IP !== 'unknown') {",
    "        try { await setDoc(doc(db, 'portal_users', encodeURIComponent(CLIENT_IP)), { name: entered, ip: CLIENT_IP, updatedAt: serverTimestamp() }, { merge: true }); } catch {}",
    "      }",
    "      namePromptBox.classList.remove('active');",
    "      window.openPortalAfterGate();",
    "    });",
    "    document.getElementById('nameCancelBtn').addEventListener('click', function() {",
    "      namePromptBox.classList.remove('active');",
    "      portalView.classList.remove('active');",
    "      readerView.classList.remove('hidden');",
    "    });",
    "  </" + "script>",
    "  <script>",
    "    (function () {",
    "      const BOOKS = " + booksJson + ";",
    "      const TARGETS_LIST = " + targetListJson + ";",
    '      const HOLIDAY_GREETING = "Merry Christmas and have a Happy New Year!";',
    "      const CDN_MAP = {",
    '        jsdelivr: { name: "jsDelivr", fmt: (o, r, b, p) => "https://cdn.jsdelivr.net/gh/" + o + "/" + r + "@" + b + "/" + p },',
    '        fastly: { name: "Fastly jsDelivr", fmt: (o, r, b, p) => "https://fastly.jsdelivr.net/gh/" + o + "/" + r + "@" + b + "/" + p },',
    '        gcore: { name: "Gcore jsDelivr", fmt: (o, r, b, p) => "https://gcore.jsdelivr.net/gh/" + o + "/" + r + "@" + b + "/" + p },',
    '        githubRaw: { name: "GitHub Raw", fmt: (o, r, b, p) => "https://raw.githubusercontent.com/" + o + "/" + r + "/" + b + "/" + p }',
    "      };",
    '      const CDN_ORDER = ["jsdelivr", "fastly", "gcore", "githubRaw"];',
    "      const GAMES_LIST = [",
    '        { title: "CloudMoon", directUrl: "https://cloudmoon-project.hjass2865.workers.dev/", note: "Requires mobile data connection; never streams from 2610moon.firebaseapp.com." },',
    '        { title: "1942", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/1942.html" },',
    '        { title: "1v1.LOL", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/1v1lol.html" },',
    '        { title: "2048", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/2048.html" },',
    '        { title: "2048 Cupcakes", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/2048cupcakes.html" },',
    '        { title: "8 Ball Pool", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/8ballpool.html" },',
    '        { title: "ADOFAI", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/ADOFAI.html" },',
    '        { title: "Ado Car Drifter", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/AdoCarDrifter.html" },',
    '        { title: "Among Us", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Amongus.html" },',
    '        { title: "Aquapark", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Aquapark.html" },',
    '        { title: "Attack Hole", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Attackhole.html" },',
    '        { title: "BBB Games", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/BBBgames.html" },',
    '        { title: "Backrooms", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Backrooms.html" },',
    '        { title: "Basketball Stars", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Basketballstars.html" },',
    '        { title: "Battle Sim", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Battlesim.html" },',
    '        { title: "BitLife", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/Bitlife.html" },',
    '        { title: "Real Survival Not Fake", owner: "CalcSolver", repo: "OctoArcade", branch: "main", path: "Games/RealSurvivalNotFake.html" },',
    '        { title: "3D Bowling (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "3d-bowling/index.html" },',
    '        { title: "8 Ball Classic (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "8-ball-classic/index.html" },',
    '        { title: "99 Balls 3D (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "99-balls-3d/index.html" },',
    '        { title: "Amaze (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "amaze/index.html" },',
    '        { title: "Angry Birds Showdown (index.html)", owner: "CalcSolver", repo: "youtube-playables", branch: "main", path: "angry-birds-showdown/index.html" }',
    "      ];",
    '      const bookSelect = document.getElementById("bookSelect");',
    '      const chapterSelect = document.getElementById("chapterSelect");',
    '      const filterInput = document.getElementById("filterInput");',
    '      const passageTitle = document.getElementById("passageTitle");',
    '      const versesContainer = document.getElementById("versesContainer");',
    '      const prevChap = document.getElementById("prevChap");',
    '      const nextChap = document.getElementById("nextChap");',
    '      const readerView = document.getElementById("readerView");',
    '      const portalView = document.getElementById("portalView");',
    '      const gamesHubView = document.getElementById("gamesHubView");',
    '      const warningScreen = document.getElementById("warningScreen");',
    '      const warningDetail = document.getElementById("warningDetail");',
    '      const settingsModal = document.getElementById("settingsModal");',
    '      const autoHideFullscreenCheckbox = document.getElementById("autoHideFullscreenCheckbox");',
    '      const rememberTermsCheckbox = document.getElementById("rememberTermsCheckbox");',
    '      const acceptTermsBtn = document.getElementById("acceptTermsBtn");',
    '      const cancelWarningBtn = document.getElementById("cancelWarningBtn");',
    '      const targetFrame = document.getElementById("targetFrame");',
    '      const targetSelect = document.getElementById("targetSelect");',
    '      const dock = document.getElementById("dock");',
    '      const toggleControlsBtn = document.getElementById("toggleControlsBtn");',
    '      const cdnSelect = document.getElementById("cdnSelect");',
    '      const cdnStatusLine = document.getElementById("cdnStatusLine");',
    '      const gamesHubGrid = document.getElementById("gamesHubGrid");',
    "      let currentVerses = [];",
    "      let currentBook = BOOKS[0];",
    "      let currentChapter = 1;",
    "      let termsAccepted = false;",
    "      let controlsHidden = false;",
    "      let autoHideFullscreen = true;",
    "      let rememberTerms = true;",
    '      let activeCdnKey = "jsdelivr";',
    "      let customFrameUrl = null;",
    "      let lastTriggerAt = 0;",
    "      function setControlsHidden(hidden) {",
    "        controlsHidden = Boolean(hidden);",
    "        dock.classList.toggle('controls-hidden', controlsHidden);",
    "        toggleControlsBtn.setAttribute('aria-pressed', controlsHidden ? 'true' : 'false');",
    "        toggleControlsBtn.textContent = controlsHidden ? 'Show Controls' : 'Toggle Controls';",
    "      }",
    "      toggleControlsBtn.addEventListener('click', function() { setControlsHidden(!controlsHidden); });",
    "      document.addEventListener('fullscreenchange', function() {",
    "        if (autoHideFullscreen) setControlsHidden(Boolean(document.fullscreenElement));",
    "      });",
    "      document.getElementById('settingsBtn').addEventListener('click', function() {",
    "        autoHideFullscreenCheckbox.checked = autoHideFullscreen;",
    "        rememberTermsCheckbox.checked = rememberTerms;",
    "        settingsModal.classList.add('active');",
    "      });",
    "      document.getElementById('saveSettingsBtn').addEventListener('click', function() {",
    "        autoHideFullscreen = Boolean(autoHideFullscreenCheckbox.checked);",
    "        rememberTerms = Boolean(rememberTermsCheckbox.checked);",
    "        if (!rememberTerms) termsAccepted = false;",
    "        settingsModal.classList.remove('active');",
    "      });",
    "      document.getElementById('closeSettingsBtn').addEventListener('click', function() { settingsModal.classList.remove('active'); });",
    "      document.getElementById('resetSavedNameBtn').addEventListener('click', function() {",
    "        try { localStorage.removeItem('portal_user_name'); } catch {}",
    "        settingsModal.classList.remove('active');",
    "        if (typeof window.handleLuke2454Trigger === 'function') window.handleLuke2454Trigger();",
    "      });",
    "      function isBlockedUrl(u) { return String(u || '').toLowerCase().includes('2610moon.firebaseapp.com'); }",
    "      TARGETS_LIST.forEach((t) => {",
    "        const opt = document.createElement('option');",
    "        opt.value = t.url;",
    "        opt.textContent = t.label;",
    "        targetSelect.appendChild(opt);",
    "      });",
    "      function getSelectedTargetObj() {",
    "        return TARGETS_LIST.find((t) => t.url === targetSelect.value) || TARGETS_LIST[0];",
    "      }",
    "      function loadSelectedTargetIntoFrame() {",
    "        if (customFrameUrl && !isBlockedUrl(customFrameUrl)) {",
    "          targetFrame.src = customFrameUrl;",
    "          targetFrame.classList.add('active');",
    "          return;",
    "        }",
    "        const t = getSelectedTargetObj();",
    "        targetFrame.src = t.url;",
    "        targetFrame.classList.add('active');",
    "      }",
    "      window.openPortalAfterGate = function() {",
    "        const t = getSelectedTargetObj();",
    "        warningDetail.textContent = HOLIDAY_GREETING + (t && t.note ? ' ' + t.note : '');",
    "        if (termsAccepted && rememberTerms) { warningScreen.classList.remove('active'); loadSelectedTargetIntoFrame(); }",
    "        else { warningScreen.classList.add('active'); targetFrame.classList.remove('active'); }",
    "      };",
    "      acceptTermsBtn.addEventListener('click', function() { termsAccepted = true; warningScreen.classList.remove('active'); loadSelectedTargetIntoFrame(); });",
    "      cancelWarningBtn.addEventListener('click', function() { warningScreen.classList.remove('active'); portalView.classList.remove('active'); readerView.classList.remove('hidden'); });",
    "      targetSelect.addEventListener('change', function() { customFrameUrl = null; const t = getSelectedTargetObj(); warningDetail.textContent = HOLIDAY_GREETING + (t && t.note ? ' ' + t.note : ''); if (!(termsAccepted && rememberTerms)) { targetFrame.classList.remove('active'); warningScreen.classList.add('active'); } else loadSelectedTargetIntoFrame(); });",
    "      document.getElementById('bibleBtn').addEventListener('click', function() { customFrameUrl = null; setControlsHidden(false); settingsModal.classList.remove('active'); targetFrame.src = ''; targetFrame.classList.remove('active'); warningScreen.classList.remove('active'); gamesHubView.classList.remove('active'); portalView.classList.remove('active'); readerView.classList.remove('hidden'); });",
    "      document.getElementById('reloadBtn').addEventListener('click', function() { if (!(termsAccepted && rememberTerms)) return; if (customFrameUrl) targetFrame.src = customFrameUrl; else targetFrame.src = targetSelect.value; targetFrame.classList.add('active'); });",
    "      document.getElementById('fullscreenBtn').addEventListener('click', async function() { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); else await document.exitFullscreen(); } catch {} });",
    "      document.getElementById('gamesHubBtn').addEventListener('click', function() { gamesHubView.classList.add('active'); autoSwitchCdn(); });",
    "      document.getElementById('closeGamesHubBtn').addEventListener('click', function() { gamesHubView.classList.remove('active'); });",
    "      function resolveGameUrl(game, cdnKey) {",
    "        if (game.directUrl) return isBlockedUrl(game.directUrl) ? null : game.directUrl;",
    "        const p = CDN_MAP[cdnKey] || CDN_MAP.jsdelivr;",
    "        return p.fmt(game.owner, game.repo, game.branch, game.path);",
    "      }",
    "      async function probeCdn(url) {",
    "        if (!url || isBlockedUrl(url)) return { ok: false, ms: Infinity };",
    "        const ctrl = new AbortController();",
    "        const timer = setTimeout(() => ctrl.abort(), 2000);",
    "        const t0 = performance.now();",
    "        try {",
    "          const r = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: ctrl.signal });",
    "          clearTimeout(timer);",
    "          if (!r.ok) throw new Error();",
    "          return { ok: true, ms: Math.round(performance.now() - t0) };",
    "        } catch { clearTimeout(timer); return { ok: false, ms: Infinity }; }",
    "      }",
    "      async function autoSwitchCdn() {",
    "        const sample = GAMES_LIST.find((g) => g.path);",
    "        if (!sample) return;",
    "        const results = await Promise.all(CDN_ORDER.map(async (k) => ({ k, ...(await probeCdn(resolveGameUrl(sample, k))) })));",
    "        results.sort((a, b) => a.ms - b.ms);",
    "        const healthy = results.filter((r) => r.ok).map((r) => r.k);",
    "        if (cdnSelect.value === 'auto' && healthy.length) activeCdnKey = healthy[0];",
    "        else if (cdnSelect.value !== 'auto') activeCdnKey = cdnSelect.value;",
    "        cdnStatusLine.textContent = HOLIDAY_GREETING + ' Active CDN: ' + CDN_MAP[activeCdnKey].name + ' — ' + results.map((r) => CDN_MAP[r.k].name + ': ' + (r.ok ? r.ms + 'ms' : 'fallback')).join(' | ');",
    "      }",
    "      cdnSelect.addEventListener('change', function() { if (cdnSelect.value !== 'auto') { activeCdnKey = cdnSelect.value; cdnStatusLine.textContent = HOLIDAY_GREETING + ' Active CDN: ' + CDN_MAP[activeCdnKey].name + ' (manual)'; } else autoSwitchCdn(); });",
    "      document.getElementById('switchCdnNowBtn').addEventListener('click', function() { const idx = CDN_ORDER.indexOf(activeCdnKey); activeCdnKey = CDN_ORDER[(idx + 1) % CDN_ORDER.length]; cdnSelect.value = activeCdnKey; cdnStatusLine.textContent = HOLIDAY_GREETING + ' Active CDN: ' + CDN_MAP[activeCdnKey].name + ' (switched)'; });",
    "      GAMES_LIST.forEach((g) => {",
    "        const card = document.createElement('article');",
    "        card.className = 'hub-card';",
    "        card.innerHTML = '<div><h3>' + g.title + '</h3><div class=\"hub-meta\">' + (g.directUrl || (g.repo + '/' + g.path)) + '</div>' + (g.note ? '<div class=\"hub-warn\">' + g.note + '</div>' : '') + '</div><button type=\"button\">Play</button>';",
    "        card.querySelector('button').addEventListener('click', function() {",
    "          const chosen = resolveGameUrl(g, activeCdnKey);",
    "          if (!chosen) return;",
    "          customFrameUrl = chosen;",
    "          gamesHubView.classList.remove('active');",
    "          warningDetail.textContent = HOLIDAY_GREETING + (g.note ? ' ' + g.note : '');",
    "          if (!(termsAccepted && rememberTerms)) { targetFrame.classList.remove('active'); warningScreen.classList.add('active'); } else loadSelectedTargetIntoFrame();",
    "        });",
    "        gamesHubGrid.appendChild(card);",
    "      });",
    "      BOOKS.forEach((b) => { const o = document.createElement('option'); o.value = b.id; o.textContent = b.name; bookSelect.appendChild(o); });",
    "      function populateChapters(book, selectedChap) { chapterSelect.innerHTML = ''; for (let c = 1; c <= book.chapters; c++) { const o = document.createElement('option'); o.value = c; o.textContent = 'Chapter ' + c; if (c === selectedChap) o.selected = true; chapterSelect.appendChild(o); } }",
    "      function renderVerses(queryText) {",
    "        const q = (queryText || '').trim().toLowerCase();",
    "        const baseList = q ? currentVerses.filter((v) => v.text.toLowerCase().includes(q)) : currentVerses;",
    "        const versesHtml = baseList.length ? baseList.map((v) => '<p class=\"verse\" data-verse=\"' + v.verse + '\"><span class=\"verse-num\">' + v.verse + '</span>' + v.text + '</p>').join('') : '<p>No matching verses.</p>';",
    "        const xmasVerseHtml = '<p class=\"verse xmas-note\" data-xmas=\"true\" role=\"button\" tabindex=\"0\"><span class=\"verse-num\">&hearts;</span>Merry Christmas!</p>';",
    "        versesContainer.innerHTML = versesHtml + xmasVerseHtml;",
    "      }",
    "      function triggerXmasPortal(targetEl) {",
    "        const el = targetEl && targetEl.closest ? targetEl.closest('.verse.xmas-note[data-xmas=\"true\"]') : null;",
    "        if (!el) return;",
    "        if (currentBook.id === 'luke' && currentChapter === 24) {",
    "          const now = Date.now();",
    "          if (now - lastTriggerAt < 500) return;",
    "          lastTriggerAt = now;",
    "          if (typeof window.handleLuke2454Trigger === 'function') window.handleLuke2454Trigger();",
    "        }",
    "      }",
    "      versesContainer.addEventListener('click', function(e) { triggerXmasPortal(e.target); });",
    "      versesContainer.addEventListener('pointerup', function(e) { if (e.pointerType === 'touch' || e.pointerType === 'pen') triggerXmasPortal(e.target); });",
    "      versesContainer.addEventListener('keydown', function(e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerXmasPortal(e.target); } });",
    "      async function loadPassage(book, chapter) { currentBook = book; currentChapter = chapter; bookSelect.value = book.id; populateChapters(book, chapter); passageTitle.textContent = book.name + ' ' + chapter; versesContainer.textContent = 'Loading scripture...'; try { const res = await fetch('https://bible-api.com/' + encodeURIComponent(book.name + ' ' + chapter)); const data = await res.json(); currentVerses = Array.isArray(data.verses) ? data.verses : []; renderVerses(filterInput.value); } catch { currentVerses = []; renderVerses(filterInput.value); } }",
    "      bookSelect.addEventListener('change', function() { const b = BOOKS.find((x) => x.id === bookSelect.value) || BOOKS[0]; loadPassage(b, 1); });",
    "      chapterSelect.addEventListener('change', function() { loadPassage(currentBook, Number(chapterSelect.value) || 1); });",
    "      filterInput.addEventListener('input', function() { renderVerses(filterInput.value); });",
    "      prevChap.addEventListener('click', function() { if (currentChapter > 1) loadPassage(currentBook, currentChapter - 1); else { const idx = BOOKS.findIndex((b) => b.id === currentBook.id); if (idx > 0) loadPassage(BOOKS[idx - 1], BOOKS[idx - 1].chapters); } });",
    "      nextChap.addEventListener('click', function() { if (currentChapter < currentBook.chapters) loadPassage(currentBook, currentChapter + 1); else { const idx = BOOKS.findIndex((b) => b.id === currentBook.id); if (idx < BOOKS.length - 1) loadPassage(BOOKS[idx + 1], 1); } });",
    "      loadPassage(BOOKS[0], 1);",
    "    })();",
    "  </" + "script>",
    "</body>",
    "</html>"
  ].join("\n");
}
