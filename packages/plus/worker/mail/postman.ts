import { type Letter, written } from './letter';

const FROM = { email: 'no-reply@kroma.tv', name: 'KROMA+' };
const REPLY_TO = 'support@kroma.tv';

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
    await sender.send({ to, from: FROM, replyTo: REPLY_TO, ...(await written(letter)) });
  };
