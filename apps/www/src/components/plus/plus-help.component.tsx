import { site } from '@kromatv/site-meta';
import { IconMail } from '@tabler/icons-react';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { m } from '#site/paraglide/messages';

/** Where to write about a licence that was paid for. */
export function PlusHelp() {
  return (
    <div className="mx-auto mt-12 max-w-xl">
      <ContactCard
        icon={IconMail}
        title={m.plus_thanks_help_title()}
        description={m.plus_thanks_help_body()}
        action={site.email.support}
        href={`mailto:${site.email.support}`}
      />
    </div>
  );
}
