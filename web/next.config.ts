import type { NextConfig } from "next";

const config: NextConfig = {
  // postgres.js roda só no servidor
  serverExternalPackages: ["postgres", "web-push"],
  // a home lê o geojson do disco para desenhar o minimapa
  outputFileTracingIncludes: { "/": ["./public/br_estados.json"] },
};

export default config;
