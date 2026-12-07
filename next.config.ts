import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export for GitHub Pages. trailingSlash emits /dashboard/index.html so
  // Pages resolves /dashboard even though a /dashboard/ directory also exists.
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true,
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
      {
        protocol: 'https',
        hostname: 'd1vy5p33sxtzk2.cloudfront.net',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.cloudfront.net',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
