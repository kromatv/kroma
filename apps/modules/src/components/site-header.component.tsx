import { SiteHeader as Header } from '@kromatv/site-kit/site-header';
import { site } from '@kromatv/site-meta';
import { useResponsive } from '@kromatv/ui/kit';
import { Button } from '@kromatv/ui/kit/atoms/button';

const ROOM = { base: false, md: true };

/** The registry header: the shared site chrome, plus a link to the repository
 *  where there is room for it. The footer holds one on every width. */
export function SiteHeader({ title }: Readonly<{ title: string }>) {
  return (
    <Header
      title={title}
      actions={
        useResponsive(ROOM) ? (
          <Button
            variant="ghost"
            size="sm"
            icon="brand-github"
            label="GitHub"
            href={site.repo}
            role="link"
          />
        ) : null
      }
    />
  );
}
