import { DEFAULT_TARGET_KEY, PROXY_PREFIX, TARGETS } from "./config.js";
import { detectTargetFromReferer, handleLockedProxy } from "./proxy.js";
import { getChristmasBiblePortalHTML } from "./portalHtml.js";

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
    if (inferredTarget && TARGETS[inferredTarget]) {
      return handleLockedProxy(request, url, inferredTarget, url.pathname);
    }

    return new Response("Not found", { status: 404 });
  }
};
