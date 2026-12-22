import { IconCheck, IconLock, IconX, type TablerIcon } from '@tabler/icons-react';
import spring from '#site/assets/plus/spring.webp?url';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { Band } from '#site/components/plus/spectrum-heading.component';
import { sealedText } from '#site/lib/sealed-text';
import { m } from '#site/paraglide/messages';

const SEALED = sealedText(1_977, 3_000);

const SIDES: readonly {
  id: string;
  Icon: TablerIcon;
  title: () => string;
  items: readonly (() => string)[];
}[] = [
  {
    id: 'never',
    Icon: IconX,
    title: m.plus_know_never_title,
    items: [m.plus_know_never_watched, m.plus_know_never_names, m.plus_know_never_library],
  },
  {
    id: 'seen',
    Icon: IconCheck,
    title: m.plus_know_seen_title,
    items: [m.plus_know_seen_volume, m.plus_know_seen_accounts, m.plus_know_seen_address],
  },
];

const CAPTION =
  'absolute bottom-4 rounded-full bg-black/70 px-3.5 py-1.5 text-xs font-semibold text-text backdrop-blur-md sm:bottom-6 sm:text-sm';

function Sealed() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#09090c] [clip-path:inset(50%_0_0_0)] sm:[clip-path:inset(0_0_0_50%)]">
      <p
        aria-hidden
        className="break-all p-2 font-mono text-[13px] leading-[1.55] text-[#5b5b6b] sm:text-sm"
      >
        {SEALED}
      </p>
    </div>
  );
}

function Seam() {
  return (
    <div aria-hidden>
      <span className="bg-spectrum absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 shadow-[0_0_30px_rgb(168_85_247/0.8)] sm:inset-x-auto sm:inset-y-0 sm:left-1/2 sm:top-0 sm:h-full sm:w-[3px] sm:-translate-x-1/2 sm:translate-y-0" />
      <span className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black text-accent-text shadow-pop">
        <IconLock size={24} stroke={2} />
      </span>
    </div>
  );
}

function TwoViews() {
  return (
    <div
      dir="ltr"
      className="plus-tile plus-reveal relative mt-14 aspect-[4/5] sm:aspect-[21/10] lg:aspect-[21/9]"
    >
      <img
        src={spring}
        alt=""
        loading="lazy"
        className="absolute inset-x-0 top-0 h-1/2 w-full object-cover object-[50%_20%] sm:h-full sm:w-1/2"
      />
      <Sealed />
      <Seam />
      <p className={`${CAPTION} left-4 max-sm:bottom-auto max-sm:top-4 sm:left-6`}>
        {m.plus_know_yours()}
      </p>
      <p className={`${CAPTION} right-4 sm:right-6`}>{m.plus_know_ours()}</p>
    </div>
  );
}

function Sides() {
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      {SIDES.map(({ id, Icon, title, items }) => (
        <div key={id} className="plus-tile plus-reveal p-7 sm:p-8">
          <h3 className="font-display text-xl font-bold text-text">{title()}</h3>
          <ul className="mt-5 flex flex-col gap-3.5 leading-relaxed text-muted">
            {items.map((item) => (
              <li key={item()} className="flex items-start gap-3">
                <Icon
                  size={19}
                  stroke={2.4}
                  aria-hidden
                  className="mt-1 shrink-0 text-accent-text"
                />
                {item()}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** What the relay can and cannot see of what it carries. */
export function PlusKnowledge() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Band
          eyebrow={m.plus_know_eyebrow()}
          heading={m.plus_know_heading()}
          lead={m.plus_road_sealed_body()}
        />
        <TwoViews />
        <Sides />
        <p className="mt-8 text-center">
          <L to="/privacy" className="font-semibold text-accent-text hover:underline">
            {m.privacy_title()}
          </L>
        </p>
      </Container>
    </section>
  );
}
