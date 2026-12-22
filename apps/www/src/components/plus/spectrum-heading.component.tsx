import { parseRich } from '#site/lib/rich';

/** A heading whose marked words take the colours of the KROMA wheel. */
export function SpectrumHeading({ text }: Readonly<{ text: string }>) {
  return (
    <>
      {parseRich(text).map(({ kind, value }) => (
        <span
          key={value}
          className={kind === 'accent' ? 'text-spectrum sm:inline-block' : undefined}
        >
          {value}
        </span>
      ))}
    </>
  );
}

export interface BandProps {
  eyebrow: string;
  heading: string;
  lead?: string;
}

/** The opening of a band of the KROMA+ page. */
export function Band({ eyebrow, heading, lead }: Readonly<BandProps>) {
  return (
    <div className="plus-reveal mx-auto max-w-3xl text-center">
      <p className="text-sm font-semibold text-accent-text">{eyebrow}</p>
      <h2 className="mt-3 text-balance font-display text-4xl font-extrabold leading-[1.03] text-text sm:text-[3.4rem]">
        <SpectrumHeading text={heading} />
      </h2>
      {lead ? (
        <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted">
          {lead}
        </p>
      ) : null}
    </div>
  );
}
