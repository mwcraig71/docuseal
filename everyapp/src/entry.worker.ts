import { everyApp, gatewayUrl } from "@every-app/sdk/server";
import { d1Jar } from "./jar.ts";
import { handle } from "./proxy.ts";

const DEFAULT_UPSTREAM = "https://docuseal-f0fq.onrender.com";

function gatewayHome(env: StrsealEnv): string | null {
  if (!env.GATEWAY_URL) return null;
  try {
    return new URL(gatewayUrl(env)).origin;
  } catch {
    return null;
  }
}

// everyApp() verifies the Gateway's signed identity before this runs.
export default everyApp<StrsealEnv>(async (request, env, _ctx, user) =>
  handle(request, user, {
    upstream: (env.STRSEAL_URL || DEFAULT_UPSTREAM).trim(),
    gatewayHome: gatewayHome(env),
    jar: d1Jar(env.DB),
    fetch: (input, init) => fetch(input, init),
  }),
);
