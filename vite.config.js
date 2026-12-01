import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  assetsInclude: ['**/*.mind'],
  resolve: {
    alias: [
      {
        find: 'three-upstream',
        replacement: resolve(__dirname, 'node_modules/three/build/three.module.js'),
      },
      {
        find: /^three$/,
        replacement: resolve(__dirname, 'src/three-compat.js'),
      },
    ],
  },
  server: {
    host: true,
  },
});
