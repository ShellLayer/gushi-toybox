import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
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
