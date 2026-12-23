import type { Inspector } from '../engine';
import { activeLocale, type I18n, type I18nOptions, type PostProcessor } from './instance';
import { holeScanner } from './placeholders';
import { renderedFrom } from './translated';

const NAME = 'kroma-i18n-devtools';

function listed(postProcess: I18nOptions['postProcess']): string[] {
  if (typeof postProcess === 'string') {
    return [postProcess];
  }
  return postProcess ? [...postProcess] : [];
}

/** The post-processor that routes an instance's messages through an
 *  inspector, and what the app had set in its place. */
export class Inspection {
  private readonly instance: I18n;
  private inspector: Inspector | null = null;
  private owned: Pick<I18nOptions, 'postProcess' | 'postProcessPassResolved'> = {};
  private isRegistered = false;
  private scan = holeScanner();

  constructor(instance: I18n) {
    this.instance = instance;
  }

  switchTo(inspector: Inspector | null): void {
    if (inspector === this.inspector) {
      return;
    }
    if (this.inspector) {
      Object.assign(this.instance.options, this.owned);
    }
    this.inspector = inspector;
    if (inspector) {
      this.attach();
    }
    this.instance.emit('languageChanged', this.instance.language);
  }

  private attach(): void {
    this.register();
    const { options } = this.instance;
    const { postProcess, postProcessPassResolved } = options;
    this.scan = holeScanner(options.interpolation);
    this.owned = { postProcess, postProcessPassResolved };
    options.postProcess = [...listed(postProcess), NAME];
    options.postProcessPassResolved = true;
  }

  private register(): void {
    if (this.isRegistered) {
      return;
    }
    const process: PostProcessor['process'] = (text, key, options) => {
      const translated = { text, key, options, active: activeLocale(this.instance) };
      return this.inspector
        ? this.inspector({ ...renderedFrom(translated), holes: this.scan(text) })
        : text;
    };
    this.instance.use({ type: 'postProcessor', name: NAME, process });
    this.isRegistered = true;
  }
}
