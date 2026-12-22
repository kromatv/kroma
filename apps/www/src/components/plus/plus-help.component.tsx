import { site } from '@kromatv/site-meta';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { m } from '#site/paraglide/messages';

/** Where to write about a licence that was paid for. */
export function PlusHelp() {
  return (
    <div className="mx-auto mt-12 max-w-xl">
      <ContactCard
        title={m.plus_thanks_help_title()}
        description={m.plus_thanks_help_body()}
        action={site.email.support}
        href={`mailto:${site.email.support}`}
      />
    </div>
  );
}
