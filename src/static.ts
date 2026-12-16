// The files in /public, bundled into the Worker and served from memory.
import type { Hono } from 'hono';
import styles from '../public/styles.css';
import appJs from '../public/app.js';
import swJs from '../public/sw.js';
import seal from '../public/seal.svg';
import manifest from '../public/manifest.webmanifest';
import icon192 from '../public/icon-192.png';
import icon512 from '../public/icon-512.png';

const files: Record<string, { body: string | ArrayBuffer; type: string; cache: string }> = {
  '/styles.css': { body: styles, type: 'text/css; charset=utf-8', cache: 'public, max-age=3600' },
  '/app.js': { body: appJs, type: 'text/javascript; charset=utf-8', cache: 'public, max-age=3600' },
  '/sw.js': { body: swJs, type: 'text/javascript; charset=utf-8', cache: 'no-cache' },
  '/seal.svg': { body: seal, type: 'image/svg+xml', cache: 'public, max-age=86400' },
  '/manifest.webmanifest': { body: manifest, type: 'application/manifest+json', cache: 'public, max-age=3600' },
  '/icon-192.png': { body: icon192, type: 'image/png', cache: 'public, max-age=86400' },
  '/icon-512.png': { body: icon512, type: 'image/png', cache: 'public, max-age=86400' },
};

export function mountStatic(app: Hono<any>) {
  for (const [path, f] of Object.entries(files)) {
    app.get(path, (c) => new Response(f.body, { headers: { 'Content-Type': f.type, 'Cache-Control': f.cache } }));
  }
}
