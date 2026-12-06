import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/certificates/**": ["./assets/**/*"],
    "/verify/**": ["./assets/**/*"],
  },
};

export default nextConfig;
