import { TEMPLATE_VERSION, type WidgetData } from '../template/schema';

/** An image `publish` downloads beside the data, under the file name the data gives it. */
export type WidgetImage = { url: string; file: string; headers?: Record<string, string> };

/** The calls the native module `KromaWidgets` answers. */
export type NativeWidgets = {
  publish(kind: string, json: string, images: WidgetImage[]): Promise<void>;
  clear(): Promise<void>;
};

/** The app's handle on its widgets. Writes run one after another, so a `clear`
 * at sign-out lands after a `publish` already under way, and a publish whose
 * data is what the widget already shows is skipped: WidgetKit counts reloads. */
export type WidgetStore = {
  publish(kind: string, data: WidgetData['data'], images: readonly WidgetImage[]): Promise<void>;
  clear(): Promise<void>;
};

/** A data file for `kind`, stamped now. */
export function widgetData(kind: string, data: WidgetData['data'], now = new Date()): WidgetData {
  return { version: TEMPLATE_VERSION, kind, updatedAt: now.toISOString(), data };
}

/** Serialises the native calls and drops repeated publishes of the same data. */
export function widgetStore(native: NativeWidgets): WidgetStore {
  const shown = new Map<string, string>();
  let last: Promise<unknown> = Promise.resolve();
  const run = (job: () => Promise<void>): Promise<void> => {
    const next = last.then(job, job);
    last = next.catch(() => undefined);
    return next;
  };
  return {
    publish: (kind, data, images) =>
      run(async () => {
        const fingerprint = JSON.stringify([data, images]);
        if (shown.get(kind) === fingerprint) {
          return;
        }
        await native.publish(kind, JSON.stringify(widgetData(kind, data)), [...images]);
        shown.set(kind, fingerprint);
      }),
    clear: () =>
      run(async () => {
        shown.clear();
        await native.clear();
      }),
  };
}
