import { site } from '@kromatv/site-meta';
import { Container } from '#site/components/container.component';
import { LangSwitcher } from '#site/components/lang-switcher.component';
import { L } from '#site/components/localized-link';
import { Lockup } from '#site/components/lockup.component';
import { ThemeSwitcher } from '#site/components/theme-switcher.component';
import { m } from '#site/paraglide/messages';

interface FooterLinkProps {
  label: string;
  to?: string;
  href?: string;
}

interface Column {
  title: string;
  links: FooterLinkProps[];
}

const row = 'inline-block py-1.5 text-[0.95rem] text-muted transition-colors hover:text-text';

const abroad = { target: '_blank', rel: 'noreferrer noopener' } as const;

function FooterLink({ label, to, href }: Readonly<FooterLinkProps>) {
  if (to) {
    return (
      <L to={to} className={row}>
        {label}
      </L>
    );
  }
  return (
    <a href={href} className={row} {...(href?.startsWith('http') ? abroad : {})}>
      {label}
    </a>
  );
}

const columns = (): Column[] => [
  {
    title: m.footer_col_product(),
    links: [
      { label: m.footer_link_install(), to: '/download' },
      { label: m.footer_link_modules(), to: '/modules' },
      { label: m.nav_plus(), to: '/plus' },
      { label: m.footer_link_tv_demo(), href: site.demoUrl },
      { label: m.footer_link_packages(), href: site.packagesUrl },
    ],
  },
  {
    title: m.footer_col_resources(),
    links: [
      { label: m.footer_link_install_guide(), to: '/docs' },
      { label: m.footer_link_blog(), to: '/blog' },
      { label: m.footer_link_stats(), to: '/stats' },
      { label: m.footer_link_support(), to: '/support' },
      { label: m.footer_link_status(), href: site.statusUrl },
    ],
  },
  {
    title: m.footer_col_project(),
    links: [
      { label: m.footer_link_source(), href: site.repo },
      { label: m.nav_developers(), to: '/developers' },
      { label: m.footer_link_contribute(), href: site.links.contributing },
      { label: m.footer_link_ui_kit(), href: site.uiUrl },
      { label: m.footer_link_sponsor(), to: '/sponsor' },
    ],
  },
  {
    title: m.footer_col_legal(),
    links: [
      { label: m.footer_link_privacy(), to: '/privacy' },
      { label: m.footer_link_license(), href: site.links.license },
      { label: site.email.support, href: `mailto:${site.email.support}` },
    ],
  },
];

function Columns() {
  return (
    <nav className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
      {columns().map(({ title, links }) => (
        <div key={title}>
          <h2 className="font-sans text-[0.95rem] font-semibold tracking-normal">{title}</h2>
          <ul className="mt-2">
            {links.map((link) => (
              <li key={link.label}>
                <FooterLink {...link} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <Container className="py-14 sm:py-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:gap-20">
          <div>
            <Lockup className="h-6" />
            <p className="mt-5 max-w-xs text-[0.95rem] leading-relaxed text-muted">
              {m.footer_blurb()}
            </p>
          </div>
          <Columns />
        </div>
        <div className="mt-16 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <p className="text-sm text-muted">{m.footer_rights()}</p>
          <div className="flex items-center gap-3">
            <ThemeSwitcher className="ground-switch" />
            <LangSwitcher placement="above" />
          </div>
        </div>
      </Container>
    </footer>
  );
}
