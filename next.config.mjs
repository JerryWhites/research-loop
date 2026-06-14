/** @type {import('next').NextConfig} */
const nextConfig = {
  // better-sqlite3-style native libs aren't used (libSQL is N-API),
  // but mark server-only packages external to keep bundling clean.
  serverExternalPackages: ["@libsql/client", "@modelcontextprotocol/sdk"],
};

export default nextConfig;
