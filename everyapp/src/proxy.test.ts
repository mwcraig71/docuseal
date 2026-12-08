import { describe, expect, it } from "vitest";
import { applySetCookies, cookieHeader, type CookieMap, type JarStore } from "./jar.ts";
import { handle, injectBar, rewriteBody, rewriteLocation } from "./proxy.ts";

const UP = "https://docuseal-62pz.onrender.com";
const APP = "https://strseal.apps.strinteg.dev";
const USER = { id: "u1", email: "m@example.com" } as never;

function memJar(): JarStore & { data: Map<string, CookieMap> } {
  const data = new Map<string, CookieMap>();
  return { data, load: async (id) => data.get(id) ?? {}, save: async (id, c) => void data.set(id, c) };
}

describe("cookie jar", () => {
  it("stores, replays and deletes cookies", () => {
    const now = 1_000_000;
    let { jar } = applySetCookies({}, ["_docuseal_session=abc; path=/; secure; HttpOnly", "remember=1; Max-Age=60"], now);
    expect(cookieHeader(jar, now)).toBe("_docuseal_session=abc; remember=1");
    expect(cookieHeader(jar, now + 61_000)).toBe("_docuseal_session=abc");
    ({ jar } = applySetCookies(jar, ["_docuseal_session=; Expires=Thu, 01 Jan 1970 00:00:00 GMT"], now));
    expect(jar["_docuseal_session"]).toBeUndefined();
  });
});

describe("rewrites", () => {
  it("keeps signer links on STRSeal and moves app links here", () => {
    const html = `<a href="${UP}/templates/1">t</a> <a href="${UP}/s/abc">sign</a> data-text="${UP}/d/xyz" ${UP}`;
    expect(rewriteBody(html, UP, APP)).toBe(
      `<a href="${APP}/templates/1">t</a> <a href="${UP}/s/abc">sign</a> data-text="${UP}/d/xyz" ${APP}`,
    );
  });
  it("leaves look-alike hosts alone", () => {
    expect(rewriteBody(`${UP}.evil.com/x`, UP, APP)).toBe(`${UP}.evil.com/x`);
  });
  it("makes upstream redirects relative", () => {
    expect(rewriteLocation(`${UP}/submissions?x=1`, UP)).toBe("/submissions?x=1");
    expect(rewriteLocation("https://other.example/", UP)).toBe("https://other.example/");
  });
  it("puts the bar right after <body>", () => {
    const out = injectBar('<html><body class="a">hi</body></html>', "https://apps.strinteg.dev");
    expect(out).toMatch(/<body class="a"><style>.*<div class="ea-bar"><a href="https:\/\/apps.strinteg.dev".*All apps<\/a><\/div>hi/);
    expect(injectBar("<turbo-frame>x</turbo-frame>", "https://g")).toBe("<turbo-frame>x</turbo-frame>");
  });
});

describe("handle", () => {
  it("forwards with the jar, strips identity headers, saves new cookies", async () => {
    const jar = memJar();
    jar.data.set("u1", { _docuseal_session: { value: "old", expires: null } });
    let seen: Request | undefined;
    const res = await handle(
      new Request(`${APP}/templates?page=2`, {
        method: "POST",
        headers: {
          origin: APP,
          referer: `${APP}/templates`,
          "x-everyapp-identity": "secret",
          "x-csrf-token": "tok",
          "content-type": "application/x-www-form-urlencoded",
        },
        body: "a=1",
      }),
      USER,
      {
        upstream: UP,
        gatewayHome: "https://apps.strinteg.dev",
        jar,
        fetch: async (input, init) => {
          seen = new Request(input, init);
          const h = new Headers({ location: `${UP}/templates/9`, "content-type": "text/html" });
          h.append("set-cookie", "_docuseal_session=new; path=/; HttpOnly");
          return new Response("", { status: 302, headers: h });
        },
      },
    );
    expect(seen!.url).toBe(`${UP}/templates?page=2`);
    expect(seen!.headers.get("cookie")).toBe("_docuseal_session=old");
    expect(seen!.headers.get("origin")).toBe(UP);
    expect(seen!.headers.get("referer")).toBe(`${UP}/templates`);
    expect(seen!.headers.get("x-csrf-token")).toBe("tok");
    expect(seen!.headers.get("x-everyapp-identity")).toBeNull();
    expect(await seen!.text()).toBe("a=1");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/templates/9");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(jar.data.get("u1")!["_docuseal_session"]!.value).toBe("new");
  });

  it("adds the bar to HTML pages", async () => {
    const res = await handle(new Request(`${APP}/`), USER, {
      upstream: UP,
      gatewayHome: "https://apps.strinteg.dev",
      jar: memJar(),
      fetch: async () => new Response("<html><body><a href=\"" + UP + "/settings\">s</a></body></html>", { headers: { "content-type": "text/html; charset=utf-8" } }),
    });
    const html = await res.text();
    expect(html).toContain("All apps");
    expect(html).toContain(`href="${APP}/settings"`);
  });

  it("hides the bar without a Gateway URL and refuses signed-out requests", async () => {
    const deps = { upstream: UP, gatewayHome: null, jar: memJar(), fetch: async () => new Response("<body>x</body>", { headers: { "content-type": "text/html" } }) };
    expect(await (await handle(new Request(`${APP}/`), USER, deps)).text()).toBe("<body>x</body>");
    expect((await handle(new Request(`${APP}/`), null, deps)).status).toBe(401);
  });
});
