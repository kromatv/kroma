import type { ReactNode } from 'react';
import { L } from '#site/components/localized-link';
import { m } from '#site/paraglide/messages';

function Note({
  title,
  body,
  children,
}: Readonly<{ title: string; body: string; children?: ReactNode }>) {
  return (
    <section>
      <h2 className="font-display text-xl font-bold tracking-[-0.02em]">{title}</h2>
      <p className="mt-2 text-pretty leading-relaxed text-muted">{body}</p>
      {children}
    </section>
  );
}

/** How the numbers are made, and how to stay out of them. */
export function Notes() {
  return (
    <div className="grid gap-8 border-t border-border pt-12 md:grid-cols-2 md:gap-20">
      <Note title={m.stats_method_title()} body={m.stats_method_body()} />
      <Note title={m.stats_switch_title()} body={m.stats_switch_body()}>
        <L
          to="/privacy"
          className="mt-4 inline-block font-semibold underline-offset-4 hover:underline"
        >
          {m.stats_privacy_link()}
        </L>
      </Note>
    </div>
  );
}
