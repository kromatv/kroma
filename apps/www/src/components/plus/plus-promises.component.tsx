import { Container } from '#site/components/container.component';
import { PlusColumns } from '#site/components/plus/plus-columns.component';
import { m } from '#site/paraglide/messages';

/** What a buyer can count on: money back, a way out, no surprise on the bill. */
export function PlusPromises() {
  return (
    <section className="pb-16 sm:pb-24">
      <Container>
        <PlusColumns
          columns={[
            {
              id: 'refund',
              title: m.plus_promise_refund_title(),
              body: m.plus_promise_refund_body(),
            },
            {
              id: 'cancel',
              title: m.plus_promise_cancel_title(),
              body: m.plus_promise_cancel_body(),
            },
            {
              id: 'slower',
              title: m.plus_promise_slower_title(),
              body: m.plus_promise_slower_body(),
            },
          ]}
        />
      </Container>
    </section>
  );
}
