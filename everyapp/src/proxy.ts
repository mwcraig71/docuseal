import type { EveryAppUser } from "@every-app/sdk/server";
import { barHtml, ICON } from "./bar.ts";
import { applySetCookies, cookieHeader, type JarStore } from "./jar.ts";

export interface Deps {
  /** STRSeal's own address (Render). */
  upstream: string;
  /** The Gateway's home page, or null when GATEWAY_URL isn't set (bar hidden). */
  gatewayHome: string | null;
  jar: JarStore;
  fetch: typeof fetch;
}

// Request headers passed on to STRSeal. Everything else stays behind,
// above all the Gateway's x-everyapp-* identity headers.
const FORWARD = [
  "accept",
  "accept-language",
  "cache-control",
  "content-type",
  "if-modified-since",
  "if-none-match",
  "if-range",
  "pragma",
  "range",
  "turbo-frame",
  "user-agent",
  "x-csrf-token",
  "x-requested-with",
  "x-turbo-request-id",
];

// Response headers never sent back to the browser.
const DROP_RESPONSE = ["set-cookie", "content-length", "content-encoding", "transfer-encoding", "connection", "keep-alive"];

// Signing links for people outside Strinteg (/d/ start form, /s/ submit form,
// /p/ draw signature, /e/ completed copy). They stay on STRSeal's own address,
// which anyone can open; the Gateway would ask them to sign in.
const SIGNER_PATH = /^\/(d|s|p|e)\//;

const REWRITE_TYPES = /^(text\/html|application\/json|text\/vnd\.turbo-stream\.html)/i;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Points STRSeal's absolute links at this app, so a click stays behind the
 * Gateway with the member's sign-in. Signer links keep STRSeal's address.
 */
export function rewriteBody(body: string, upstreamOrigin: string, appOrigin: string): string {
  const re = new RegExp(`${escapeRe(upstreamOrigin)}(?=[/"'?#\\s<]|$)(/[^"'\\s<>]*)?`, "g");
  return body.replace(re, (whole, path: string | undefined) => {
    if (path && SIGNER_PATH.test(path)) return whole;
    return appOrigin + (path ?? "");
  });
}

/** A redirect to STRSeal becomes a redirect within this app (signer pages included: the member is signed in here). */
export function rewriteLocation(location: string, upstreamOrigin: string): string {
  try {
    const u = new URL(location, upstreamOrigin + "/");
    if (u.origin !== upstreamOrigin) return location;
    return u.pathname + u.search + u.hash;
  } catch {
    return location;
  }
}

/** Adds the "‹ All apps" bar right after <body ...>. Pages without a body (Turbo frames, JSON) are left alone. */
export function injectBar(html: string, gatewayHome: string): string {
  const m = /<body\b[^>]*>/i.exec(html);
  if (!m) return html;
  const at = m.index + m[0].length;
  return html.slice(0, at) + barHtml(gatewayHome) + html.slice(at);
}

function forwardedHeaders(request: Request, upstreamOrigin: string, cookie: string | null): Headers {
  const h = new Headers();
  for (const name of FORWARD) {
    const v = request.headers.get(name);
    if (v !== null) h.set(name, v);
  }
  const appOrigin = new URL(request.url).origin;
  // Rails checks Origin against its own address before accepting a form post.
  const origin = request.headers.get("origin");
  if (origin) h.set("origin", origin === appOrigin ? upstreamOrigin : origin);
  const referer = request.headers.get("referer");
  if (referer?.startsWith(appOrigin)) h.set("referer", upstreamOrigin + referer.slice(appOrigin.length));
  if (cookie) h.set("cookie", cookie);
  h.set("x-forwarded-proto", "https");
  return h;
}

export async function handle(request: Request, user: EveryAppUser | null, deps: Deps): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/everyapp-icon.svg") {
    return new Response(ICON, {
      headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
    });
  }
  if (url.pathname === "/everyapp-healthz") return new Response("ok");

  // The Gateway already refuses anyone signed out; this guards against a route ever being made public.
  if (!user) return new Response("Signed out. Reload the page and sign in again.", { status: 401 });

  let upstreamOrigin: string;
  try {
    upstreamOrigin = new URL(deps.upstream).origin;
  } catch {
    return new Response("STRSEAL_URL isn't a valid address. Set it with everyapp configure strseal.", { status: 500 });
  }

  const jar = await deps.jar.load(user.id);
  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method,
    headers: forwardedHeaders(request, upstreamOrigin, cookieHeader(jar)),
    body: hasBody ? request.body : undefined,
    redirect: "manual",
  };
  if (hasBody) init.duplex = "half";

  let upstream: Response;
  try {
    upstream = await deps.fetch(upstreamOrigin + url.pathname + url.search, init);
  } catch (err) {
    console.error("STRSeal unreachable:", (err as Error).message);
    return new Response("STRSeal didn't answer. If it's on Render's free plan it may be waking up: try again in a minute.", {
      status: 502,
    });
  }

  const setCookies = upstream.headers.getSetCookie?.() ?? [];
  if (setCookies.length) {
    const { jar: next, changed } = applySetCookies(jar, setCookies);
    if (changed) await deps.jar.save(user.id, next);
  }

  const headers = new Headers(upstream.headers);
  for (const name of DROP_RESPONSE) headers.delete(name);
  const location = upstream.headers.get("location");
  if (location) headers.set("location", rewriteLocation(location, upstreamOrigin));

  const type = upstream.headers.get("content-type") ?? "";
  if (!REWRITE_TYPES.test(type) || method === "HEAD" || upstream.status === 204 || upstream.status === 304) {
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
  }

  let body = rewriteBody(await upstream.text(), upstreamOrigin, url.origin);
  if (deps.gatewayHome && /^text\/html/i.test(type)) body = injectBar(body, deps.gatewayHome);
  return new Response(body, { status: upstream.status, statusText: upstream.statusText, headers });
}
