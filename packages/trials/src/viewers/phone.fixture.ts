import type { Phone, Place, Thing } from '../apps/phone';

const PLACE: Place = { x: 0, y: 100, width: 100, height: 40 };

/** A phone whose screens are written by hand: `after` a press on a name comes another screen. */
export class FakePhone implements Phone {
  readonly name = 'Fake phone';
  readonly computer = 'localhost';
  readonly done: string[] = [];
  below: string[] = [];
  letters = (typed: string): string => typed;

  constructor(
    public shown: string[],
    private readonly after: Readonly<Record<string, string[]>> = {},
  ) {}

  async things(): Promise<Thing[]> {
    return this.shown.map((name, at) => ({ name, place: { ...PLACE, y: at * 50 } }));
  }

  async tap(place: Place): Promise<void> {
    const name = this.shown[place.y / 50] ?? 'nothing';
    this.done.push(`tap ${name}`);
    this.shown = this.after[name] ?? this.shown;
  }

  async scroll(): Promise<void> {
    this.done.push('scroll');
    this.shown = [...this.shown, ...this.below.splice(0, 1)];
  }

  async drag(): Promise<void> {
    this.done.push('drag');
  }

  async type(text: string): Promise<void> {
    this.done.push(`type ${text}`);
    this.shown = [...this.shown, this.letters(text)];
  }

  async erase(letters: number): Promise<void> {
    this.done.push(`erase ${letters}`);
    this.letters = (typed) => typed;
  }

  async enter(): Promise<void> {
    this.done.push('enter');
    this.shown = this.after.enter ?? this.shown;
  }

  async back(): Promise<void> {
    this.done.push('back');
  }

  async follow(link: string): Promise<void> {
    this.done.push(`follow ${link}`);
    this.shown = this.after[link] ?? this.shown;
  }

  async open(): Promise<void> {
    this.done.push('open');
  }

  async reopen(): Promise<void> {
    this.done.push('reopen');
  }

  async picture(file: string): Promise<void> {
    this.done.push(`picture ${file}`);
  }

  async trouble(): Promise<string[]> {
    return [];
  }

  async close(): Promise<void> {
    this.done.push('close');
  }
}
