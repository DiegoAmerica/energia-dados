import type { NextConfig } from "next";

const config: NextConfig = {
  // postgres.js roda só no servidor
  serverExternalPackages: ["postgres"],
};

export default config;
