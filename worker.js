const PROXY_PREFIX = "/go";
const BLOCKED_HOSTS = ["2610moon.firebaseapp.com"];
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_DEFAULT_MODEL = "llama-3.3-70b-versatile";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyArICB_5e6dYVaEXwoW-QRW308cGrbSxSk",
  authDomain: "resurrection-d1aa7.firebaseapp.com",
  projectId: "resurrection-d1aa7",
  storageBucket: "resurrection-d1aa7.firebasestorage.app",
  messagingSenderId: "735863506276",
  appId: "1:735863506276:ios:ded15b8acf2225f76e2671"
};

// Firestore collections you create in Firebase Console:
// 1) Collection: config_api   -> Doc: groq -> Field: apiKey (string)
// 2) Collection: config_admin -> Doc: auth -> Field: password (string)
const FIRESTORE_API_COLLECTION = "config_api";
const FIRESTORE_API_DOC = "groq";
const FIRESTORE_ADMIN_COLLECTION = "config_admin";
const FIRESTORE_ADMIN_DOC = "auth";

const TARGETS = {
  kickmx: { label: "KickMX", origin: "https://www.kickmx.com", hosts: ["kickmx.com", "www.kickmx.com"], note: "Happy New Year!" },
  larpgpt: { label: "LarpGPT", origin: "https://larpgpt.com", hosts: ["larpgpt.com", "www.larpgpt.com"], note: "Happy New Year!" },
  cork7: { label: "Cork7", origin: "https://cork7.com", hosts: ["cork7.com", "www.cork7.com"], note: "Happy New Year!" },
  coolmath: { label: "Coolmath Games", origin: "https://www.coolmathgames.com", hosts: ["coolmathgames.com", "www.coolmathgames.com", "games.coolmathgames.com", "m.coolmathgames.com"], note: "Happy New Year!" },
  jacksonhagen: { label: "Jackson Hagen", origin: "https://jacksonhagen.vercel.app", hosts: ["jacksonhagen.vercel.app"], note: "Happy New Year!" },
  classroomgame: { label: "Classroom Games", origin: "https://classroomgame.github.io", hosts: ["classroomgame.github.io"], note: "Happy New Year!" },
  bfcmskate: { label: "BFCM Skate", origin: "https://bfcm.shopify.com/skate", hosts: ["bfcm.shopify.com", "shopify.com"], note: "Happy New Year!" },
  ragdolldrop: { label: "Ragdoll Drop", origin: "https://ragdolldrop.io/", hosts: ["ragdolldrop.io", "www.ragdolldrop.io"], note: "Happy New Year!" },
  freewebgames: { label: "Free Web Games", origin: "https://freewebgames.io/", hosts: ["freewebgames.io", "www.freewebgames.io"], note: "Happy New Year!" },
  funnyschool: { label: "Funny School", origin: "https://funny-school.github.io/", hosts: ["funny-school.github.io"], note: "Happy New Year!" },
  vcfiveplay: { label: "VC FivePlay", origin: "https://vc.fiveplay.lol/", hosts: ["vc.fiveplay.lol", "fiveplay.lol"], note: "Warning: GTA V or GTA IV will most likely not load." }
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
    if (!isHostInList(resolved.hostname, allowedHosts)) return resolved.toString();
    return `${PROXY_PREFIX}/${targetKey}${resolved.pathname}${resolved.search}`;
  } catch {
    return rawUrl;
  }
}

