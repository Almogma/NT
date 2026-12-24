/**
 * Serves the public site to people who hold a link that has not expired. See SHARING.md.
 *
 * A link is /s/<token>. The KV namespace LINKS holds {"label", "expires"} under the SHA-256 of the
 * token, so whoever reads the list cannot open the site with it. Deleting an entry ends its link.
 */
const COOKIE = "share";
const CLOSED_PAGE = `<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TCG MA</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 2rem; padding: 1.5rem; box-sizing: border-box; background: #191512; color: #f4ece0; font: 1.1rem/1.6 system-ui, sans-serif; text-align: center }
  h1 { margin: 0; font-size: 1.5rem } p { margin: .25rem 0 0; opacity: .8 }
</style>
<main><h1>הקישור אינו פעיל</h1><p>ייתכן שפג תוקפו. אפשר לבקש קישור חדש ממי ששלח אותו.</p></main>
<section lang="en" dir="ltr"><h1>This link is not active</h1><p>It may have expired. Ask the person who sent it for a new one.</p></section>
</html>`;

export async function keyOf(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Seconds left for this token, or 0. */
async function secondsLeft(token, links) {
  if (!/^[\w-]{20,64}$/.test(token ?? "")) return 0;
  const link = await links.get(await keyOf(token), "json");
  const left = Math.floor((Date.parse(link?.expires) - Date.now()) / 1000);
  return left > 0 ? left : 0;
}

const PRIVATE = { "cache-control": "private, no-cache", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" };

const closed = () => new Response(CLOSED_PAGE, { status: 403, headers: { ...PRIVATE, "content-type": "text/html; charset=utf-8" } });

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
    const { pathname, search } = new URL(request.url);

    const token = /^\/s\/([^/]+)\/?$/.exec(pathname)?.[1];
    if (token) {
      const left = await secondsLeft(token, env.LINKS);
      if (!left) return closed();
      const cookie = `${COOKIE}=${token}; Path=/; Max-Age=${left}; HttpOnly; Secure; SameSite=Lax`;
      return new Response(null, { status: 302, headers: { ...PRIVATE, location: "/", "set-cookie": cookie } });
    }

    const held = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
    const left = await secondsLeft(held, env.LINKS);
    if (!left) return closed();

    // The site's own service worker keeps pages for offline use, which would outlive the link.
    if (pathname.endsWith("/sw.js")) {
      return new Response('importScripts("./push.js");\n', { headers: { ...PRIVATE, "content-type": "text/javascript" } });
    }

    const asked = request.headers.get("if-none-match");
    const answer = await fetch(env.SITE + pathname + search, {
      method: request.method,
      headers: asked ? { "if-none-match": asked } : {},
      redirect: "manual",
    });
    const response = new Response(answer.body, answer);
    for (const [name, value] of Object.entries(PRIVATE)) response.headers.set(name, value);
    // An open page asks again when the link ends, and gets the closed one.
    if (response.headers.get("content-type")?.startsWith("text/html")) response.headers.set("refresh", String(left + 1));
    const target = response.headers.get("location");
    if (target) {
      const base = new URL(env.SITE);
      const to = new URL(target, env.SITE + pathname);
      if (to.host === base.host && to.pathname.startsWith(base.pathname)) response.headers.set("location", to.pathname.slice(base.pathname.length) + to.search);
    }
    return response;
  },
};
