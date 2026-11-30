import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Include every built chunk/font/image so optional tools also launch offline. */
export function offlineBuild(): Plugin {
  let out = '';
  return { name: 'stranded-offline-shell', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    async closeBundle() {
      const files: string[] = [];
      async function walk(dir = '') {
        for (const e of await readdir(join(out, dir), { withFileTypes: true })) {
          const path = [dir, e.name].filter(Boolean).join('/');
          if (e.isDirectory()) await walk(path); else if (path !== 'sw.js' && !path.endsWith('.map')) files.push(path);
        }
      }
      await walk(); files.sort();
      const hash = createHash('sha256');
      for (const f of files) { hash.update(f); hash.update(await readFile(join(out, f))); }
      const version = hash.digest('hex').slice(0, 16);
      await writeFile(join(out, 'sw.js'), `/* Stranded offline shell ${version}. No save storage is modified. */
const PREFIX = 'stranded-shell-' + new URL(self.registration.scope).pathname + ':';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(files)}.map(f => new URL(f, self.registration.scope).href);
self.addEventListener('install', event => event.waitUntil((async () => {
  try { const c = await caches.open(CACHE); await c.addAll(FILES); }
  catch (e) { await caches.delete(CACHE); throw e; }
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = (await caches.keys()).filter(k => k.startsWith(PREFIX));
  // Retain the previous build for another open tab's lazy chunks.
  for (const k of keys.slice(0, -2)) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', event => { if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const u = new URL(event.request.url);
  if (event.request.method !== 'GET' || u.origin !== self.location.origin || !u.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (event.request.mode === 'navigate') return (await c.match(new URL('index.html', self.registration.scope).href)) || fetch(event.request);
    return (await c.match(event.request)) || (await caches.match(event.request)) || fetch(event.request);
  })());
});`);
    },
  };
}
