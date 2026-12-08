import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  server: {
    // `everyapp dev` passes the port in PORT.
    host: "127.0.0.1",
    port: Number(process.env.PORT ?? 3001),
    strictPort: true,
  },
  // Reads cloudflare.config.ts. Local dev never touches remote resources.
  plugins: [cloudflare({ remoteBindings: false })],
});
