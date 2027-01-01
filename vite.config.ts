import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Only ship resources the application already publishes. No remote recordings,
// project documents, development captures or user files enter the offline list.
function offlinePack(): Plugin {
  return {
    name: 'poetry-offline-pack',
    apply: 'build',
    enforce: 'post',
    async writeBundle(options, bundle) {
      const out = resolve(options.dir!);
      const files = Object.keys(bundle).filter(name => /^(?:assets\/.+\.(?:js|css)|index\.html)$/.test(name));
      files.push('icon.svg', 'manifest.webmanifest');
      for (const folder of ['art', 'art/motifs', 'audio', 'reading-practice']) {
        const extension = folder.startsWith('art') ? '.webp' : '.mp3';
        for (const filename of readdirSync(join(out, folder))) {
          if (filename.endsWith(extension)) files.push(folder + '/' + filename);
        }
      }
      const hash = createHash('sha256');
      const resources = files.sort().map(file => {
        const bytes = readFileSync(join(out, file));
        hash.update(file).update(bytes);
        return { file, bytes: bytes.length };
      });
      const version = hash.digest('hex').slice(0, 16);
      const worker = await transformWithEsbuild(readFileSync('src/offlineWorker.ts', 'utf8'), 'offlineWorker.ts', {
        format: 'iife', target: 'es2022', minify: true, define: { PACK_VERSION: JSON.stringify(version) },
      });
      writeFileSync(join(out, 'poetry-sw.js'), worker.code);
      writeFileSync(join(out, 'poetry-pack.json'), JSON.stringify({ version, resources }));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), offlinePack()],
  // Keep every activity available after the first load. Cache the framework separately
  // so updating a poem need not invalidate React on a slow mobile connection.
  build: {
    rollupOptions: {
      output: { manualChunks: { react: ['react', 'react-dom/client', 'react/jsx-runtime'] } },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
