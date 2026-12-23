import path from "node:path";
import type { NextConfig } from "next";

// One .env at the repo root serves both the pipeline and the web app.
// Hosts such as Vercel set real environment variables instead, and those win.
try {
  process.loadEnvFile(path.join(import.meta.dirname, "..", ".env"));
} catch {}

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false, // the root AGENTS.md covers this repo
  turbopack: { root: import.meta.dirname },
};

export default config;
