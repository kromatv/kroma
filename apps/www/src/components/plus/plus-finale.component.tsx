import { Button } from '#site/components/button.component';
import { LitName } from '#site/components/cinema/lit-name.component';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { m } from '#site/paraglide/messages';

/** The last word of the page, back to the plans. */
export function PlusFinale({ plansId }: Readonly<{ plansId: string }>) {
  return (
    <LitName
      name={<PlusLockup className="h-[clamp(3rem,11vw,9rem)]" />}
      ringAt="38.2%"
      title={m.plus_finale_heading()}
      action={
        <>
          <p className="mx-auto mt-6 max-w-xl text-pretty text-lg leading-relaxed">
            {m.plus_free_note()}
          </p>
          <Button href={`#${plansId}`} size="lg" className="mt-9">
            {m.plus_action()}
          </Button>
        </>
      }
    >
      <p className="mt-24 text-center text-sm text-muted">{m.plus_credit()}</p>
    </LitName>
  );
}
