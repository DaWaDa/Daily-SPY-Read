import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const pages = process.env.GITHUB_PAGES === 'true' || process.env.NODE_ENV === 'production';

export default defineConfig({
  plugins: [react()],
  base: pages ? '/Daily-SPY-Read/' : '/',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
