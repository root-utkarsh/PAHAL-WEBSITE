import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
  outputFileTracingIncludes: {
    "/api/certificates/**": ["./assets/**/*"],
    "/verify/**": ["./assets/**/*"],
  },
};

export default nextConfig;
