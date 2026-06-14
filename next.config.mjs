/** @type {import('next').NextConfig} */
const nextConfig = {
  // better-sqlite3-style native libs aren't used (libSQL is N-API),
  // but mark server-only packages external to keep bundling clean.
  serverExternalPackages: ["@libsql/client", "@modelcontextprotocol/sdk"],
  // Security headers applied to every response. We deliberately avoid a strict
  // Content-Security-Policy `default-src` (Next's streaming/hydration uses
  // inline scripts that would need per-request nonces), but still lock down the
  // safe directives (framing, object/base) plus the standard hardening headers.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(self)",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
