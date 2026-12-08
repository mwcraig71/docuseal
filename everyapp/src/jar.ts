/**
 * A member's STRSeal cookies, kept on the server.
 *
 * The Gateway strips `Cookie` from requests it passes to an app and
 * `Set-Cookie` from what the app sends back, so DocuSeal's Rails session
 * can't live in the browser. The Worker keeps it per Gateway member instead
 * and replays it on every request to STRSeal.
 */

export interface StoredCookie {
  value: string;
  /** Epoch ms, or null for a session cookie. */
  expires: number | null;
}

export type CookieMap = Record<string, StoredCookie>;

export interface JarStore {
  load(userId: string): Promise<CookieMap>;
  save(userId: string, cookies: CookieMap): Promise<void>;
}

/** Drops expired cookies. */
export function live(cookies: CookieMap, now = Date.now()): CookieMap {
  const out: CookieMap = {};
  for (const [name, c] of Object.entries(cookies)) {
    if (c.expires === null || c.expires > now) out[name] = c;
  }
  return out;
}

/** The `Cookie` header for a jar, or null when it's empty. */
export function cookieHeader(cookies: CookieMap, now = Date.now()): string | null {
  const parts = Object.entries(live(cookies, now)).map(([n, c]) => `${n}=${c.value}`);
  return parts.length ? parts.join("; ") : null;
}

/**
 * Applies `Set-Cookie` header values to a jar. Returns the new jar and
 * whether anything changed. Path and Domain are ignored: there is one
 * upstream host and DocuSeal scopes its cookies to `/`.
 */
export function applySetCookies(
  jar: CookieMap,
  setCookies: readonly string[],
  now = Date.now(),
): { jar: CookieMap; changed: boolean } {
  const next: CookieMap = { ...jar };
  let changed = false;
  for (const raw of setCookies) {
    const [pair, ...attrs] = raw.split(";");
    const eq = pair!.indexOf("=");
    if (eq <= 0) continue;
    const name = pair!.slice(0, eq).trim();
    const value = pair!.slice(eq + 1).trim();
    let expires: number | null = null;
    let maxAgeSeen = false;
    for (const a of attrs) {
      const [k, ...rest] = a.split("=");
      const key = k!.trim().toLowerCase();
      const v = rest.join("=").trim();
      if (key === "max-age") {
        const secs = Number(v);
        if (Number.isFinite(secs)) {
          expires = now + secs * 1000;
          maxAgeSeen = true;
        }
      } else if (key === "expires" && !maxAgeSeen) {
        const t = Date.parse(v);
        if (!Number.isNaN(t)) expires = t;
      }
    }
    if (expires !== null && expires <= now) {
      if (name in next) {
        delete next[name];
        changed = true;
      }
      continue;
    }
    const prev = next[name];
    if (!prev || prev.value !== value || prev.expires !== expires) {
      next[name] = { value, expires };
      changed = true;
    }
  }
  return { jar: next, changed };
}

/** The jar in D1 (strongly consistent, so a sign-in is seen by the next request). */
export function d1Jar(db: D1Database): JarStore {
  return {
    async load(userId) {
      const row = await db
        .prepare("SELECT cookies FROM cookie_jar WHERE user_id = ?")
        .bind(userId)
        .first<{ cookies: string }>();
      if (!row) return {};
      try {
        return live(JSON.parse(row.cookies) as CookieMap);
      } catch {
        return {};
      }
    },
    async save(userId, cookies) {
      await db
        .prepare(
          "INSERT INTO cookie_jar (user_id, cookies, updated_at) VALUES (?, ?, ?) " +
            "ON CONFLICT(user_id) DO UPDATE SET cookies = excluded.cookies, updated_at = excluded.updated_at",
        )
        .bind(userId, JSON.stringify(live(cookies)), Date.now())
        .run();
    },
  };
}
