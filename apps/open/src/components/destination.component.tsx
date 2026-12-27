import { Ways, type WaysProps } from '#open/components/ways.component';

/** The server a link leads to, by name, and every way there. */
export function Destination({ page, t, onGoOn }: Readonly<WaysProps>) {
  return (
    <>
      <bdi dir="ltr" className="mt-5 max-w-full text-balance break-words text-xl font-semibold">
        {page.host}
      </bdi>
      <div className="mt-6 flex w-full flex-col gap-3">
        <Ways page={page} t={t} onGoOn={onGoOn} />
      </div>
      <p className="mt-6 text-pretty text-sm leading-relaxed text-muted">{t('caution')}</p>
    </>
  );
}
