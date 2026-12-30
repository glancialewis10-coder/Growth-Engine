import type { NextConfig } from "next";
export default { poweredByHeader: false, experimental: { serverActions: { bodySizeLimit: "4mb" } }, async headers() { return [{ source: "/crm/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }, { key: "Cache-Control", value: "private, no-store" }] }]; } } satisfies NextConfig;
