export const SOURCES = [
  {
    title: 'Install Astro | docs.astro.build',
    href: 'https://docs.astro.build/en/install-and-setup/',
  },
  { title: 'create-astro | npmjs.com', href: 'https://www.npmjs.com/package/create-astro' },
  {
    title: 'Settings: minimumReleaseAge | pnpm.io',
    href: 'https://pnpm.io/settings#minimumreleaseage',
  },
] as const;

export const RESULTS = [
  { title: 'Caching build outputs', href: 'https://nextjs.org/docs/app/guides/caching' },
  {
    title: 'Image optimization reference',
    href: 'https://nextjs.org/docs/app/api-reference/components/image',
  },
  { title: 'Deploy hooks and cache keys', href: 'https://vercel.com/docs/deploy-hooks' },
] as const;

export const CI_SOURCES = [
  { title: 'pnpm install | pnpm.io', href: 'https://pnpm.io/cli/install#--frozen-lockfile' },
  { title: 'Continuous Integration | pnpm.io', href: 'https://pnpm.io/continuous-integration' },
] as const;

export const EXPLORED = [
  'apps/v4/lib/docs.ts',
  'apps/v4/lib/components.ts',
  'apps/v4/next.config.mjs',
  'apps/v4/package.json',
] as const;

export const COMMIT_FILES = [
  {
    path: 'app/login/page.tsx',
    added: false,
    additions: 2,
    deletions: 2,
    diff: [
      '@@ -14,7 +14,7 @@ export async function LoginPage({',
      '   searchParams,',
      ' }) {',
      '   const { next } = await searchParams',
      '-  const redirectTo =',
      '-    next && next.startsWith("/") ? next : "/"',
      '+  const redirectTo = safeRedirect(next)',
      '+',
      '   return <LoginForm redirectTo={redirectTo} />',
      ' }',
    ],
  },
  {
    path: 'lib/auth/redirect.ts',
    added: true,
    additions: 7,
    deletions: 0,
    diff: [
      '@@ -0,0 +1,7 @@',
      '+export function safeRedirect(next: string | undefined) {',
      '+  if (!next || !next.startsWith("/") || next.startsWith("//")) {',
      '+    return "/"',
      '+  }',
      '+',
      '+  return next',
      '+}',
    ],
  },
] as const;

export const CI_REASONING =
  'CI installs with a frozen lockfile, so the install stops when package.json and pnpm-lock.yaml disagree. I should check what the last commit changed, then reproduce the install.';

export const CI_ERROR =
  'ERR_PNPM_OUTDATED_LOCKFILE  Cannot install with "frozen-lockfile" because pnpm-lock.yaml is not up to date with package.json';

export const DEPLOY_REASONING =
  'The build log shows install and compile finish in under a minute. Image optimization takes almost four, and it reruns on every deploy because the cache key includes the commit hash.';
