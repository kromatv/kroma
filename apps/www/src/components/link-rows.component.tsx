import { IconArrowRight, IconArrowUpRight } from '@tabler/icons-react';
import { localizePath, useLang } from '#site/lib/i18n';

export interface LinkRow {
  href: string;
  title: string;
  description: string;
}

function Row({ href, title, description }: Readonly<LinkRow>) {
  const lang = useLang();
  const isOutside = href.startsWith('http');
  const Arrow = isOutside ? IconArrowUpRight : IconArrowRight;
  return (
    <a
      href={href.startsWith('/') ? localizePath(href, lang) : href}
      className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-6 lg:grid-cols-[1fr_1fr_auto] lg:gap-x-20"
      {...(isOutside ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
    >
      <span className="font-display text-2xl font-bold tracking-[-0.025em]">{title}</span>
      <span className="text-pretty text-lg leading-relaxed text-muted max-lg:order-last max-lg:col-span-2">
        {description}
      </span>
      <Arrow
        size={24}
        stroke={1.75}
        aria-hidden
        className="text-muted transition-[translate,color] duration-200 ease-out group-hover:translate-x-1 group-hover:text-text rtl:group-hover:-translate-x-1"
      />
    </a>
  );
}

/** Places to go next, one a line, each saying what is there. */
export function LinkRows({ rows }: Readonly<{ rows: readonly LinkRow[] }>) {
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.href} className="border-t border-border last:border-b">
          <Row {...row} />
        </li>
      ))}
    </ul>
  );
}
