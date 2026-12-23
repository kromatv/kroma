import { type Letter, written } from './letter';

const FROM = { email: 'no-reply@kroma.tv', name: 'KROMA+' };
/** Where a person reads what is written to KROMA+. */
export const SUPPORT = 'support@kroma.tv';

/** The part of Cloudflare's `send_email` binding this Worker uses. */
export interface EmailSender {
  send(message: {
    to: string;
    from: { email: string; name: string };
    replyTo: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<unknown>;
}

export type Postman = (to: string, letter: Letter) => Promise<void>;

/** Whoever carries the letters `sender` sends. */
export const postmanOf =
  (sender: EmailSender): Postman =>
  async (to, letter) => {
    await sender.send({ to, from: FROM, replyTo: SUPPORT, ...(await written(letter)) });
  };
