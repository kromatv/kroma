import { Container } from '#site/components/container.component';
import { Band } from '#site/components/plus/plus-band.component';
import { type PlusColumn, PlusColumns } from '#site/components/plus/plus-columns.component';
import { m } from '#site/paraglide/messages';

function Price({ children }: Readonly<{ children: string }>) {
  return <p className="mb-6 text-sm font-semibold">{children}</p>;
}

const way = (
  id: string,
  texts: Readonly<Record<'title' | 'body' | 'price', string>>,
): PlusColumn => ({
  id,
  title: texts.title,
  body: texts.body,
  mark: <Price>{texts.price}</Price>,
});

/** The other ways into a server, for whom one of them is enough. */
export function PlusWays() {
  const ways = [
    way('port', {
      title: m.plus_way_port_title(),
      body: m.plus_way_port_body(),
      price: m.plus_way_port_price(),
    }),
    way('vpn', {
      title: m.plus_way_vpn_title(),
      body: m.plus_way_vpn_body(),
      price: m.plus_way_vpn_price(),
    }),
    way('server', {
      title: m.plus_way_server_title(),
      body: m.plus_way_server_body(),
      price: m.plus_way_server_price(),
    }),
  ];
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Band heading={m.plus_ways_heading()} lead={m.plus_ways_lead()} />
        <PlusColumns columns={ways} />
      </Container>
    </section>
  );
}
