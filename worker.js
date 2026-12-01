const TARGETS = {
  kickmx: {
    label: "KickMX",
    origin: "https://www.kickmx.com",
    hosts: ["kickmx.com", "www.kickmx.com"]
  },
  larpgpt: {
    label: "LarpGPT",
    origin: "https://larpgpt.com",
    hosts: ["larpgpt.com", "www.larpgpt.com"]
  },
  more: {
    label: "More",
    origin: "",
    hosts: [
      "puzzio.io",
      "www.puzzio.io",
      "play.puzzio.io",
      "games.puzzio.io",
      "cdn.puzzio.io",
      "html5.gamedistribution.com",
      "game-cdn.poki.com",
      "gamemonetize.com",
      "html5.gamemonetize.com"
    ],
    dynamicFromFirestore: true
  }
};

const DEFAULT_TARGET_KEY = "kickmx";
const PROXY_PREFIX = "/go";
const OTHER_WEBSITES_COLLECTION = "other_websites";
const OTHER_WEBSITES_DOC_ID = "active";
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

function getStaticAllowedHosts() {
  const list = [];
  Object.values(TARGETS).forEach((t) => {
    (t.hosts || []).forEach((h) => list.push(h.toLowerCase()));
  });
  return [...new Set(list)];
}

const STATIC_ALLOWED_HOSTS = getStaticAllowedHosts();

