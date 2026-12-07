import { defineConfig } from 'vite';

export default defineConfig({
  // relative base: aman untuk custom domain root maupun sub-path
  base: './',
  define: {
    __BUILD_STAMP__: JSON.stringify(
      new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z'
    ),
  },
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
});
