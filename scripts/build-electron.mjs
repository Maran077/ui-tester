import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWatch = process.argv.includes('--watch');

const outMain = path.resolve(rootDir, 'dist-electron/electron/main/index.js');
const outPreload = path.resolve(rootDir, 'dist-electron/electron/preload/studioPreload.js');
const outInspector = path.resolve(rootDir, 'dist-electron/injected/inspector.js');

fs.mkdirSync(path.dirname(outMain), { recursive: true });
fs.mkdirSync(path.dirname(outPreload), { recursive: true });
fs.mkdirSync(path.dirname(outInspector), { recursive: true });

const configs = [
  // Single-file bundle for Electron Main process (avoids multiple startup require() calls)
  {
    entryPoints: [path.resolve(rootDir, 'electron/main/index.ts')],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    external: ['electron'],
    minify: !isWatch,
    sourcemap: isWatch,
    outfile: outMain,
  },
  // Single-file bundle for Preload script
  {
    entryPoints: [path.resolve(rootDir, 'electron/preload/studioPreload.ts')],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    external: ['electron'],
    minify: !isWatch,
    sourcemap: isWatch,
    outfile: outPreload,
  },
  // Self-contained IIFE bundle injected into target pages via CDP
  {
    entryPoints: [path.resolve(rootDir, 'electron/injected/inspector.ts')],
    bundle: true,
    platform: 'browser',
    target: 'chrome130',
    format: 'iife',
    minify: !isWatch,
    sourcemap: false,
    outfile: outInspector,
  },
];

if (isWatch) {
  const contexts = await Promise.all(configs.map((cfg) => esbuild.context(cfg)));
  await Promise.all(contexts.map((ctx) => ctx.watch()));
  console.log('Watching Electron main, preload, and inspector bundles...');
} else {
  await Promise.all(configs.map((cfg) => esbuild.build(cfg)));
  console.log('Bundled Electron main, preload, and inspector.');
}
