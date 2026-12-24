// Resolve extensionless relative imports to .ts so plain node (type stripping) can load pure-number modules.
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL && !path.extname(specifier)) {
    const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    if (existsSync(base + '.ts')) return { url: pathToFileURL(base + '.ts').href, shortCircuit: true };
    if (existsSync(base + '/index.ts')) return { url: pathToFileURL(base + '/index.ts').href, shortCircuit: true };
  }
  return next(specifier, context);
}