function normalizeUrlInput(rawValue) {
  if (typeof rawValue !== "string") return null;
  let trimmed = rawValue.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = "https://" + trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (!/^https?:$/i.test(parsed.protocol) || !parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isHostInList(hostname, hostList) {
  const clean = String(hostname || "").toLowerCase();
  if (!clean) return false;
  return hostList.some((h) => clean === h || clean.endsWith("." + h));
}

function buildAllowedHostsForTarget(targetKey, customUrlObj) {
  const list = [...STATIC_ALLOWED_HOSTS];
  const candidate = customUrlObj && customUrlObj.hostname ? customUrlObj.hostname.toLowerCase() : "";
  if (candidate) {
    list.push(candidate);
    if (candidate.startsWith("www.")) {
      list.push(candidate.slice(4));
    } else {
      list.push("www." + candidate);
    }
    const parts = candidate.split(".");
    if (parts.length >= 2) {
      list.push(parts.slice(-2).join("."));
    }
  }
  return [...new Set(list)];
}

async function firestoreListDocs(collectionName) {
  try {
    const listUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_CONFIG.projectId
    )}/databases/(default)/documents/${encodeURIComponent(
      collectionName
    )}?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`;
    const res = await fetch(listUrl);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.documents) ? data.documents : [];
  } catch {
    return [];
  }
}

async function fetchMoreTargetFromFirestore() {
  try {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_CONFIG.projectId
    )}/databases/(default)/documents/${encodeURIComponent(
      OTHER_WEBSITES_COLLECTION
    )}/${encodeURIComponent(OTHER_WEBSITES_DOC_ID)}?key=${encodeURIComponent(
      FIREBASE_CONFIG.apiKey
    )}`;
    const res = await fetch(docUrl);
    if (!res.ok) return null;
    const data = await res.json();
    const fields = data.fields || {};
    const candidateKeys = ["url", "website", "link", "target", "href"];
    for (const key of candidateKeys) {
      if (fields[key] && typeof fields[key].stringValue === "string") {
        const parsed = normalizeUrlInput(fields[key].stringValue);
        if (parsed) return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchFilterRulesFromFirestore() {
  const blockedDomains = [];
  const blockedKeywords = [];
  const docs = await firestoreListDocs(FILTER_COLLECTION);

  for (const docItem of docs) {
    const f = docItem.fields || {};
    if (f.domains && Array.isArray(f.domains.arrayValue?.values)) {
      f.domains.arrayValue.values.forEach((v) => {
        if (v.stringValue) blockedDomains.push(v.stringValue.trim().toLowerCase());
      });
    }
    if (f.keywords && Array.isArray(f.keywords.arrayValue?.values)) {
      f.keywords.arrayValue.values.forEach((v) => {
        if (v.stringValue) blockedKeywords.push(v.stringValue.trim().toLowerCase());
      });
    }
    const typeVal = f.type?.stringValue?.toLowerCase() || "";
    const valStr = f.value?.stringValue?.trim().toLowerCase() || "";
    if (valStr) {
      if (typeVal === "domain" || typeVal === "website" || typeVal === "url") {
        blockedDomains.push(valStr);
      } else if (typeVal === "keyword" || typeVal === "query" || typeVal === "search") {
        blockedKeywords.push(valStr);
      } else {
        blockedDomains.push(valStr);
        blockedKeywords.push(valStr);
      }
    }
    if (f.domain?.stringValue) blockedDomains.push(f.domain.stringValue.trim().toLowerCase());
    if (f.website?.stringValue) blockedDomains.push(f.website.stringValue.trim().toLowerCase());
    if (f.query?.stringValue) blockedKeywords.push(f.query.stringValue.trim().toLowerCase());
  }

  return {
    domains: [...new Set(blockedDomains.filter(Boolean))],
    keywords: [...new Set(blockedKeywords.filter(Boolean))]
  };
}

function isBlockedByFilter(urlObj, rawQueryOrUrl, filterRules) {
  const host = (urlObj?.hostname || "").toLowerCase();
  const fullStr = `${urlObj?.toString() || ""} ${rawQueryOrUrl || ""}`.toLowerCase();

  for (const d of filterRules.domains) {
    const cleanDomain = d.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    if (!cleanDomain) continue;
    if (host === cleanDomain || host.endsWith("." + cleanDomain) || fullStr.includes(cleanDomain)) {
      return `Blocked by filter (domain: ${cleanDomain}).`;
    }
  }

  for (const kw of filterRules.keywords) {
    if (kw && fullStr.includes(kw)) {
      return `Blocked by filter (term: ${kw}).`;
    }
  }

  return null;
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
    trimmed.startsWith("#") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith(`${PROXY_PREFIX}/`)
  ) {
    return rawUrl;
  }

  try {
    const resolved = new URL(trimmed, currentTargetUrl);
    if (!/^https?:$/i.test(resolved.protocol)) return rawUrl;
    if (!isHostInList(resolved.hostname, allowedHosts)) return "#blocked-external";
    return `${PROXY_PREFIX}/${targetKey}${resolved.pathname}${resolved.search}`;
  } catch {
    return rawUrl;
  }
}

function rewriteHtmlAttributes(html, targetKey, currentTargetUrl, allowedHosts) {
  return html.replace(
    /(\s(?:href|src|action|data-src)=)(["'])([^"']*)(\2)/gi,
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
      return new Response(getBiblePortalHTML(clientIp), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      });
    }

    if (url.pathname === "/browse") {
      const rawInput = url.searchParams.get("u") || "";
      const filterRules = await fetchFilterRulesFromFirestore();
      const parsed = normalizeUrlInput(rawInput);

      if (!parsed) {
        const blockReason = isBlockedByFilter(null, rawInput, filterRules);
        if (blockReason) {
          return new Response(blockReason, { status: 403 });
        }
        return new Response("Enter a valid URL or select a bookmark.", { status: 400 });
      }

      const blockReason = isBlockedByFilter(parsed, rawInput, filterRules);
      if (blockReason) {
        return new Response(blockReason, { status: 403 });
      }

      const customHosts = [parsed.hostname.toLowerCase()];
      if (parsed.hostname.toLowerCase().startsWith("www.")) {
        customHosts.push(parsed.hostname.toLowerCase().slice(4));
      } else {
        customHosts.push("www." + parsed.hostname.toLowerCase());
      }

      return handleDirectWebProxy(request, parsed, [...new Set(customHosts)]);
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

async function handleDirectWebProxy(request, targetUrl, allowedHosts) {
  const reqHeaders = new Headers(request.headers);
  reqHeaders.set("Host", targetUrl.host);
  reqHeaders.set("Referer", targetUrl.origin + "/");
  reqHeaders.delete("origin");
  reqHeaders.delete("cf-connecting-ip");
  reqHeaders.delete("cf-ray");
  reqHeaders.delete("x-forwarded-proto");
  reqHeaders.delete("x-real-ip");
  reqHeaders.delete("accept-encoding");
  if (!reqHeaders.has("User-Agent")) {
    reqHeaders.set(
      "User-Agent",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );
  }

  let upstreamRes;
  try {
    upstreamRes = await fetch(targetUrl.toString(), {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      headers: reqHeaders,
      redirect: "follow"
    });
  } catch (err) {
    return new Response("Failed to load site: " + err.message, { status: 502 });
  }

  const resHeaders = new Headers(upstreamRes.headers);
  resHeaders.delete("Content-Security-Policy");
  resHeaders.delete("Content-Security-Policy-Report-Only");
  resHeaders.delete("X-Frame-Options");
  resHeaders.delete("Frame-Options");
  resHeaders.set("Access-Control-Allow-Origin", "*");

  const contentType = upstreamRes.headers.get("Content-Type") || "";
  if (contentType.includes("text/html")) {
    let html = await upstreamRes.text();
    const baseTag = `<base href="${targetUrl.toString().replace(/"/g, "&quot;")}">`;
    html = html.replace(/\s+(?:integrity|nonce)=["'][^"']*["']/gi, "");
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (m) => m + baseTag);
    } else {
      html = baseTag + html;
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

async function handleLockedProxy(request, url, targetKey, subPath) {
  const targetCfg = TARGETS[targetKey];
  if (!targetCfg) {
    return new Response("Blocked: Unknown portal target.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  let baseUrl;
  let customMoreUrl = null;
  if (targetCfg.dynamicFromFirestore) {
    customMoreUrl = await fetchMoreTargetFromFirestore();
    if (!customMoreUrl) {
      return new Response(
        `No valid website configured in Firestore collection "${OTHER_WEBSITES_COLLECTION}" (doc "${OTHER_WEBSITES_DOC_ID}").`,
        { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }
    baseUrl = customMoreUrl;
  } else {
    baseUrl = new URL(targetCfg.origin);
  }

  const allowedHosts = buildAllowedHostsForTarget(targetKey, customMoreUrl);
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

  const filterRules = await fetchFilterRulesFromFirestore();
  const blockReason = isBlockedByFilter(targetUrl, url.search, filterRules);
  if (blockReason) {
    return new Response(blockReason, {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  if (!/^https?:$/i.test(targetUrl.protocol) || !isHostInList(targetUrl.hostname, allowedHosts)) {
    return new Response("Blocked: Destination outside allowed targets.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }

  const reqHeaders = new Headers(request.headers);
  reqHeaders.set("Host", targetUrl.host);
  reqHeaders.set("Referer", baseUrl.origin + "/");
  reqHeaders.delete("origin");
  reqHeaders.delete("cf-connecting-ip");
  reqHeaders.delete("cf-ray");
  reqHeaders.delete("x-forwarded-proto");
  reqHeaders.delete("x-real-ip");
  reqHeaders.delete("accept-encoding");
  if (!reqHeaders.has("User-Agent")) {
    reqHeaders.set(
      "User-Agent",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );
  }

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
        if (!isHostInList(nextUrl.hostname, allowedHosts)) {
          return new Response("Blocked external redirect.", { status: 403 });
        }
        const rewrittenLoc = `${PROXY_PREFIX}/${targetKey}${nextUrl.pathname}${nextUrl.search}`;
        return new Response(null, {
          status: upstreamRes.status,
          headers: { Location: rewrittenLoc }
        });
      } catch {
        return new Response("Blocked invalid redirect.", { status: 403 });
      }
    }
  }

  const resHeaders = new Headers(upstreamRes.headers);
  resHeaders.delete("Content-Security-Policy");
  resHeaders.delete("Content-Security-Policy-Report-Only");
  resHeaders.delete("X-Frame-Options");
  resHeaders.delete("Frame-Options");
  resHeaders.set("Access-Control-Allow-Origin", "*");

  const contentType = upstreamRes.headers.get("Content-Type") || "";
  if (contentType.includes("text/html")) {
    let html = await upstreamRes.text();
    const routePrefix = `${PROXY_PREFIX}/${targetKey}`;
    const clientShim = [
      "<script>",
      "(function(){",
      "  const ALLOWED = " + JSON.stringify(allowedHosts) + ";",
      "  const ROUTE_PREFIX = " + JSON.stringify(routePrefix) + ";",
      "  const UPSTREAM_ORIGIN = " + JSON.stringify(baseUrl.origin) + ";",
      "  function isAllowedUrl(u){",
      "    try{",
      "      const p = new URL(u, UPSTREAM_ORIGIN);",
      "      if(p.origin === window.location.origin) return true;",
      "      return ALLOWED.some(function(h){ return p.hostname === h || p.hostname.endsWith('.' + h); });",
      "    }catch(e){ return false; }",
      "  }",
      "  function mapUrl(u){",
      "    if(!u || typeof u !== 'string') return u;",
      "    const t = u.trim();",
      "    if(t.startsWith('#') || t.startsWith('data:') || t.startsWith('blob:') || t.startsWith('javascript:')) return u;",
      "    if(t.startsWith(ROUTE_PREFIX + '/')) return t;",
      "    try{",
      "      const p = new URL(t, UPSTREAM_ORIGIN);",
      "      if(p.origin === window.location.origin){",
      "        if(p.pathname.startsWith(ROUTE_PREFIX + '/')) return p.pathname + p.search;",
      "        return ROUTE_PREFIX + p.pathname + p.search;",
      "      }",
      "      if(isAllowedUrl(p.toString())){",
      "        return ROUTE_PREFIX + p.pathname + p.search;",
      "      }",
      "      return null;",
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
      "      if(mapped === null) return Promise.reject(new Error('Blocked external request'));",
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

function getBiblePortalHTML(clientIp) {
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
      url: `${PROXY_PREFIX}/${key}/`
    }))
  );

  return [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />',
    "  <title>Online Bible</title>",
    "  <style>",
    "    :root { --bg: #0d0f13; --surface: #151820; --text: #e8eaef; --muted: #8a92a6; --accent: #d4af37; --border: #252a36; --danger: #ef4444; --warn: #f59e0b; }",
    "    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }",
    '    body { margin: 0; min-height: 100dvh; font-family: Georgia, "Times New Roman", serif; background: var(--bg); color: var(--text); line-height: 1.75; }',
    "    #readerView { display: block; }",
    "    #readerView.hidden { display: none; }",
    "    header { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.65rem; padding: 0.8rem 1rem; background: var(--surface); border-bottom: 1px solid var(--border); font-family: system-ui, -apple-system, sans-serif; }",
    "    .brand { font-size: 1.05rem; font-weight: 700; letter-spacing: 0.08em; color: var(--accent); }",
    "    .controls { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; width: 100%; }",
    "    select, input, button { min-height: 44px; background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 0.5rem 0.75rem; border-radius: 8px; font-size: 16px; }",
    "    select { flex: 1 1 120px; }",
    "    #filterInput { flex: 2 1 180px; }",
    "    select:focus, input:focus { outline: none; border-color: var(--accent); }",
    "    button { cursor: pointer; border-color: var(--accent); color: var(--accent); font-weight: 600; touch-action: manipulation; transition: background 0.15s; }",
    "    button:hover, button:active { background: rgba(212, 175, 55, 0.16); }",
    "    main { max-width: 760px; margin: 1.25rem auto; padding: 0 1rem calc(4.5rem + env(safe-area-inset-bottom)); }",
    "    .chapter-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding-bottom: 0.6rem; margin-bottom: 1rem; }",
    "    h1 { margin: 0; font-weight: 400; font-size: 1.55rem; }",
    "    .nav-btns { display: flex; gap: 0.45rem; font-family: system-ui, sans-serif; }",
    "    .nav-btns button { min-height: 40px; padding: 0.35rem 0.75rem; font-size: 14px; }",
    "    .verse { margin: 0.45rem 0; padding: 0.4rem 0.55rem; border-radius: 6px; cursor: pointer; transition: background 0.12s; }",
    "    .verse:hover, .verse:active { background: rgba(255, 255, 255, 0.05); }",
    "    .verse-num { font-family: system-ui, sans-serif; font-size: 0.74rem; font-weight: 600; color: var(--accent); vertical-align: super; margin-right: 0.4rem; user-select: none; }",
    "    #portalView { display: none; position: fixed; inset: 0; width: 100%; height: 100dvh; background: var(--bg); z-index: 50; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; flex-direction: column; }",
    "    #portalView.active { display: flex; }",
    "    #browserBar { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; padding: 0.55rem 0.75rem; background: var(--surface); border-bottom: 1px solid var(--border); }",
    "    .nav-icon-btn { min-height: 36px; padding: 0.3rem 0.6rem; font-size: 13px; border-radius: 7px; }",
    "    #addressBarInput { flex: 1 1 240px; min-height: 36px; padding: 0.35rem 0.7rem; font-size: 14px; }",
    "    #bookmarksBar { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; padding: 0.4rem 0.75rem; background: #11141b; border-bottom: 1px solid var(--border); font-size: 12px; }",
    "    .bookmark-chip { min-height: 28px; padding: 0.2rem 0.6rem; font-size: 12px; border-radius: 999px; border-color: var(--border); color: var(--text); background: var(--surface); }",
    "    .bookmark-chip:hover { border-color: var(--accent); color: var(--accent); }",
    "    #accountBadge { font-size: 12px; color: var(--muted); padding: 0 0.25rem; }",
    "    #namePromptBox, #warningScreen { display: none; align-items: center; justify-content: center; width: 100%; flex: 1; padding: 1.25rem; background: radial-gradient(circle at top, #1b202c 0%, #0d0f13 70%); }",
    "    #namePromptBox.active, #warningScreen.active { display: flex; }",
    "    .warning-card { width: 100%; max-width: 480px; background: var(--surface); border: 1px solid var(--warn); border-radius: 14px; padding: 1.5rem; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6); }",
    "    .warning-badge { display: inline-block; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--warn); background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.4); padding: 0.25rem 0.6rem; border-radius: 999px; margin-bottom: 0.75rem; }",
    "    .warning-card h2 { margin: 0 0 0.6rem; font-size: 1.3rem; color: var(--text); }",
    "    .warning-card p { margin: 0 0 1rem; font-size: 0.9rem; color: var(--muted); line-height: 1.5; }",
    "    .warning-actions { display: flex; flex-direction: column; gap: 0.6rem; }",
    "    #acceptTermsBtn, #nameSubmitBtn { background: var(--accent); color: #0d0f13; border-color: var(--accent); font-size: 15px; }",
    "    #cancelWarningBtn, #nameCancelBtn { background: transparent; color: var(--muted); border-color: var(--border); font-size: 14px; }",
    "    #frameStage { display: none; flex: 1; width: 100%; height: 100%; position: relative; }",
    "    #frameStage.active { display: block; }",
    "    #targetFrame { width: 100%; height: 100%; border: none; background: #ffffff; }",
    "    #dock { position: fixed; bottom: calc(14px + env(safe-area-inset-bottom)); right: calc(14px + env(safe-area-inset-right)); z-index: 2147483647; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }",
    "    #targetSelect { min-height: 42px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--accent); background: rgba(21, 24, 32, 0.92); color: var(--text); font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 600; }",
    "    .dock-btn { min-height: 42px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--accent); background: rgba(21, 24, 32, 0.92); color: var(--accent); font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 600; cursor: pointer; backdrop-filter: blur(6px); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45); touch-action: manipulation; }",
    "    #banScreen { display: none; position: fixed; inset: 0; z-index: 2147483647; background: rgba(13, 15, 19, 0.98); align-items: center; justify-content: center; padding: 1.25rem; font-family: system-ui, -apple-system, sans-serif; }",
    "    #banScreen.active { display: flex; }",
    "    .ban-card { width: 100%; max-width: 460px; background: var(--surface); border: 1px solid var(--danger); border-radius: 14px; padding: 1.5rem; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.75); }",
    "    .ban-card h2 { margin: 0 0 0.6rem; font-size: 1.25rem; color: var(--danger); }",
    "    .ban-card p { margin: 0; font-size: 0.95rem; color: var(--text); line-height: 1.55; }",
    "    .gate-err { color: var(--danger); font-size: 0.85rem; min-height: 1.1em; margin-top: 0.45rem; }",
    "    .gate-ok { color: var(--accent); font-size: 0.85rem; min-height: 1.1em; margin-top: 0.45rem; }",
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
    '      <div class="brand">RESURRECTION</div>',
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
    '  <div id="portalView" aria-label="Resurrection Account & Browser">',
    '    <div id="browserBar">',
    '      <button id="backBtn" class="nav-icon-btn" type="button">&larr;</button>',
    '      <button id="forwardBtn" class="nav-icon-btn" type="button">&rarr;</button>',
    '      <button id="addrReloadBtn" class="nav-icon-btn" type="button">Reload</button>',
    '      <form id="addressForm" style="display:flex;flex:1 1 260px;gap:0.4rem;margin:0">',
    '        <input id="addressBarInput" type="text" placeholder="Enter URL or search..." aria-label="Address bar" />',
    '        <button class="nav-icon-btn" type="submit">Go</button>',
    "      </form>",
    '      <span id="accountBadge">Not signed in</span>',
    "    </div>",
    '    <div id="bookmarksBar">',
    '      <span style="color:var(--muted);margin-right:0.25rem">Bookmarks:</span>',
    '      <div id="bookmarksList" style="display:flex;flex-wrap:wrap;gap:0.35rem"></div>',
    "    </div>",
    '    <div id="namePromptBox" role="dialog" aria-modal="true" aria-labelledby="namePromptTitle">',
    '      <div class="warning-card" style="border-color:var(--accent)">',
    '        <div class="warning-badge" style="color:var(--accent);background:rgba(212,175,55,0.14);border-color:rgba(212,175,55,0.4)">Account Sign Up</div>',
    '        <h2 id="namePromptTitle">Create Your Account</h2>',
    "        <p>Enter your name, email, and verification code to register your account.</p>",
    '        <form id="namePromptForm" class="warning-actions" style="flex-direction:column">',
    '          <input id="portalNameInput" type="text" maxlength="60" placeholder="Full Name" required />',
    '          <input id="portalEmailInput" type="email" maxlength="120" placeholder="Email Address" required />',
    '          <div style="display:flex;gap:0.45rem;align-items:center">',
    '            <input id="portalCodeInput" type="text" maxlength="24" placeholder="Verification Code" style="flex:1" required />',
    '            <button id="sendCodeBtn" type="button" style="white-space:nowrap">Send Code</button>',
    "          </div>",
    '          <div class="warning-actions">',
    '            <button id="nameSubmitBtn" type="submit">Verify &amp; Sign Up</button>',
    '            <button id="nameCancelBtn" type="button">Back to Bible</button>',
    "          </div>",
    "        </form>",
    '        <div id="portalCodeStatus" class="gate-ok"></div>',
    '        <div id="portalNameErr" class="gate-err"></div>',
    "      </div>",
    "    </div>",
    '    <div id="warningScreen" role="dialog" aria-modal="true" aria-labelledby="warningTitle">',
    '      <div class="warning-card">',
    '        <div class="warning-badge">Warning</div>',
    '        <h2 id="warningTitle">External Content Notice</h2>',
    "        <p>You are about to load an external resource through the portal. Please accept the terms and conditions to continue.</p>",
    '        <div class="warning-actions">',
    '          <button id="acceptTermsBtn" type="button">I Accept Terms and Conditions</button>',
    '          <button id="cancelWarningBtn" type="button">Back to Bible</button>',
    "        </div>",
    "      </div>",
    "    </div>",
    '    <div id="frameStage">',
    '      <iframe id="targetFrame" src="" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock" allow="accelerometer; camera; encrypted-media; geolocation; gyroscope; hid; microphone; midi; clipboard-read; clipboard-write; xr-spatial-tracking; gamepad; fullscreen" allowfullscreen></iframe>',
    "    </div>",
    '    <div id="dock">',
    '      <select id="targetSelect" aria-label="Portal Destination"></select>',
    '      <button id="bibleBtn" class="dock-btn" type="button">Bible</button>',
    '      <button id="reloadBtn" class="dock-btn" type="button">Reload</button>',
    '      <button id="fullscreenBtn" class="dock-btn" type="button">Fullscreen</button>',
    "    </div>",
    "  </div>",
    '  <script type="module">',
    '    import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";',
    '    import { getFirestore, doc, getDoc, setDoc, collection, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";',
    "    const FIREBASE_CONFIG = " + JSON.stringify(FIREBASE_CONFIG) + ";",
    "    const CLIENT_IP = " + JSON.stringify(clientIp) + ";",
    "    let db = null;",
    "    try {",
    "      const app = initializeApp(FIREBASE_CONFIG);",
    "      db = getFirestore(app);",
    "    } catch {}",
    '    const banScreen = document.getElementById("banScreen");',
    '    const readerView = document.getElementById("readerView");',
    '    const portalView = document.getElementById("portalView");',
    '    const namePromptBox = document.getElementById("namePromptBox");',
    '    const warningScreen = document.getElementById("warningScreen");',
    '    const frameStage = document.getElementById("frameStage");',
    '    const targetFrame = document.getElementById("targetFrame");',
    '    const namePromptForm = document.getElementById("namePromptForm");',
    '    const portalNameInput = document.getElementById("portalNameInput");',
    '    const portalEmailInput = document.getElementById("portalEmailInput");',
    '    const portalCodeInput = document.getElementById("portalCodeInput");',
    '    const sendCodeBtn = document.getElementById("sendCodeBtn");',
    '    const portalCodeStatus = document.getElementById("portalCodeStatus");',
    '    const portalNameErr = document.getElementById("portalNameErr");',
    '    const accountBadge = document.getElementById("accountBadge");',
    '    const bookmarksList = document.getElementById("bookmarksList");',
    "    let generatedCode = '';",
    "    let filterConfig = { domains: [], keywords: [] };",
    "    function sanitizeDocId(email) {",
    "      return String(email || '').trim().toLowerCase().replace(/[^a-z0-9._@-]/g, '_');",
    "    }",
    "    function showBanScreen() {",
    "      frameStage.classList.remove('active');",
    "      targetFrame.src = '';",
    "      banScreen.classList.add('active');",
    "    }",
    "    async function isAccountOrIpBanned(ip, email) {",
    "      if (!db) return false;",
    "      try {",
    "        if (ip && ip !== 'unknown') {",
    "          const d1 = await getDoc(doc(db, 'banned_users', ip));",
    "          if (d1.exists()) return true;",
    "          const qIp = query(collection(db, 'banned_users'), where('ip', '==', ip));",
    "          const sIp = await getDocs(qIp);",
    "          if (!sIp.empty) return true;",
    "        }",
    "        if (email) {",
    "          const cleanEmail = email.trim().toLowerCase();",
    "          const qEm = query(collection(db, 'banned_users'), where('email', '==', cleanEmail));",
    "          const sEm = await getDocs(qEm);",
    "          if (!sEm.empty) return true;",
    "        }",
    "      } catch {}",
    "      return false;",
    "    }",
    "    async function loadBookmarksFromFirestore() {",
    "      if (!db || !bookmarksList) return;",
    "      bookmarksList.innerHTML = '';",
    "      try {",
    "        const snap = await getDocs(collection(db, 'bookmarks'));",
    "        const items = [];",
    "        snap.forEach((d) => {",
    "          const data = d.data() || {};",
    "          if (data.url) {",
    "            items.push({ title: data.title || data.name || data.url, url: data.url, order: Number(data.order || 999) });",
    "          }",
    "        });",
    "        items.sort((a, b) => a.order - b.order);",
    "        items.forEach((bm) => {",
    "          const btn = document.createElement('button');",
    "          btn.type = 'button';",
    "          btn.className = 'bookmark-chip';",
    "          btn.textContent = bm.title;",
    "          btn.addEventListener('click', () => {",
    "            if (typeof window.navigateBrowserInput === 'function') {",
    "              window.navigateBrowserInput(bm.url);",
    "            }",
    "          });",
    "          bookmarksList.appendChild(btn);",
    "        });",
    "      } catch {}",
    "    }",
    "    async function loadFilterFromFirestore() {",
    "      const domains = [];",
    "      const keywords = [];",
    "      if (!db) return { domains, keywords };",
    "      try {",
    "        const snap = await getDocs(collection(db, 'filter'));",
    "        snap.forEach((d) => {",
    "          const data = d.data() || {};",
    "          if (Array.isArray(data.domains)) data.domains.forEach((x) => x && domains.push(String(x).toLowerCase()));",
    "          if (Array.isArray(data.keywords)) data.keywords.forEach((x) => x && keywords.push(String(x).toLowerCase()));",
    "          if (data.value) {",
    "            const t = String(data.type || '').toLowerCase();",
    "            if (t === 'keyword' || t === 'query') keywords.push(String(data.value).toLowerCase());",
    "            else { domains.push(String(data.value).toLowerCase()); keywords.push(String(data.value).toLowerCase()); }",
    "          }",
    "        });",
    "      } catch {}",
    "      return { domains, keywords };",
    "    }",
    "    window.isQueryOrUrlFiltered = function(inputText) {",
    "      const q = String(inputText || '').trim().toLowerCase();",
    "      if (!q) return false;",
    "      for (const d of filterConfig.domains) {",
    "        const clean = d.replace(/^https?:\\/\\//, '').replace(/^www\\./, '').split('/')[0];",
    "        if (clean && q.includes(clean)) return true;",
    "      }",
    "      for (const kw of filterConfig.keywords) {",
    "        if (kw && q.includes(kw)) return true;",
    "      }",
    "      return false;",
    "    };",
    "    sendCodeBtn.addEventListener('click', async function() {",
    "      const email = portalEmailInput.value.trim().toLowerCase();",
    "      portalNameErr.textContent = '';",
    "      portalCodeStatus.textContent = '';",
    "      if (!email || !email.includes('@')) {",
    "        portalNameErr.textContent = 'Please enter a valid email address first.';",
    "        return;",
    "      }",
    "      const code = String(Math.floor(100000 + Math.random() * 900000));",
    "      generatedCode = code;",
    "      if (db) {",
    "        try {",
    "          await setDoc(doc(db, 'verification_codes', sanitizeDocId(email)), {",
    "            email: email,",
    "            code: code,",
    "            createdAt: serverTimestamp()",
    "          }, { merge: true });",
    "        } catch {}",
    "      }",
    "      portalCodeStatus.textContent = 'Verification code generated (connect an email service to deliver automatically): ' + code;",
    "    });",
    "    window.handleLuke54Trigger = async function() {",
    "      readerView.classList.add('hidden');",
    "      portalView.classList.add('active');",
    "      namePromptBox.classList.remove('active');",
    "      warningScreen.classList.remove('active');",
    "      frameStage.classList.remove('active');",
    "      targetFrame.src = '';",
    "      filterConfig = await loadFilterFromFirestore();",
    "      await loadBookmarksFromFirestore();",
    "      const savedEmail = localStorage.getItem('resurrection_user_email') || '';",
    "      if (await isAccountOrIpBanned(CLIENT_IP, savedEmail)) {",
    "        showBanScreen();",
    "        return;",
    "      }",
    "      if (db && savedEmail) {",
    "        try {",
    "          const userSnap = await getDoc(doc(db, 'users', sanitizeDocId(savedEmail)));",
    "          if (userSnap.exists() && userSnap.data().verified && userSnap.data().name) {",
    "            accountBadge.textContent = userSnap.data().name;",
    "            warningScreen.classList.add('active');",
    "            return;",
    "          }",
    "        } catch {}",
    "      }",
    "      namePromptBox.classList.add('active');",
    "    };",
    "    namePromptForm.addEventListener('submit', async function(e) {",
    "      e.preventDefault();",
    "      const cleanName = portalNameInput.value.trim();",
    "      const cleanEmail = portalEmailInput.value.trim().toLowerCase();",
    "      const enteredCode = portalCodeInput.value.trim();",
    "      portalNameErr.textContent = '';",
    "      if (!cleanName || !cleanEmail) return;",
    "      if (!enteredCode) {",
    "        portalNameErr.textContent = 'Please enter the verification code.';",
    "        return;",
    "      }",
    "      let expectedCode = generatedCode;",
    "      if (db) {",
    "        try {",
    "          const codeSnap = await getDoc(doc(db, 'verification_codes', sanitizeDocId(cleanEmail)));",
    "          if (codeSnap.exists() && codeSnap.data().code) {",
    "            expectedCode = String(codeSnap.data().code).trim();",
    "          }",
    "        } catch {}",
    "      }",
    "      if (!expectedCode || enteredCode !== expectedCode) {",
    "        portalNameErr.textContent = 'Invalid verification code.';",
    "        return;",
    "      }",
    "      if (db) {",
    "        portalNameErr.textContent = 'Saving account...';",
    "        try {",
    "          await setDoc(doc(db, 'users', sanitizeDocId(cleanEmail)), {",
    "            name: cleanName,",
    "            email: cleanEmail,",
    "            verified: true,",
    "            updatedAt: serverTimestamp()",
    "          }, { merge: true });",
    "        } catch {}",
    "      }",
    "      localStorage.setItem('resurrection_user_email', cleanEmail);",
    "      accountBadge.textContent = cleanName;",
    "      portalNameErr.textContent = '';",
    "      namePromptBox.classList.remove('active');",
    "      warningScreen.classList.add('active');",
    "    });",
    "    (async function() {",
    "      filterConfig = await loadFilterFromFirestore();",
    "      await loadBookmarksFromFirestore();",
    "      const savedEmail = localStorage.getItem('resurrection_user_email') || '';",
    "      if (await isAccountOrIpBanned(CLIENT_IP, savedEmail)) {",
    "        showBanScreen();",
    "      }",
    "    })();",
    "  </" + "script>",
    "  <script>",
    "    (function() {",
    "      const TARGET_LIST = " + targetListJson + ";",
    '      const START_BOOK = "genesis";',
    "      const START_CHAPTER = 1;",
    "      const BOOKS = " + booksJson + ";",
    '      const readerView = document.getElementById("readerView");',
    '      const portalView = document.getElementById("portalView");',
    '      const namePromptBox = document.getElementById("namePromptBox");',
    '      const warningScreen = document.getElementById("warningScreen");',
    '      const acceptTermsBtn = document.getElementById("acceptTermsBtn");',
    '      const cancelWarningBtn = document.getElementById("cancelWarningBtn");',
    '      const nameCancelBtn = document.getElementById("nameCancelBtn");',
    '      const frameStage = document.getElementById("frameStage");',
    '      const targetFrame = document.getElementById("targetFrame");',
    '      const targetSelect = document.getElementById("targetSelect");',
    '      const addressForm = document.getElementById("addressForm");',
    '      const addressBarInput = document.getElementById("addressBarInput");',
    '      const backBtn = document.getElementById("backBtn");',
    '      const forwardBtn = document.getElementById("forwardBtn");',
    '      const addrReloadBtn = document.getElementById("addrReloadBtn");',
    '      const bookSelect = document.getElementById("bookSelect");',
    '      const chapterSelect = document.getElementById("chapterSelect");',
    '      const filterInput = document.getElementById("filterInput");',
    '      const versesContainer = document.getElementById("versesContainer");',
    '      const passageTitle = document.getElementById("passageTitle");',
    '      const bibleBtn = document.getElementById("bibleBtn");',
    '      const reloadBtn = document.getElementById("reloadBtn");',
    '      const fullscreenBtn = document.getElementById("fullscreenBtn");',
    "      const navHistory = [];",
    "      let navIndex = -1;",
    "      TARGET_LIST.forEach(function(item) {",
    '        const opt = document.createElement("option");',
    "        opt.value = item.url;",
    "        opt.textContent = item.label;",
    "        targetSelect.appendChild(opt);",
    "      });",
    "      function pushHistoryUrl(u) {",
    "        if (!u) return;",
    "        if (navHistory[navIndex] === u) return;",
    "        navHistory.splice(navIndex + 1);",
    "        navHistory.push(u);",
    "        navIndex = navHistory.length - 1;",
    "      }",
    "      function loadFrameUrl(u, recordHistory) {",
    "        if (!u) return;",
    "        if (typeof window.isQueryOrUrlFiltered === 'function' && window.isQueryOrUrlFiltered(u)) {",
    '          alert("This website or search query is blocked by the filter.");',
    "          return;",
    "        }",
    '        warningScreen.classList.remove("active");',
    '        namePromptBox.classList.remove("active");',
    '        frameStage.classList.add("active");',
    "        addressBarInput.value = u;",
    "        if (recordHistory !== false) pushHistoryUrl(u);",
    "        targetFrame.src = u;",
    "      }",
    "      window.navigateBrowserInput = function(rawInput) {",
    "        const trimmed = String(rawInput || '').trim();",
    "        if (!trimmed) return;",
    "        if (typeof window.isQueryOrUrlFiltered === 'function' && window.isQueryOrUrlFiltered(trimmed)) {",
    '          alert("This website or search query is blocked by the filter.");',
    "          return;",
    "        }",
    "        if (trimmed.startsWith('/go/')) {",
    "          loadFrameUrl(trimmed, true);",
    "          return;",
    "        }",
    "        const looksLikeUrl = /^(https?:\\/\\/)?[a-z0-9.-]+\\.[a-z]{2,}(\\/.*)?$/i.test(trimmed);",
    "        if (looksLikeUrl) {",
    "          const full = /^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed;",
    "          loadFrameUrl('/browse?u=' + encodeURIComponent(full), true);",
    "        } else {",
    "          loadFrameUrl('/browse?u=' + encodeURIComponent('https://duckduckgo.com/?q=' + trimmed), true);",
    "        }",
    "      };",
    '      addressForm.addEventListener("submit", function(e) {',
    "        e.preventDefault();",
    "        window.navigateBrowserInput(addressBarInput.value);",
    "      });",
    '      backBtn.addEventListener("click", function() {',
    "        if (navIndex > 0) {",
    "          navIndex -= 1;",
    "          loadFrameUrl(navHistory[navIndex], false);",
    "        }",
    "      });",
    '      forwardBtn.addEventListener("click", function() {',
    "        if (navIndex < navHistory.length - 1) {",
    "          navIndex += 1;",
    "          loadFrameUrl(navHistory[navIndex], false);",
    "        }",
    "      });",
    '      addrReloadBtn.addEventListener("click", function() {',
    "        if (navHistory[navIndex]) loadFrameUrl(navHistory[navIndex], false);",
    "      });",
    "      function getSelectedTargetUrl() {",
    "        return targetSelect.value || (TARGET_LIST[0] && TARGET_LIST[0].url) || '/go/kickmx/';",
    "      }",
    "      function onLuke54Click() {",
    "        if (typeof window.handleLuke54Trigger === 'function') {",
    "          window.handleLuke54Trigger();",
    "        } else {",
    '          readerView.classList.add("hidden");',
    '          portalView.classList.add("active");',
    '          warningScreen.classList.add("active");',
    "        }",
    "      }",
    "      function acceptAndLoadSite() {",
    "        loadFrameUrl(getSelectedTargetUrl(), true);",
    "      }",
    "      function closePortal() {",
    '        frameStage.classList.remove("active");',
    '        targetFrame.src = "";',
    '        warningScreen.classList.remove("active");',
    '        namePromptBox.classList.remove("active");',
    '        portalView.classList.remove("active");',
    '        readerView.classList.remove("hidden");',
    "      }",
    '      targetSelect.addEventListener("change", function() {',
    '        if (frameStage.classList.contains("active")) {',
    "          loadFrameUrl(getSelectedTargetUrl(), true);",
    "        }",
    "      });",
    "      BOOKS.forEach(function(book) {",
    '        const opt = document.createElement("option");',
    "        opt.value = book.id;",
    "        opt.textContent = book.name;",
    "        if (book.id === START_BOOK) opt.selected = true;",
    "        bookSelect.appendChild(opt);",
    "      });",
    "      function populateChapters(bookId, selectedChap) {",
    "        const chapToSelect = selectedChap || 1;",
    "        const book = BOOKS.find(function(b) { return b.id === bookId; }) || BOOKS[0];",
    '        chapterSelect.innerHTML = "";',
    "        for (let i = 1; i <= book.chapters; i++) {",
    '          const opt = document.createElement("option");',
    "          opt.value = i;",
    '          opt.textContent = "Chapter " + i;',
    "          if (i === Number(chapToSelect)) opt.selected = true;",
    "          chapterSelect.appendChild(opt);",
    "        }",
    "      }",
    "      async function loadChapter(bookId, chapterNum) {",
    '        filterInput.value = "";',
    "        const bookObj = BOOKS.find(function(b) { return b.id === bookId; }) || BOOKS[0];",
    "        const chap = Number(chapterNum);",
    '        passageTitle.textContent = bookObj.name + " " + chap;',
    '        versesContainer.textContent = "Loading scripture...";',
    "        try {",
    '          const apiUrl = "https://cdn.jsdelivr.net/gh/wldeh/bible-api/bibles/en-kjv/books/" + encodeURIComponent(bookId) + "/chapters/" + chap + ".json";',
    "          const res = await fetch(apiUrl);",
    '          if (!res.ok) throw new Error("Passage not found");',
    "          const json = await res.json();",
    '          versesContainer.innerHTML = "";',
    "          const seen = new Set();",
    "          (json.data || []).forEach(function(entry) {",
    "            const num = parseInt(entry.verse, 10);",
    "            if (isNaN(num) || seen.has(num) || num < seen.size) return;",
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
    '            v54.addEventListener("click", onLuke54Click);',
    "            versesContainer.appendChild(v54);",
    "          }",
    "        } catch (err) {",
    '          versesContainer.textContent = "Failed to load chapter. Please check your connection.";',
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
    "        else if (idx > 0) { const prevBook = BOOKS[idx - 1]; bookSelect.value = prevBook.id; populateChapters(prevBook.id, prevBook.chapters); loadChapter(prevBook.id, prevBook.chapters); }",
    "      });",
    '      document.getElementById("nextChap").addEventListener("click", function() {',
    "        const idx = BOOKS.findIndex(function(b) { return b.id === bookSelect.value; });",
    "        const book = BOOKS[idx];",
    "        const chap = Number(chapterSelect.value);",
    "        if (chap < book.chapters) { chapterSelect.value = chap + 1; loadChapter(bookSelect.value, chap + 1); }",
    "        else if (idx < BOOKS.length - 1) { const nextBook = BOOKS[idx + 1]; bookSelect.value = nextBook.id; populateChapters(nextBook.id, 1); loadChapter(nextBook.id, 1); }",
    "      });",
    '      acceptTermsBtn.addEventListener("click", acceptAndLoadSite);',
    '      cancelWarningBtn.addEventListener("click", closePortal);',
    '      nameCancelBtn.addEventListener("click", closePortal);',
    '      bibleBtn.addEventListener("click", closePortal);',
    '      reloadBtn.addEventListener("click", function() {',
    '        if (frameStage.classList.contains("active")) loadFrameUrl(getSelectedTargetUrl(), false);',
    "      });",
    '      fullscreenBtn.addEventListener("click", async function() {',
    "        try {",
    "          if (document.fullscreenElement) await document.exitFullscreen();",
    "          else await document.documentElement.requestFullscreen();",
    "        } catch (err) {}",
    "      });",
    '      document.addEventListener("fullscreenchange", function() {',
    '        fullscreenBtn.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";',
    "      });",
    "      populateChapters(START_BOOK, START_CHAPTER);",
    "      loadChapter(START_BOOK, START_CHAPTER);",
    "    })();",
    "  </" + "script>",
    "</body>",
    "</html>"
  ].join("\n");
}
