import { Faq } from '#site/components/contact/faq.component';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { m } from '#site/paraglide/messages';

function LostKey() {
  return (
    <>
      <p>{m.plus_a_lost()}</p>
      <L
        to="/plus/recover"
        className="mt-3 inline-block font-semibold text-accent-text hover:underline"
      >
        {m.plus_lost_make()}
      </L>
    </>
  );
}

export function PlusQuestions() {
  const items = [
    { question: m.plus_q_need(), answer: m.plus_a_need() },
    { question: m.plus_q_why(), answer: m.plus_a_why() },
    { question: m.plus_q_renew(), answer: m.plus_a_renew() },
    { question: m.plus_q_refund(), answer: m.plus_a_refund() },
    { question: m.plus_q_move(), answer: m.plus_a_move() },
    { question: m.plus_q_lost(), answer: <LostKey /> },
    { question: m.plus_q_people(), answer: m.plus_a_people() },
    { question: m.plus_q_traffic(), answer: m.plus_a_traffic() },
    { question: m.plus_q_end(), answer: m.plus_a_end() },
  ];
  return (
    <section className="py-16 sm:py-24">
      <Container size="prose">
        <h2 className="mb-10 text-center font-display text-4xl font-extrabold text-text sm:text-5xl">
          {m.plus_questions_heading()}
        </h2>
        <Faq items={items} />
      </Container>
    </section>
  );
}
