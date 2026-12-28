import { resolve } from 'node:path';
import type { NextConfig } from 'next';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4210';

const config: NextConfig = {
  transpilePackages: ['@zuesly/contracts'],
  output: 'standalone',
  // The standalone trace must start at the workspace root, or the linked contracts package is left out.
  outputFileTracingRoot: resolve(import.meta.dirname, '../..'),
  // The api's SSE responses pass through this server; gzip would hold chunks back until a buffer fills.
  compress: false,
  experimental: {
    // Keep visited pages in the client router cache so moving between editor sections is instant.
    staleTimes: { dynamic: 30, static: 180 },
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_INTERNAL_URL}/api/:path*` }];
  },
};

export default config;
