import { describe, expect, it } from 'vitest';
import cors from 'cors';
import express from 'express';
import { createCorsOptions } from './corsConfig.js';

describe('backend CORS', () => {
  it('handles recovery preflight and requests consistently for allowed origins', async () => {
    const app = express();
    app.use(cors(createCorsOptions('https://configured.example')));
    app.post('/auth/forgot-password', (_req, res) => res.json({ success: true }));
    app.use((_error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(403).end());
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Test server did not start');
      const url = `http://127.0.0.1:${address.port}/auth/forgot-password`;
      for (const origin of ['http://127.0.0.1:5173', 'http://localhost:5173', 'https://nsrimpulse.com', 'https://www.nsrimpulse.com', 'https://configured.example']) {
        const preflight = await fetch(url, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
        expect(preflight.status).toBe(204);
        expect(preflight.headers.get('access-control-allow-origin')).toBe(origin);
        expect(preflight.headers.get('access-control-allow-credentials')).toBe('true');
        const response = await fetch(url, { method: 'POST', headers: { Origin: origin } });
        expect(response.status).toBe(200);
        expect(response.headers.get('access-control-allow-origin')).toBe(origin);
      }
      const denied = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'https://untrusted.example', 'Access-Control-Request-Method': 'POST' } });
      expect(denied.status).toBe(403);
      expect(denied.headers.get('access-control-allow-origin')).toBeNull();
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });
});
