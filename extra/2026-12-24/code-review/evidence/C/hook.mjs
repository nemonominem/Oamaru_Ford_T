import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL && !/\.(ts|mjs|js|json)$/.test(specifier)) {
    const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    if (existsSync(base + '.ts')) return { url: pathToFileURL(base + '.ts').href, shortCircuit: true };
    if (existsSync(base + '/index.ts')) return { url: pathToFileURL(base + '/index.ts').href, shortCircuit: true };
  }
  return next(specifier, context);
}
// Scratch only: imports from the type-only module ./types become type imports, so plain node can strip them.
export async function load(url, context, next) {
  if (url.endsWith('.ts') && url.includes('/review-main/src/')) {
    const { stripTypeScriptTypes } = await import('node:module');
    let src = readFileSync(fileURLToPath(url), 'utf8');
    src = src.replace(/import\s*\{([^}]*)\}\s*from\s*'(\.\.?\/(?:sim\/)?types)';/g, "import type {$1} from '$2';");
    return { format: 'module', source: stripTypeScriptTypes(src), shortCircuit: true };
  }
  return next(url, context);
}
