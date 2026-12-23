import { type AdbKey, signToken } from './key';
import { AUTH_RSAPUBLICKEY, AUTH_SIGNATURE } from './packet';

/** The TV did not let this computer in: no key it trusts, and no one accepted the prompt. */
export class AdbUnauthorized extends Error {}

export interface TokenAnswersOptions {
  keys: readonly AdbKey[];
  onPrompt?: () => void;
  send: (kind: number, payload: Buffer) => void;
}

/**
 * What this computer answers each token a TV challenges it with: a signature by
 * each key in turn, then, when asking is allowed, the last public key, once,
 * which puts the prompt on the TV.
 */
export class TokenAnswers {
  prompted = false;
  private tried = 0;
  private readonly options: TokenAnswersOptions;

  constructor(options: TokenAnswersOptions) {
    this.options = options;
  }

  answer(token: Buffer): void {
    const { keys, send } = this.options;
    const key = keys[this.tried];
    this.tried += 1;
    if (key) {
      send(AUTH_SIGNATURE, signToken(key.privateKey, token));
      return;
    }
    this.prompt();
  }

  private prompt(): void {
    const { keys, onPrompt, send } = this.options;
    const offered = keys.at(-1);
    if (!onPrompt || this.prompted || !offered) {
      throw new AdbUnauthorized('the TV does not trust this computer yet');
    }
    send(AUTH_RSAPUBLICKEY, Buffer.from(`${offered.publicKey}\0`));
    this.prompted = true;
    onPrompt();
  }
}
