import { defineConfig, mergeConfig } from 'vite';
import kit from './vite.config.ts';

export default defineConfig(
  mergeConfig(kit, {
    base: './',
    build: { outDir: 'dist/bench', rolldownOptions: { input: 'bench.html' } },
  }),
);
