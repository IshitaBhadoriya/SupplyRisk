import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { writeIcons } from './generate-icons.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await writeIcons(path.join(root, 'public', 'icons'));

const entries = [
  ['background', 'src/background.ts', 'OpenLensBackground'],
  ['content', 'src/content.ts', 'OpenLensContent'],
  ['popup', 'src/popup.ts', 'OpenLensPopup'],
];

for (const [name, relativeEntry, globalName] of entries) {
  await build({
    configFile: false,
    root,
    publicDir: false,
    logLevel: 'info',
    build: {
      target: 'es2022',
      emptyOutDir: false,
      outDir: dist,
      sourcemap: false,
      minify: true,
      cssCodeSplit: false,
      modulePreload: false,
      rollupOptions: {
        input: path.join(root, relativeEntry),
        output: {
          format: 'iife',
          inlineDynamicImports: true,
          name: globalName,
          entryFileNames: `${name}.js`,
          chunkFileNames: `${name}.js`,
          assetFileNames: `${name}.[ext]`,
        },
      },
    },
  });
}

await cp(path.join(root, 'public', 'manifest.json'), path.join(dist, 'manifest.json'));
await cp(path.join(root, 'public', 'popup.html'), path.join(dist, 'popup.html'));
await cp(path.join(root, 'public', 'icons'), path.join(dist, 'icons'), { recursive: true });

const required = [
  'manifest.json',
  'background.js',
  'content.js',
  'popup.js',
  'popup.html',
  'icons/icon16.png',
  'icons/icon48.png',
  'icons/icon128.png',
];

for (const relative of required) {
  const info = await stat(path.join(dist, relative));
  if (!info.isFile() || info.size === 0) {
    throw new Error(`Missing or empty build output: ${relative}`);
  }
}

const produced = await readdir(dist, { recursive: true });
const chunks = produced.filter((entry) => String(entry).includes('chunk-'));
if (chunks.length > 0) {
  throw new Error(`Unexpected shared chunks: ${chunks.join(', ')}`);
}

console.log('OpenLens extension build OK');
for (const relative of required) {
  const info = await stat(path.join(dist, relative));
  console.log(`  ${relative} (${info.size} bytes)`);
}