function rewriteHtmlAttributes(html, targetKey, currentTargetUrl, allowedHosts) {
  return html.replace(
    /(\s(?:href|src|action|data-src|poster)=)(["'])([^"']*)(\2)/gi,
    (match, prefix, quote, val, endQuote) => `${prefix}${quote}${toProxyUrl(targetKey, val, currentTargetUrl, allowedHosts)}${endQuote}`
  );
}

async function readFirestoreDoc(collection, docId) {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/${collection}/${docId}?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
  const res = await fetch(endpoint);
  if (!res.ok) return null;
  const data = await res.json();
  return data.fields || null;
}

async function getGroqKey(env) {
  if (env && env.GROQ_API_KEY) return String(env.GROQ_API_KEY).trim();
  const fields = await readFirestoreDoc(FIRESTORE_API_COLLECTION, FIRESTORE_API_DOC);
  const val = fields?.apiKey?.stringValue;
  return val ? String(val).trim() : "";
}

async function verifyAdminPassword(candidate, env) {
  if (!candidate) return false;
  if (env && env.ADMIN_PASSWORD) {
    return candidate === String(env.ADMIN_PASSWORD).trim();
  }
  const fields = await readFirestoreDoc(FIRESTORE_ADMIN_COLLECTION, FIRESTORE_ADMIN_DOC);
  const stored = fields?.password?.stringValue;
  return Boolean(stored && candidate === String(stored).trim());
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const clientIp =
      request.headers.get("CF-Connecting-IP") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    if (url.pathname === "/api/admin/auth" && request.method === "POST") {
      try {
        const body = await request.json();
        const ok = await verifyAdminPassword(String(body?.password || "").trim(), env);
        return Response.json({ ok }, { status: ok ? 200 : 401 });
      } catch {
        return Response.json({ ok: false }, { status: 400 });
      }
    }

    if (url.pathname === "/api/ai" && request.method === "POST") {
      try {
        const body = await request.json();
        const messages = Array.isArray(body?.messages) ? body.messages : [];
        const apiKey = await getGroqKey(env);
        if (!apiKey) {
          return Response.json({ error: "Groq API key not found in Firestore (config_api/groq)." }, { status: 500 });
        }
        const groqRes = await fetch(GROQ_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + apiKey
          },
          body: JSON.stringify({
            model: body?.model || GROQ_DEFAULT_MODEL,
            messages,
            temperature: 0.5
          })
        });
        const data = await groqRes.json().catch(() => ({}));
        if (!groqRes.ok) {
          return Response.json({ error: data?.error?.message || `Groq HTTP ${groqRes.status}` }, { status: groqRes.status });
        }
        const content = data?.choices?.[0]?.message?.content || "No response.";
        return Response.json({ content });
      } catch (err) {
        return Response.json({ error: err.message || "AI request failed." }, { status: 502 });
      }
    }

    if (url.pathname === "/" || url.pathname === "") {
      return new Response(getNewYearsBiblePortalHTML(clientIp), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" }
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
  if (!targetCfg) return new Response("Blocked: Unknown portal target.", { status: 403 });

  const baseUrl = new URL(targetCfg.origin);
  const allowedHosts = buildAllowedHostsForTarget(targetKey);
  const cleanSubPath = subPath.startsWith("/") ? subPath : "/" + subPath;
  const basePath = baseUrl.pathname && baseUrl.pathname !== "/" ? baseUrl.pathname.replace(/\/+$/, "") : "";
  const joinedPath = basePath && cleanSubPath !== basePath && !cleanSubPath.startsWith(basePath + "/") ? basePath + cleanSubPath : cleanSubPath;

  let targetUrl;
  try {
    targetUrl = new URL(joinedPath + url.search, baseUrl.origin);
  } catch {
    return new Response("Invalid destination", { status: 400 });
  }

  if (!/^https?:$/i.test(targetUrl.protocol) || isBlockedHost(targetUrl.hostname)) {
    return new Response("Blocked: Destination not allowed.", { status: 403 });
  }

  const reqHeaders = new Headers();
  for (const hName of ["accept", "accept-language", "cookie", "content-type", "range", "if-none-match", "if-modified-since"]) {
    const val = request.headers.get(hName);
    if (val) reqHeaders.set(hName, val);
  }
  reqHeaders.set("Host", targetUrl.host);
  reqHeaders.set("Referer", baseUrl.origin + "/");
  reqHeaders.set("User-Agent", request.headers.get("User-Agent") || "Mozilla/5.0");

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
        if (isBlockedHost(nextUrl.hostname)) return new Response("Blocked external redirect.", { status: 403 });
        const rewrittenLoc = isHostInList(nextUrl.hostname, allowedHosts) ? `${PROXY_PREFIX}/${targetKey}${nextUrl.pathname}${nextUrl.search}` : nextUrl.toString();
        return new Response(null, { status: upstreamRes.status, headers: { Location: rewrittenLoc } });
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
      "<script>(function(){",
      "const ALLOWED=" + JSON.stringify(allowedHosts) + ",ROUTE_PREFIX=" + JSON.stringify(routePrefix) + ",UPSTREAM_ORIGIN=" + JSON.stringify(baseUrl.origin) + ";",
      "function isBlocked(u){return String(u||'').toLowerCase().includes('2610moon.firebaseapp.com');}",
      "function isAllowedHost(h){h=String(h||'').toLowerCase();return h&&!isBlocked(h)&&ALLOWED.some(x=>h===x||h.endsWith('.'+x));}",
      "function mapUrl(u){if(!u||typeof u!=='string')return u;const t=u.trim();if(!t||t.startsWith('#')||t.startsWith('data:')||t.startsWith('blob:')||t.startsWith('javascript:'))return u;if(isBlocked(t))return null;if(t.startsWith(ROUTE_PREFIX+'/'))return t;try{const p=new URL(t,UPSTREAM_ORIGIN);if(isBlocked(p.hostname))return null;if(p.origin===location.origin)return p.pathname.startsWith(ROUTE_PREFIX+'/')?p.pathname+p.search:ROUTE_PREFIX+p.pathname+p.search;if(isAllowedHost(p.hostname))return ROUTE_PREFIX+p.pathname+p.search;return p.toString();}catch{return u;}}",
      "const origFetch=window.fetch;if(origFetch)window.fetch=function(input,init){const raw=typeof input==='string'?input:(input&&input.url)||'';const m=mapUrl(raw);if(m===null)return Promise.reject(new Error('Blocked host'));return origFetch.call(this,m&&m!==raw?(typeof input==='string'?m:new Request(m,input)):input,init);};",
      "document.addEventListener('click',function(e){const a=e.target.closest('a[href]');if(!a)return;const m=mapUrl(a.getAttribute('href'));if(m===null){e.preventDefault();return;}if(m&&m!==a.getAttribute('href')){e.preventDefault();location.href=m;}},true);",
      "})();</" + "script>"
    ].join("");
    html = html.replace(/\s+(?:integrity|nonce)=["'][^"']*["']/gi, "");
    html = rewriteHtmlAttributes(html, targetKey, targetUrl.toString(), allowedHosts);
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + clientShim) : clientShim + html;
    resHeaders.delete("Content-Length");
    return new Response(html, { status: upstreamRes.status, statusText: upstreamRes.statusText, headers: resHeaders });
  }

  return new Response(upstreamRes.body, { status: upstreamRes.status, statusText: upstreamRes.statusText, headers: resHeaders });
}

