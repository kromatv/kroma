import { kroma } from '@kromatv/bundler';
import { animatedLists } from '@kromatv/bundler/animated-lists';
import { revealAtOnce } from '@kromatv/bundler/reveal-at-once';
import { standaloneScript } from '@kromatv/bundler/standalone-script';
import { thirdPartyNotices } from '@kromatv/bundler/third-party-notices';
import { kromaModule } from '@kromatv/module-sdk/vite';
import { defineConfig } from 'vite';
import { swScript } from './sw.build.ts';

export default defineConfig({
  plugins: [
    kroma({
      alias: { '#web': './src' },
      dedupe: ['react-call'],
      start: { spa: { enabled: true }, importProtection: { enabled: false } },
      ahead: {
        pages: {
          signIn: ['src/routes/login.tsx'],
          home: ['src/routes/_app.tsx', 'src/routes/_app.index.tsx'],
        },
        script: 'src/open-ahead.ts',
      },
      precompress: true,
      bootMessages: 500,
      bootScript: 1600,
    }),
    kromaModule(),
    revealAtOnce(),
    animatedLists(),
    standaloneScript(swScript),
    thirdPartyNotices({ title: 'KROMA web: third-party notices' }),
  ],
  server: {
    proxy: {
      '/api': {
        target: process.env.KROMA_SERVER_URL ?? 'http://localhost:4040',
        changeOrigin: true,
        ws: true,
      },
      '/modules': {
        target: process.env.KROMA_SERVER_URL ?? 'http://localhost:4040',
        changeOrigin: true,
      },
    },
  },
});
