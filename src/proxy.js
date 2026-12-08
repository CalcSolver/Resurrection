import { PROXY_PREFIX, BLOCKED_HOSTS, TARGETS } from "./config.js";

export function isBlockedHost(hostnameOrUrl) {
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

export function detectTargetFromReferer(request) {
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

export async function handleLockedProxy(request, url, targetKey, subPath) {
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