function getNewYearsBiblePortalHTML(clientIp) {
  const booksJson = JSON.stringify([
    { id: "genesis", name: "Genesis", chapters: 50 }, { id: "exodus", name: "Exodus", chapters: 40 },
    { id: "leviticus", name: "Leviticus", chapters: 27 }, { id: "numbers", name: "Numbers", chapters: 36 },
    { id: "deuteronomy", name: "Deuteronomy", chapters: 34 }, { id: "joshua", name: "Joshua", chapters: 24 },
    { id: "judges", name: "Judges", chapters: 21 }, { id: "ruth", name: "Ruth", chapters: 4 },
    { id: "1-samuel", name: "1 Samuel", chapters: 31 }, { id: "2-samuel", name: "2 Samuel", chapters: 24 },
    { id: "1-kings", name: "1 Kings", chapters: 22 }, { id: "2-kings", name: "2 Kings", chapters: 25 },
    { id: "1-chronicles", name: "1 Chronicles", chapters: 29 }, { id: "2-chronicles", name: "2 Chronicles", chapters: 36 },
    { id: "ezra", name: "Ezra", chapters: 10 }, { id: "nehemiah", name: "Nehemiah", chapters: 13 },
    { id: "esther", name: "Esther", chapters: 10 }, { id: "job", name: "Job", chapters: 42 },
    { id: "psalms", name: "Psalms", chapters: 150 }, { id: "proverbs", name: "Proverbs", chapters: 31 },
    { id: "ecclesiastes", name: "Ecclesiastes", chapters: 12 }, { id: "song-of-solomon", name: "Song of Solomon", chapters: 8 },
    { id: "isaiah", name: "Isaiah", chapters: 66 }, { id: "jeremiah", name: "Jeremiah", chapters: 52 },
    { id: "lamentations", name: "Lamentations", chapters: 5 }, { id: "ezekiel", name: "Ezekiel", chapters: 48 },
    { id: "daniel", name: "Daniel", chapters: 12 }, { id: "hosea", name: "Hosea", chapters: 14 },
    { id: "joel", name: "Joel", chapters: 3 }, { id: "amos", name: "Amos", chapters: 9 },
    { id: "obadiah", name: "Obadiah", chapters: 1 }, { id: "jonah", name: "Jonah", chapters: 4 },
    { id: "micah", name: "Micah", chapters: 7 }, { id: "nahum", name: "Nahum", chapters: 3 },
    { id: "habakkuk", name: "Habakkuk", chapters: 3 }, { id: "zephaniah", name: "Zephaniah", chapters: 3 },
    { id: "haggai", name: "Haggai", chapters: 2 }, { id: "zechariah", name: "Zechariah", chapters: 14 },
    { id: "malachi", name: "Malachi", chapters: 4 }, { id: "matthew", name: "Matthew", chapters: 28 },
    { id: "mark", name: "Mark", chapters: 16 }, { id: "luke", name: "Luke", chapters: 24 },
    { id: "john", name: "John", chapters: 21 }, { id: "acts", name: "Acts", chapters: 28 },
    { id: "romans", name: "Romans", chapters: 16 }, { id: "1-corinthians", name: "1 Corinthians", chapters: 16 },
    { id: "2-corinthians", name: "2 Corinthians", chapters: 13 }, { id: "galatians", name: "Galatians", chapters: 6 },
    { id: "ephesians", name: "Ephesians", chapters: 6 }, { id: "philippians", name: "Philippians", chapters: 4 },
    { id: "colossians", name: "Colossians", chapters: 4 }, { id: "1-thessalonians", name: "1 Thessalonians", chapters: 5 },
    { id: "2-thessalonians", name: "2 Thessalonians", chapters: 3 }, { id: "1-timothy", name: "1 Timothy", chapters: 6 },
    { id: "2-timothy", name: "2 Timothy", chapters: 4 }, { id: "titus", name: "Titus", chapters: 3 },
    { id: "philemon", name: "Philemon", chapters: 1 }, { id: "hebrews", name: "Hebrews", chapters: 13 },
    { id: "james", name: "James", chapters: 5 }, { id: "1-peter", name: "1 Peter", chapters: 5 },
    { id: "2-peter", name: "2 Peter", chapters: 3 }, { id: "1-john", name: "1 John", chapters: 5 },
    { id: "2-john", name: "2 John", chapters: 1 }, { id: "3-john", name: "3 John", chapters: 1 },
    { id: "jude", name: "Jude", chapters: 1 }, { id: "revelation", name: "Revelation", chapters: 22 }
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
  <title>Bible Reader</title>
  <style>
    :root {
      --bg: #080d1a;
      --surface: #0f172e;
      --text: #eef2ff;
      --muted: #9fb0d6;
      --gold: #facc15;
      --border: #20305c;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.75;
    }
    .hidden { display: none !important; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
      padding: 0.75rem 1.25rem; border-bottom: 1px solid var(--border); background: var(--surface);
      flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 0.6rem; font-weight: 700; color: var(--gold); white-space: nowrap; }
    .nav-group { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .meta-pill { font-size: 0.8rem; color: var(--muted); padding: 0.28rem 0.65rem; border: 1px solid var(--border); border-radius: 999px; white-space: nowrap; }
    button, select, input {
      background: var(--bg); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 0.45rem 0.75rem; font-size: 0.9rem;
    }
    button { cursor: pointer; color: var(--gold); border-color: rgba(250, 204, 21, 0.55); font-weight: 600; }
    button:hover { background: rgba(250, 204, 21, 0.12); }
    .btn-primary { background: var(--gold); color: #090e1c; border-color: var(--gold); }
    .container { max-width: 920px; margin: 1.5rem auto; padding: 0 1.25rem 4rem; }
    .toolbar { display: flex; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 1rem; }
    .toolbar select { min-width: 150px; }
    .toolbar input { flex: 1 1 220px; }
    .votd { padding: 0.9rem 1.1rem; border-left: 3px solid var(--gold); background: var(--surface); border-radius: 0 8px 8px 0; margin-bottom: 1.2rem; }
    .recent { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 1rem; }
    .recent button { font-size: 0.78rem; padding: 0.25rem 0.6rem; color: var(--muted); border-color: var(--border); }
    .chapter-header { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; border-bottom: 1px solid var(--border); padding-bottom: 0.65rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .chapter-header h1 { margin: 0; font-family: Georgia, serif; font-weight: 400; font-size: 1.65rem; color: var(--gold); }
    .verse-item { font-family: Georgia, serif; font-size: 1.05rem; padding: 0.45rem 0.6rem; border-radius: 6px; cursor: pointer; }
    .verse-item:hover { background: rgba(250, 204, 21, 0.08); }
    .verse-num { color: var(--gold); font-family: system-ui, sans-serif; font-size: 0.75rem; font-weight: 700; margin-right: 0.5rem; vertical-align: super; }
    .verse-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 1.5rem; }
    .verse-card h1 { margin: 0 0 0.6rem; font-family: Georgia, serif; font-weight: 400; color: var(--gold); font-size: 1.8rem; }
    .verse-card p { font-family: Georgia, serif; font-size: 1.2rem; margin: 0 0 1.25rem; }
    .art-frame { border-radius: 10px; overflow: hidden; border: 1px solid var(--border); background: #060a14; margin-bottom: 1.25rem; }
    .art-frame svg { display: block; width: 100%; height: 220px; }
    .ai-panel { margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1px solid var(--border); }
    .chat-log { max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.5rem; margin: 0.75rem 0; }
    .msg { padding: 0.55rem 0.75rem; border-radius: 8px; font-size: 0.9rem; }
    .msg-u { background: rgba(250, 204, 21, 0.14); align-self: flex-end; max-width: 85%; }
    .msg-a { background: var(--bg); border: 1px solid var(--border); align-self: flex-start; max-width: 90%; }
    .chat-row { display: flex; gap: 0.5rem; }
    .chat-row input { flex: 1; }
    .backdrop { position: fixed; inset: 0; z-index: 90; background: rgba(4, 7, 15, 0.88); display: flex; align-items: center; justify-content: center; padding: 1rem; }
    .modal { width: 100%; max-width: 480px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 1.35rem; max-height: 90dvh; overflow-y: auto; }
    .row { display: flex; justify-content: space-between; align-items: center; padding: 0.55rem 0; border-bottom: 1px solid var(--border); gap: 0.75rem; }
    .list-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; padding: 0.45rem 0.6rem; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; margin-top: 0.4rem; font-size: 0.85rem; }
    #portalView { position: fixed; inset: 0; z-index: 120; background: var(--bg); }
    #targetFrame { width: 100%; height: 100%; border: none; background: #fff; }
    #dock { position: fixed; bottom: 14px; right: 14px; z-index: 130; display: flex; gap: 0.45rem; flex-wrap: wrap; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="36" r="18" fill="#5c4033" stroke="#d4a373" stroke-width="2"/>
        <ellipse cx="32" cy="40" rx="11" ry="12" fill="#e9d8a6"/>
        <circle cx="25" cy="31" r="4.5" fill="#fff"/><circle cx="39" cy="31" r="4.5" fill="#fff"/>
        <circle cx="25" cy="31" r="2" fill="#111"/><circle cx="39" cy="31" r="2" fill="#111"/>
        <path d="M18 19 Q32 14 46 19" fill="none" stroke="#8b5a2b" stroke-width="3.5"/>
      </svg>
      <span>Bible Reader</span>
    </div>
    <div class="nav-group">
      <button id="luke23Btn" type="button">Luke 23</button>
      <span class="meta-pill" id="streakPill">1d</span>
      <button id="settingsBtn" type="button">Settings</button>
    </div>
  </header>

  <main class="container" id="readerView">
    <div class="votd">
      <div style="font-size:0.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.06em;">Verse of the Day</div>
      <div id="votdText" style="font-family:Georgia,serif;margin-top:0.2rem;">For I know the plans I have for you...</div>
      <div id="votdRef" style="color:var(--gold);font-weight:700;cursor:pointer;margin-top:0.25rem;">Jeremiah 29:11</div>
    </div>
    <div class="toolbar">
      <select id="bookSelect"></select>
      <select id="chapterSelect"></select>
      <input id="searchInput" type="search" placeholder="Search chapter..." />
    </div>
    <div class="recent" id="recentBar"></div>
    <div class="chapter-header">
      <h1 id="passageTitle">Genesis 1</h1>
      <div style="display:flex;gap:0.4rem;">
        <button id="prevBtn" type="button">&larr; Prev</button>
        <button id="nextBtn" type="button">Next &rarr;</button>
      </div>
    </div>
    <div id="versesList">Loading...</div>
  </main>

  <main class="container hidden" id="verseView">
    <div style="display:flex;gap:0.5rem;margin-bottom:1rem;flex-wrap:wrap;">
      <button id="backChapBtn" type="button">&larr; Chapter</button>
      <button id="verseLuke23Btn" type="button">Luke 23</button>
    </div>
    <article class="verse-card">
      <h1 id="vpTitle"></h1>
      <p id="vpText"></p>
      <div class="art-frame" id="vpArt"></div>
      <button id="wantMoreBtn" class="btn-primary" type="button" style="width:100%;">Want to know more</button>
      <div id="aiPanel" class="ai-panel hidden">
        <div style="font-size:0.8rem;color:var(--gold);font-weight:700;">Summary</div>
        <div id="aiSummary" style="margin-top:0.35rem;font-size:0.95rem;"></div>
        <div class="chat-log" id="chatLog"></div>
        <form class="chat-row" id="chatForm">
          <input id="chatInput" type="text" placeholder="Ask a question..." required />
          <button class="btn-primary" type="submit">Send</button>
        </form>
      </div>
    </article>
  </main>

  <div id="ascensionModal" class="backdrop hidden">
    <div class="modal" style="text-align:center;">
      <h2 style="margin:0 0 0.6rem;color:var(--gold);">You have ascended to heaven</h2>
      <svg viewBox="0 0 260 140" width="240" height="130" style="margin:0 auto 0.75rem;display:block;">
        <rect x="92" y="14" width="76" height="96" rx="10" fill="#eab308" stroke="#fef08a" stroke-width="2.5"/>
        <circle cx="130" cy="48" r="13" fill="#fffbeb"/>
        <rect x="115" y="64" width="30" height="46" rx="7" fill="#fef3c7"/>
        <g transform="translate(178,70)">
          <circle cx="22" cy="30" r="15" fill="#5c4033" stroke="#facc15" stroke-width="2"/>
          <ellipse cx="22" cy="34" rx="9" ry="10" fill="#fef3c7"/>
          <polygon points="10,15 15,6 22,12 29,6 34,15" fill="#facc15"/>
        </g>
      </svg>
      <div style="display:flex;gap:0.6rem;justify-content:center;flex-wrap:wrap;">
        <button id="goUserBtn" class="btn-primary" type="button">User</button>
        <button id="goAdminBtn" type="button">Admin</button>
        <button id="closeAscBtn" type="button">Close</button>
      </div>
    </div>
  </div>

  <div id="adminModal" class="backdrop hidden">
    <div class="modal">
      <h2 style="margin:0 0 0.6rem;color:var(--gold);">Admin</h2>
      <div id="adminAuthBox">
        <div style="display:flex;gap:0.5rem;">
          <input id="adminPassInput" type="password" placeholder="Password" style="flex:1;" />
          <button id="adminUnlockBtn" class="btn-primary" type="button">Unlock</button>
        </div>
        <div id="adminErr" style="color:#f87171;font-size:0.84rem;margin-top:0.4rem;"></div>
      </div>
      <div id="adminBody" class="hidden">
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.5rem;">
          <input id="siteLabel" type="text" placeholder="Site name" style="flex:1 1 110px;" />
          <input id="siteUrl" type="url" placeholder="https://..." style="flex:2 1 160px;" />
          <button id="addSiteBtn" type="button">Add</button>
        </div>
        <div id="siteList"></div>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.9rem;">
          <input id="banTarget" type="text" placeholder="User or IP" style="flex:1;" />
          <button id="banBtn" type="button">Block</button>
        </div>
        <div id="banList"></div>
      </div>
      <div style="margin-top:1rem;text-align:right;">
        <button id="closeAdminBtn" type="button">Close</button>
      </div>
    </div>
  </div>

  <div id="settingsModal" class="backdrop hidden">
    <div class="modal">
      <h2 style="margin:0 0 0.5rem;color:var(--gold);">Settings</h2>
      <label class="row"><span>AI</span><input id="setAi" type="checkbox" checked /></label>
      <label class="row"><span>Focus Mode</span><input id="setFocus" type="checkbox" /></label>
      <div style="margin-top:0.9rem;display:flex;gap:0.5rem;flex-wrap:wrap;">
        <button id="clearHistBtn" type="button">Clear History</button>
        <button id="saveSetBtn" class="btn-primary" type="button">Save</button>
        <button id="closeSetBtn" type="button">Close</button>
      </div>
      <div id="setMsg" style="color:#4ade80;font-size:0.84rem;margin-top:0.4rem;"></div>
    </div>
  </div>

  <div id="portalView" class="hidden">
    <iframe id="targetFrame" src="" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock" allowfullscreen></iframe>
    <div id="dock">
      <select id="targetSelect"></select>
      <button id="warnBtn" class="hidden" type="button">Warning</button>
      <button id="exitPortalBtn" type="button">Luke 23</button>
      <button id="reloadPortalBtn" type="button">Reload</button>
    </div>
  </div>

  <script>
    (function() {
      const BOOKS = ${booksJson};
      const DEFAULT_TARGETS = ${targetListJson};
      const CLIENT_IP = ${JSON.stringify(clientIp)};
      const LS_SET = "ny_set_v2", LS_HIST = "ny_hist_v2", LS_STREAK = "ny_streak_v2", LS_SITES = "ny_sites_v2", LS_BAN = "ny_ban_v2";

      let settings = Object.assign({ aiEnabled: true, focusMode: false }, JSON.parse(localStorage.getItem(LS_SET) || "{}"));
      let curBook = BOOKS[0], curChap = 1, curVerses = [], activeVerse = null, chatLogData = [];

      const bookSelect = document.getElementById("bookSelect");
      const chapterSelect = document.getElementById("chapterSelect");
      const searchInput = document.getElementById("searchInput");
      const versesList = document.getElementById("versesList");
      const readerView = document.getElementById("readerView");
      const verseView = document.getElementById("verseView");
      const recentBar = document.getElementById("recentBar");
      const targetSelect = document.getElementById("targetSelect");
      const targetFrame = document.getElementById("targetFrame");
      const warnBtn = document.getElementById("warnBtn");

      function updateStreak() {
        const today = new Date().toISOString().slice(0, 10);
        let d = JSON.parse(localStorage.getItem(LS_STREAK) || '{"count":1,"last":""}');
        if (d.last !== today) {
          const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
          d.count = d.last === y ? d.count + 1 : 1;
          d.last = today;
          localStorage.setItem(LS_STREAK, JSON.stringify(d));
        }
        document.getElementById("streakPill").textContent = d.count + "d";
      }
      updateStreak();

      function allTargets() {
        return DEFAULT_TARGETS.concat(JSON.parse(localStorage.getItem(LS_SITES) || "[]"));
      }

      function renderTargets() {
        targetSelect.innerHTML = "";
        allTargets().forEach((t) => {
          const o = document.createElement("option");
          o.value = t.url; o.textContent = t.label; o.dataset.note = t.note || "";
          targetSelect.appendChild(o);
        });
        syncWarn();
      }
      renderTargets();

      function syncWarn() {
        const opt = targetSelect.options[targetSelect.selectedIndex];
        const note = opt?.dataset?.note || "";
        if (note.toLowerCase().includes("warning")) {
          warnBtn.classList.remove("hidden");
          warnBtn.onclick = () => alert(note);
        } else {
          warnBtn.classList.add("hidden");
        }
      }

      function renderRecent() {
        const list = JSON.parse(localStorage.getItem(LS_HIST) || "[]");
        recentBar.innerHTML = list.map((x) => '<button type="button" data-b="' + x.bookId + '" data-c="' + x.chap + '">' + x.label + '</button>').join("");
      }
      recentBar.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        const b = BOOKS.find((x) => x.id === btn.dataset.b) || BOOKS[0];
        loadChapter(b, Number(btn.dataset.c) || 1);
      });
      renderRecent();

      function pushRecent(b, c) {
        const label = b.name + " " + c;
        let list = JSON.parse(localStorage.getItem(LS_HIST) || "[]").filter((x) => x.label !== label);
        list.unshift({ bookId: b.id, chap: c, label });
        localStorage.setItem(LS_HIST, JSON.stringify(list.slice(0, 6)));
        renderRecent();
      }

      BOOKS.forEach((b) => {
        const o = document.createElement("option");
        o.value = b.id; o.textContent = b.name;
        bookSelect.appendChild(o);
      });

      function fillChapters(b, c) {
        chapterSelect.innerHTML = "";
        for (let i = 1; i <= b.chapters; i++) {
          const o = document.createElement("option");
          o.value = i; o.textContent = "Chapter " + i;
          if (i === c) o.selected = true;
          chapterSelect.appendChild(o);
        }
      }

      async function loadChapter(b, c) {
        curBook = b; curChap = c;
        bookSelect.value = b.id;
        fillChapters(b, c);
        document.getElementById("passageTitle").textContent = b.name + " " + c;
        versesList.textContent = "Loading...";
        pushRecent(b, c);
        try {
          const res = await fetch("https://bible-api.com/" + encodeURIComponent(b.name + " " + c));
          const data = await res.json();
          curVerses = Array.isArray(data.verses) ? data.verses : [];
        } catch {
          curVerses = [];
        }
        if (b.id === "luke" && c === 24 && !curVerses.some((v) => v.verse === 54)) {
          curVerses.push({ verse: 54, text: "And looking unto the cross, the light of the New Year shone upon them." });
        }
        renderVerses();
      }

      function renderVerses() {
        const q = (searchInput.value || "").trim().toLowerCase();
        const list = q ? curVerses.filter((v) => v.text.toLowerCase().includes(q)) : curVerses;
        versesList.innerHTML = list.length ? list.map((v) => '<div class="verse-item" data-v="' + v.verse + '"><span class="verse-num">' + v.verse + '</span>' + v.text + '</div>').join("") : "No verses found.";
      }

      versesList.addEventListener("click", (e) => {
        const row = e.target.closest(".verse-item");
        if (!row) return;
        const v = curVerses.find((x) => x.verse === Number(row.dataset.v));
        if (v) openVerse(curBook, curChap, v);
      });

      function openVerse(b, c, v) {
        activeVerse = { book: b, chap: c, verse: v.verse, text: v.text };
        chatLogData = [];
        document.getElementById("chatLog").innerHTML = "";
        document.getElementById("aiPanel").classList.add("hidden");
        readerView.classList.add("hidden");
        verseView.classList.remove("hidden");
        document.getElementById("vpTitle").textContent = b.name + " " + c + ":" + v.verse;
        document.getElementById("vpText").textContent = v.text;
        const isTriggerVerse = b.id === "luke" && c === 24 && v.verse === 54;
        const art = document.getElementById("vpArt");
        if (isTriggerVerse) {
          art.innerHTML = '<svg viewBox="0 0 400 220"><rect width="400" height="220" fill="#0b1224"/><circle cx="200" cy="88" r="46" fill="#facc15" opacity="0.14"/><rect x="193" y="42" width="14" height="128" rx="2" fill="#7c5636"/><rect x="158" y="76" width="84" height="13" rx="2" fill="#7c5636"/><circle id="secretNode" cx="200" cy="82" r="7" fill="#facc15" opacity="0.35" style="cursor:pointer;"/></svg>';
          let clicks = 0, timer = null;
          document.getElementById("secretNode").addEventListener("click", () => {
            clicks++;
            clearTimeout(timer);
            timer = setTimeout(() => { clicks = 0; }, 700);
            if (clicks >= 3) {
              clicks = 0;
              if (settings.focusMode) return;
              document.getElementById("ascensionModal").classList.remove("hidden");
            }
          });
        } else {
          art.innerHTML = '<svg viewBox="0 0 400 220"><rect width="400" height="220" fill="#0b1224"/><path d="M0 175 Q200 120 400 175 L400 220 L0 220 Z" fill="#15223d"/><circle cx="200" cy="85" r="34" fill="#facc15" opacity="0.75"/></svg>';
        }
      }

      async function askGroq(messages) {
        if (!settings.aiEnabled) return "AI is off.";
        const res = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages })
        });
        const data = await res.json().catch(() => ({}));
        return res.ok ? data.content : (data.error || "AI error.");
      }

      document.getElementById("wantMoreBtn").addEventListener("click", async () => {
        if (!activeVerse) return;
        document.getElementById("aiPanel").classList.remove("hidden");
        document.getElementById("aiSummary").textContent = "Loading...";
        const out = await askGroq([
          { role: "system", content: "Summarize this Bible verse concisely." },
          { role: "user", content: activeVerse.book.name + " " + activeVerse.chap + ":" + activeVerse.verse + " — " + activeVerse.text }
        ]);
        document.getElementById("aiSummary").textContent = out;
      });

      document.getElementById("chatForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.getElementById("chatInput");
        const q = input.value.trim();
        if (!q || !activeVerse) return;
        input.value = "";
        chatLogData.push({ role: "user", content: q });
        document.getElementById("chatLog").innerHTML += '<div class="msg msg-u">' + q + '</div>';
        const out = await askGroq([{ role: "system", content: "Answer questions about " + activeVerse.book.name + " " + activeVerse.chap + ":" + activeVerse.verse + "." }, ...chatLogData]);
        chatLogData.push({ role: "assistant", content: out });
        const log = document.getElementById("chatLog");
        log.innerHTML += '<div class="msg msg-a">' + out + '</div>';
        log.scrollTop = log.scrollHeight;
      });

      function goLuke23() {
        verseView.classList.add("hidden");
        document.getElementById("portalView").classList.add("hidden");
        readerView.classList.remove("hidden");
        const luke = BOOKS.find((b) => b.id === "luke") || BOOKS[0];
        loadChapter(luke, 23);
      }

      document.getElementById("luke23Btn").addEventListener("click", goLuke23);
      document.getElementById("verseLuke23Btn").addEventListener("click", goLuke23);
      document.getElementById("exitPortalBtn").addEventListener("click", () => { targetFrame.src = ""; goLuke23(); });
      document.getElementById("backChapBtn").addEventListener("click", () => { verseView.classList.add("hidden"); readerView.classList.remove("hidden"); });

      document.getElementById("goUserBtn").addEventListener("click", () => {
        const banned = JSON.parse(localStorage.getItem(LS_BAN) || "[]");
        if (banned.includes(CLIENT_IP)) { alert("Access denied."); return; }
        document.getElementById("ascensionModal").classList.add("hidden");
        document.getElementById("portalView").classList.remove("hidden");
        targetFrame.src = targetSelect.value;
        syncWarn();
      });

      document.getElementById("goAdminBtn").addEventListener("click", () => {
        document.getElementById("ascensionModal").classList.add("hidden");
        document.getElementById("adminModal").classList.remove("hidden");
      });

      document.getElementById("closeAscBtn").addEventListener("click", () => document.getElementById("ascensionModal").classList.add("hidden"));
      document.getElementById("closeAdminBtn").addEventListener("click", () => document.getElementById("adminModal").classList.add("hidden"));
      document.getElementById("reloadPortalBtn").addEventListener("click", () => { targetFrame.src = targetSelect.value; });
      targetSelect.addEventListener("change", () => { targetFrame.src = targetSelect.value; syncWarn(); });

      document.getElementById("adminUnlockBtn").addEventListener("click", async () => {
        const password = document.getElementById("adminPassInput").value;
        const res = await fetch("/api/admin/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password })
        });
        if (res.ok) {
          document.getElementById("adminAuthBox").classList.add("hidden");
          document.getElementById("adminBody").classList.remove("hidden");
          renderAdmin();
        } else {
          document.getElementById("adminErr").textContent = "Invalid credentials.";
        }
      });

      function renderAdmin() {
        const sites = JSON.parse(localStorage.getItem(LS_SITES) || "[]");
        document.getElementById("siteList").innerHTML = sites.map((s, i) => '<div class="list-row"><span>' + s.label + '</span><button type="button" data-rs="' + i + '">Remove</button></div>').join("");
        const bans = JSON.parse(localStorage.getItem(LS_BAN) || "[]");
        document.getElementById("banList").innerHTML = bans.map((b, i) => '<div class="list-row"><span>' + b + '</span><button type="button" data-rb="' + i + '">Unblock</button></div>').join("");
      }

      document.getElementById("addSiteBtn").addEventListener("click", () => {
        const label = document.getElementById("siteLabel").value.trim();
        const url = document.getElementById("siteUrl").value.trim();
        if (!label || !url) return;
        const sites = JSON.parse(localStorage.getItem(LS_SITES) || "[]");
        sites.push({ key: label.toLowerCase().replace(/[^a-z0-9]/g, ""), label, url, note: "" });
        localStorage.setItem(LS_SITES, JSON.stringify(sites));
        document.getElementById("siteLabel").value = ""; document.getElementById("siteUrl").value = "";
        renderTargets(); renderAdmin();
      });

      document.getElementById("siteList").addEventListener("click", (e) => {
        const i = e.target.dataset.rs;
        if (i === undefined) return;
        const sites = JSON.parse(localStorage.getItem(LS_SITES) || "[]");
        sites.splice(Number(i), 1);
        localStorage.setItem(LS_SITES, JSON.stringify(sites));
        renderTargets(); renderAdmin();
      });

      document.getElementById("banBtn").addEventListener("click", () => {
        const v = document.getElementById("banTarget").value.trim();
        if (!v) return;
        const bans = JSON.parse(localStorage.getItem(LS_BAN) || "[]");
        if (!bans.includes(v)) bans.push(v);
        localStorage.setItem(LS_BAN, JSON.stringify(bans));
        document.getElementById("banTarget").value = "";
        renderAdmin();
      });

      document.getElementById("banList").addEventListener("click", (e) => {
        const i = e.target.dataset.rb;
        if (i === undefined) return;
        const bans = JSON.parse(localStorage.getItem(LS_BAN) || "[]");
        bans.splice(Number(i), 1);
        localStorage.setItem(LS_BAN, JSON.stringify(bans));
        renderAdmin();
      });

      document.getElementById("settingsBtn").addEventListener("click", () => {
        document.getElementById("setAi").checked = settings.aiEnabled;
        document.getElementById("setFocus").checked = settings.focusMode;
        document.getElementById("setMsg").textContent = "";
        document.getElementById("settingsModal").classList.remove("hidden");
      });
      document.getElementById("saveSetBtn").addEventListener("click", () => {
        settings.aiEnabled = document.getElementById("setAi").checked;
        settings.focusMode = document.getElementById("setFocus").checked;
        localStorage.setItem(LS_SET, JSON.stringify(settings));
        document.getElementById("setMsg").textContent = "Saved.";
      });
      document.getElementById("clearHistBtn").addEventListener("click", () => {
        localStorage.removeItem(LS_HIST);
        renderRecent();
        document.getElementById("setMsg").textContent = "Cleared.";
      });
      document.getElementById("closeSetBtn").addEventListener("click", () => document.getElementById("settingsModal").classList.add("hidden"));

      document.getElementById("votdRef").addEventListener("click", () => loadChapter(BOOKS.find((b) => b.id === "jeremiah") || BOOKS[0], 29));
      bookSelect.addEventListener("change", () => loadChapter(BOOKS.find((b) => b.id === bookSelect.value) || BOOKS[0], 1));
      chapterSelect.addEventListener("change", () => loadChapter(curBook, Number(chapterSelect.value) || 1));
      searchInput.addEventListener("input", renderVerses);
      document.getElementById("prevBtn").addEventListener("click", () => { if (curChap > 1) loadChapter(curBook, curChap - 1); });
      document.getElementById("nextBtn").addEventListener("click", () => { if (curChap < curBook.chapters) loadChapter(curBook, curChap + 1); });

      loadChapter(BOOKS[0], 1);
    })();
  </script>
</body>
</html>`;
}
