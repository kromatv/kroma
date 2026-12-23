import { fileURLToPath } from 'node:url';
import { kromaUI } from '@kromatv/ui/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [kromaUI(), tailwindcss(), react()],
  resolve: { alias: { '#status': fileURLToPath(new URL('./src', import.meta.url)) } },
});
