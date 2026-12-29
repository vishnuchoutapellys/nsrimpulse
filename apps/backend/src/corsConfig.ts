import type { CorsOptions } from 'cors';

export function createCorsOptions(configuredWebOrigin: string): CorsOptions {
  const allowedOrigins = new Set([
    'https://www.nsrimpulse.com',
    'https://nsrimpulse.com',
    configuredWebOrigin
  ]);
  return {
    origin: (origin, callback) => {
      const isLocalDevelopmentOrigin = /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):\d+$/.test(origin ?? '');
      if (!origin || allowedOrigins.has(origin) || isLocalDevelopmentOrigin) return callback(null, true);
      return callback(new Error('Origin is not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  };
}
