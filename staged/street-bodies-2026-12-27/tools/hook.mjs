import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
registerHooks({ resolve(s, c, n) {
  if (s.startsWith('.') && !/\.(ts|mjs|js|json)$/.test(s)) for (const e of ['.ts','/index.ts']) { const u = new URL(s + e, c.parentURL); if (existsSync(fileURLToPath(u))) return n(u.href, c); }
  return n(s, c); } });
