import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';

interface FaqEntry {
  question: string;
  answer: ReactNode;
}

export function Faq({ items }: Readonly<{ items: readonly FaqEntry[] }>) {
  return (
    <div className="border-t border-border">
      {items.map((item) => (
        <details key={item.question} className="group border-b border-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-6 [&::-webkit-details-marker]:hidden">
            <span className="font-display text-xl font-bold tracking-[-0.02em] sm:text-2xl">
              {item.question}
            </span>
            <IconChevronRight
              size={20}
              stroke={2}
              className="shrink-0 text-dim transition-transform duration-200 ease-out group-open:rotate-90 rtl:rotate-180"
            />
          </summary>
          <div className="max-w-2xl pb-7 pe-8 text-lg leading-relaxed text-muted">
            {item.answer}
          </div>
        </details>
      ))}
    </div>
  );
}
