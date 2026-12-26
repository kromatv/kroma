import { tvShellConfig } from '@kromatv/bundler/shell';

export default tvShellConfig(import.meta.url, { platform: 'bench', port: 5199 });
