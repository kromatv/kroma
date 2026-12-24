import { site } from '@kromatv/site-meta';
import { IconBrandGithub, IconMenu2 } from '@tabler/icons-react';
import { Button } from '#site/components/button.component';
import { LangSwitcher } from '#site/components/lang-switcher.component';
import { L } from '#site/components/localized-link';
import { Logo } from '#site/components/logo.component';
import { m } from '#site/paraglide/messages';

const NAV = [
  { to: '/modules', label: m.nav_modules },
  { to: '/plus', label: m.nav_plus },
  { to: '/download', label: m.nav_install },
  { to: '/docs', label: m.nav_docs },
  { to: '/developers', label: m.nav_developers },
  { to: '/blog', label: m.nav_blog },
] as const;

const menuRow =
  'flex items-center gap-2 rounded-lg px-3 py-2.5 text-[0.95rem] font-medium hover:bg-wash';

function Menu() {
  return (
    <details className="relative lg:hidden">
      <summary
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg transition-colors hover:bg-wash [&::-webkit-details-marker]:hidden"
        aria-label={m.header_menu()}
      >
        <IconMenu2 size={22} stroke={1.75} aria-hidden />
      </summary>
      <nav className="absolute end-0 top-12 max-h-[calc(100dvh-4rem)] w-64 overflow-y-auto overscroll-contain rounded-2xl border border-border-strong bg-surface-1 p-2 shadow-pop">
        {NAV.map(({ to, label }) => (
          <L key={to} to={to} className={menuRow}>
            {label()}
          </L>
        ))}
        <a href={site.repo} target="_blank" rel="noreferrer noopener" className={menuRow}>
          GitHub
        </a>
        <LangSwitcher placement="inline" className="mt-2 border-t border-border px-1 pt-3" />
      </nav>
    </details>
  );
}

function Actions() {
  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <LangSwitcher className="max-lg:hidden" />
      <a
        href={site.repo}
        target="_blank"
        rel="noreferrer noopener"
        aria-label={m.header_github()}
        className="flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:text-text max-lg:hidden"
      >
        <IconBrandGithub size={20} stroke={1.75} aria-hidden />
      </a>
      <Button to="/download" size="sm" className="ms-1 max-sm:hidden md:max-lg:hidden">
        {m.header_install()}
      </Button>
      <Menu />
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header sticky top-0 z-50">
      <div
        className="mx-auto flex h-(--site-header) max-w-[75rem] items-center gap-10"
        style={{ paddingInline: 'var(--gutter-web)' }}
      >
        <Logo />
        <nav aria-label={m.header_menu()} className="hidden flex-1 items-center gap-7 lg:flex">
          {NAV.map(({ to, label }) => (
            <L
              key={to}
              to={to}
              className="text-[0.95rem] text-muted transition-colors hover:text-text"
              activeClassName="text-text"
            >
              {label()}
            </L>
          ))}
        </nav>
        <div className="ms-auto">
          <Actions />
        </div>
      </div>
    </header>
  );
}
