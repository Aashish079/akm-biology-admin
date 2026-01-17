import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8000',
        pathname: '/api/v1/static/**',
      },
      {
        protocol: 'https',
        hostname: 'api.akmbiology.com',
        pathname: '/api/v1/static/**',
      },
    ],
  },
};

export default nextConfig;
