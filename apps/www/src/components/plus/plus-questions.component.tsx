import { Faq } from '#site/components/contact/faq.component';
import { Container } from '#site/components/container.component';
import { m } from '#site/paraglide/messages';

export function PlusQuestions() {
  const items = [
    { question: m.plus_q_need(), answer: m.plus_a_need() },
    { question: m.plus_q_renew(), answer: m.plus_a_renew() },
    { question: m.plus_q_refund(), answer: m.plus_a_refund() },
    { question: m.plus_q_move(), answer: m.plus_a_move() },
    { question: m.plus_q_accounts(), answer: m.plus_a_accounts() },
    { question: m.plus_q_end(), answer: m.plus_a_end() },
  ];
  return (
    <section className="pb-20 pt-8 sm:pb-28">
      <Container size="prose">
        <h2 className="mb-8 font-display text-2xl font-bold text-text sm:text-3xl">
          {m.plus_questions_heading()}
        </h2>
        <Faq items={items} />
      </Container>
    </section>
  );
}
