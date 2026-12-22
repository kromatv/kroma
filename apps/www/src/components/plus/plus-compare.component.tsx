import { IconCheck, IconMinus } from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { Lockup } from '#site/components/lockup.component';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { Band } from '#site/components/plus/spectrum-heading.component';
import { m } from '#site/paraglide/messages';

const ROWS = [
  { id: 'everything', text: m.plus_compare_everything, isFree: true },
  { id: 'home', text: m.plus_compare_home, isFree: true },
  { id: 'open', text: m.plus_compare_open, isFree: true },
  { id: 'closed', text: m.plus_compare_closed, isFree: false },
];

const CELL = 'w-24 py-5 text-center align-middle sm:w-40';

function Yes() {
  return (
    <>
      <IconCheck size={22} stroke={2.6} aria-hidden className="mx-auto text-accent-text" />
      <span className="sr-only">{m.plus_compare_yes()}</span>
    </>
  );
}

function No() {
  return (
    <>
      <IconMinus size={22} stroke={2} aria-hidden className="mx-auto text-dim" />
      <span className="sr-only">{m.plus_compare_no()}</span>
    </>
  );
}

function Offers() {
  return (
    <thead>
      <tr>
        <th scope="col">
          <span className="sr-only">{m.plus_moments_eyebrow()}</span>
        </th>
        <th scope="col" className={CELL}>
          <Lockup className="h-3.5 sm:h-4" />
        </th>
        <th scope="col" className={CELL}>
          <PlusLockup className="h-3.5 sm:h-4" />
        </th>
      </tr>
    </thead>
  );
}

function Price() {
  return (
    <tr className="border-t border-white/10 text-sm font-semibold text-muted">
      <th scope="row" className="py-5 text-start">
        {m.plus_compare_price()}
      </th>
      <td className={CELL}>{m.plus_compare_free()}</td>
      <td className={CELL}>{m.plus_compare_yearly()}</td>
    </tr>
  );
}

function Table() {
  return (
    <table className="w-full border-collapse text-start">
      <Offers />
      <tbody>
        {ROWS.map(({ id, text, isFree }) => (
          <tr key={id} className="border-t border-white/10">
            <th scope="row" className="py-5 pe-4 text-start font-medium leading-snug text-text">
              {text()}
            </th>
            <td className={CELL}>{isFree ? <Yes /> : <No />}</td>
            <td className={CELL}>
              <Yes />
            </td>
          </tr>
        ))}
        <Price />
      </tbody>
    </table>
  );
}

/** What stays free beside what the licence adds. */
export function PlusCompare() {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Band
          eyebrow={m.plus_compare_eyebrow()}
          heading={m.plus_compare_heading()}
          lead={m.plus_compare_lead()}
        />
        <div className="plus-tile plus-reveal mx-auto mt-14 max-w-4xl px-6 py-4 sm:px-10">
          <Table />
        </div>
      </Container>
    </section>
  );
}
