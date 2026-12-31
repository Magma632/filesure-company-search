import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative base ensures the built site works cleanly on GitHub Pages
// project subpaths, Vercel, and Netlify without changing configuration.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
