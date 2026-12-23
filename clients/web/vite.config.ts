import { kroma } from '@kromatv/bundler';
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
      start: { spa: { enabled: true } },
      precompress: true,
      bootMessages: 500,
    }),
    kromaModule(),
    standaloneScript(swScript),
    thirdPartyNotices({ title: 'KROMA web: third-party notices' }),
  ],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                {
                  name: 'vendor',
                  test: (id: string) =>
                    id.includes('/node_modules/') &&
                    !/hls\.js|shaka-player|table-core|react-table|@lezer|@noble|@tabler/.test(id),
                  priority: 10,
                },
              ],
            },
          },
        },
      },
    },
  },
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
