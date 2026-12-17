import type { NextConfig } from "next";

/**
 * cacheComponents bewusst deaktiviert: MYNIVO rendert nahezu ausschließlich
 * personalisierte, per RLS geschützte Daten. Dynamisches Rendering pro Anfrage
 * schließt aus, dass personenbezogene Inhalte serverseitig zwischengespeichert
 * und anderen Nutzern ausgeliefert werden. Siehe ARCHITECTURE.md.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "26mb" },
    // Client-Router-Cache: bereits besuchte Seiten erscheinen beim Zurückwechseln sofort.
    // Nur im Browser des jeweiligen Nutzers; Server Actions (revalidatePath) und
    // router.refresh() verwerfen den Cache, Echtzeit-Seiten aktualisieren sich selbst.
    staleTimes: { dynamic: 60, static: 300 },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
