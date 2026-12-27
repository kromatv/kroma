import { inTurn } from '../publish/in-turn';
import type { WidgetImage } from '../publish/widget-store';
import type { ActivityKind, ActivityPress, LiveActivity, PicturedActivity } from './activity';
import { sameMoment, type ShownMoment } from './same-moment';

/** The calls the native module `KromaActivities` answers. */
export type NativeActivities = {
  show(activity: LiveActivity, picture: WidgetImage | null): Promise<void>;
  end(kind: ActivityKind, last: LiveActivity | null): Promise<void>;
  settle(press: string): Promise<void>;
  addListener(event: 'onPress', listener: (press: ActivityPress) => void): { remove(): void };
};

/** The app's handle on its Live Activities. */
export type ActivityStore = {
  /** Starts the activity of a kind, or brings it up to date. iOS starts one only
   * while the app is open, and only if the person allows them: it rejects otherwise. */
  show(shown: PicturedActivity): Promise<void>;
  /** Takes it away, at once or some time after it last says `last`. */
  end(kind: ActivityKind, last?: LiveActivity | null): Promise<void>;
  /** Hears the buttons of `kind`, the one that started the app included. iOS keeps
   * the app awake for `answer`, and for a moment after it. */
  onPress(kind: ActivityKind, answer: (action: string) => void): () => void;
};

const SHOWN_MS = 1_000;

/** Runs the native calls in turn, and leaves out one that would show what iOS
 * already shows by itself. */
export function activityStore(native: NativeActivities): ActivityStore {
  const onScreen = new Map<ActivityKind, ShownMoment>();
  const run = inTurn();
  return {
    show: (next) =>
      run(async () => {
        const { kind } = next.activity;
        const shown = onScreen.get(kind);
        if (shown && sameMoment(shown, next, Date.now())) {
          return;
        }
        await native.show(next.activity, next.picture);
        onScreen.set(kind, { ...next, at: Date.now() });
      }),
    end: (kind, last = null) =>
      run(async () => {
        onScreen.delete(kind);
        await native.end(kind, last);
      }),
    onPress: (kind, answer) => {
      const heard = native.addListener('onPress', (press) => {
        if (press.kind === kind) {
          answer(press.action);
          setTimeout(() => void native.settle(press.id).catch(() => undefined), SHOWN_MS);
        }
      });
      return () => heard.remove();
    },
  };
}
