import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite is the local development database. It ships WASM, so the
  // bundler must leave it as a plain Node.js import.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default config;
