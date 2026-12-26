import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // Relative paths work at any address, including the /chronoglade/ folder on GitHub Pages.
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: { input: { main: page('index.html'), plain: page('plain/index.html') } },
  },
});
