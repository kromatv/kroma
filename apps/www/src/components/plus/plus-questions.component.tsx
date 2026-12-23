import { Faq } from '#site/components/contact/faq.component';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { Title } from '#site/components/title.component';
import { listed } from '#site/lib/listed';
import type { PriceList } from '#site/lib/plus-plans';
import type { Fetched } from '#site/lib/use-fetched.hook';
import { m } from '#site/paraglide/messages';

function LostKey() {
  return (
    <>
      <p>{m.plus_a_lost()}</p>
      <L to="/plus/recover" className={`mt-3 inline-block ${textLink}`}>
        {m.plus_lost_make()}
      </L>
    </>
  );
}

function moneyOf({ plans }: PriceList): string {
  const codes = new Set(plans.flatMap(({ yearly }) => yearly.currencies));
  return listed(Array.from(codes, (code) => code.toUpperCase()));
}

function salesQuestion(prices: Fetched<PriceList>) {
  return prices.kind === 'ready' && prices.value.soldIn.length > 0
    ? [
        {
          question: m.plus_q_where(),
          answer: m.plus_a_where({ currencies: moneyOf(prices.value) }),
        },
      ]
    : [];
}

/** What somebody asks before they pay. */
export function PlusQuestions({ prices }: Readonly<{ prices: Fetched<PriceList> }>) {
  const items = [
    { question: m.plus_q_need(), answer: m.plus_a_need() },
    { question: m.plus_q_people(), answer: m.plus_a_people() },
    { question: m.plus_q_change(), answer: m.plus_a_change() },
    { question: m.plus_q_traffic(), answer: m.plus_a_traffic() },
    { question: m.plus_q_renew(), answer: m.plus_a_renew() },
    ...salesQuestion(prices),
    { question: m.plus_q_move(), answer: m.plus_a_move() },
    { question: m.plus_q_lost(), answer: <LostKey /> },
    { question: m.plus_q_end(), answer: m.plus_a_end() },
    { question: m.plus_q_why(), answer: m.plus_a_why() },
  ];
  return (
    <section className="py-16 sm:py-24">
      <Container size="prose">
        <Title className="mb-10">{m.plus_questions_heading()}</Title>
        <Faq items={items} />
      </Container>
    </section>
  );
}
