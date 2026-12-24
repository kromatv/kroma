import { site } from '@kromatv/site-meta';
import { Container } from '#site/components/container.component';
import { LinkRows } from '#site/components/link-rows.component';
import { m } from '#site/paraglide/messages';

export function Closing() {
  return (
    <Container className="pb-20 sm:pb-28">
      <LinkRows
        rows={[
          {
            href: '/docs',
            title: m.download_closing_guide(),
            description: m.support_channel_install_description(),
          },
          {
            href: site.demoUrl,
            title: m.download_closing_tv_demo(),
            description: m.download_closing_tv_demo_body(),
          },
          {
            href: '/support',
            title: m.download_closing_help(),
            description: m.support_intro(),
          },
        ]}
      />
    </Container>
  );
}
