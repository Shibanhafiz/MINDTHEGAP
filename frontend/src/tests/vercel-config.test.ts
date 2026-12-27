import { describe, expect, it } from 'vitest';
import vercelConfig from '../../vercel.json';

describe('vercel.json rewrites', () => {
  it('proxies /api paths (including trailing slashes) to Railway before SPA fallback', () => {
    expect(Array.isArray(vercelConfig.rewrites)).toBe(true);
    expect(vercelConfig.rewrites[0]).toEqual({
      source: '/api/(.*)',
      destination: 'https://mindthegap-production.up.railway.app/api/$1',
    });
    expect(vercelConfig.rewrites[1]).toEqual({
      source: '/(.*)',
      destination: '/index.html',
    });
  });
});
