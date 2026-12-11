import type { NextConfig } from "next";

// Tells browsers to use only https, for a year. Never sent from a computer at http://localhost.
const https = (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://");

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Our AGENTS.md is written by people; keep Next.js from editing it.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Room for one attached file of 4 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // The per-request Content-Security-Policy is set in src/proxy.ts.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
    {
      // These addresses contain a secret, so never pass them on.
      source: "/:path(invite|reset-password)/:rest*",
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    },
  ],
};

export default config;
