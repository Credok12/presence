import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Toutes les pages sont privées et affichent des données à jour :
  // le cache de composants n'apporte rien ici.
  cacheComponents: false,
  poweredByHeader: false,
  serverExternalPackages: ["better-sqlite3", "exceljs"],
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
