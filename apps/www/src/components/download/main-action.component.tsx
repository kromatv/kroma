import { IconArrowUpRight, IconDownload } from '@tabler/icons-react';

const KINDS = {
  file: { Icon: IconDownload, link: {} },
  page: { Icon: IconArrowUpRight, link: { target: '_blank', rel: 'noreferrer noopener' } },
} as const;

export interface MainActionProps {
  href: string;
  /** Whether it hands over a file or opens the page of a store. */
  kind: keyof typeof KINDS;
  label: string;
  /** What it gives, under its label: the version and the size of a file, the name of a store. */
  note: string;
}

/** The one thing to press for a device. */
export function MainAction({ href, kind, label, note }: Readonly<MainActionProps>) {
  const { Icon, link } = KINDS[kind];
  return (
    <a
      href={href}
      {...link}
      className="flex items-center gap-4 rounded-2xl bg-accent px-5 py-4 text-accent-ink transition-colors duration-200 hover:bg-accent-hover sm:px-6 sm:py-5"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold leading-snug tracking-[-0.01em]">{label}</span>
        <span className="mt-0.5 block text-sm tabular-nums text-accent-ink/80">{note}</span>
      </span>
      <Icon size={24} stroke={2} aria-hidden className="shrink-0" />
    </a>
  );
}
