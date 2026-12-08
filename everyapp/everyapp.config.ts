import { defineEveryApp } from "@every-app/sdk";

// STRSeal (Strinteg's DocuSeal fork) behind the EveryApp Gateway.
// DocuSeal is a Rails app, which a Worker can't run, so it keeps running on
// Render and this Worker passes requests through to it. The Gateway never
// hands an app the browser's cookies, so the Worker keeps each member's
// STRSeal sign-in in D1. Signers outside Strinteg keep using the Render links
// that STRSeal emails them.
export default defineEveryApp({
  id: "strseal",
  name: "STRSeal",
  description: "Send documents for signature and stamp them with PE seals (DocuSeal).",
  icon: "/everyapp-icon.svg",
  access: "everyone",
  publicAssets: ["/everyapp-icon.svg"],
  resources: { d1: ["DB"] },
  migrations: { engine: "d1-sql", dir: "migrations", binding: "DB" },
  settings: [
    {
      name: "STRSEAL_URL",
      why: "Where STRSeal (the DocuSeal fork) runs, e.g. its Render address.",
      type: "url",
      default: "https://docuseal-f0fq.onrender.com",
    },
  ],
});
