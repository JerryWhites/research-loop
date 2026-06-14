/** @type {import('next').NextConfig} */
const nextConfig = {
  // better-sqlite3-style native libs aren't used (libSQL is N-API),
  // but mark server-only packages external to keep bundling clean.
  serverExternalPackages: ["@libsql/client", "@modelcontextprotocol/sdk"],
  // ensureSchema() reads lib/db/schema.sql at runtime via a path built from
  // import.meta.url, which Next's tracer can't follow — include it explicitly
  // so it ships in every serverless function bundle (e.g. on Vercel).
  outputFileTracingIncludes: {
    "/**": ["./lib/db/schema.sql"],
  },
};

export default nextConfig;
