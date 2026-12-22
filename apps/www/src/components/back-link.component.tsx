import { IconArrowLeft } from '@tabler/icons-react';
import { L } from '#site/components/localized-link';

export interface BackLinkProps {
  to: string;
  children: string;
}

export function BackLink({ to, children }: Readonly<BackLinkProps>) {
  return (
    <L
      to={to}
      className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-text"
    >
      <IconArrowLeft size={17} stroke={2} aria-hidden />
      {children}
    </L>
  );
}
