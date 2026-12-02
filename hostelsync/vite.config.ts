import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const vendorChunk = (id: string) => {
  if (!id.includes('node_modules')) return undefined;
  if (id.includes('@supabase')) return 'supabase';
  if (id.includes('@tanstack')) return 'query';
  if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
  return undefined;
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: { manualChunks: vendorChunk },
    },
  },
});
