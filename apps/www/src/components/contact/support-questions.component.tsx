import { Faq } from '#site/components/contact/faq.component';
import { Rich } from '#site/components/rich.component';
import { m } from '#site/paraglide/messages';

export function SupportQuestions() {
  return (
    <Faq
      items={[
        { question: m.support_faq_q1(), answer: m.support_faq_a1() },
        { question: m.support_faq_q2(), answer: m.support_faq_a2() },
        {
          question: m.support_faq_q3(),
          answer: <Rich to="/docs">{m.support_faq_a3()}</Rich>,
        },
        {
          question: m.support_faq_q4(),
          answer: <Rich to="/privacy">{m.support_faq_a4()}</Rich>,
        },
      ]}
    />
  );
}
