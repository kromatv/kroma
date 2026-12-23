import { IconLock, IconMinus, IconPlus } from '@tabler/icons-react';
import { HomeRow } from '#site/components/developers/app/home-row.component';
import { exampleWords } from '#site/lib/developers/example';
import { MINUTES } from '#site/lib/developers/playground';
import { m } from '#site/paraglide/messages';

export interface SettingsFormProps {
  minutes: number;
  onAllow: (minutes: number) => void;
}

function Minutes({ minutes, onAllow }: Readonly<SettingsFormProps>) {
  return (
    <div>
      <p className="text-sm font-semibold">{exampleWords('settings.minutes')}</p>
      <div className="dev-field">
        <span className="flex-1 tabular-nums">{minutes}</span>
        <button
          type="button"
          onClick={() => onAllow(minutes - MINUTES.step)}
          disabled={minutes <= MINUTES.least}
          aria-label={m.dev_app_less()}
          className="dev-field-button"
        >
          <IconMinus size={18} stroke={1.75} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onAllow(minutes + MINUTES.step)}
          disabled={minutes >= MINUTES.most}
          aria-label={m.dev_app_more()}
          className="dev-field-button"
        >
          <IconPlus size={18} stroke={1.75} aria-hidden />
        </button>
      </div>
      <p className="mt-2 text-sm text-muted">{exampleWords('settings.minutesHelp')}</p>
    </div>
  );
}

function Webhook() {
  return (
    <div>
      <p className="text-sm font-semibold">{exampleWords('settings.webhook')}</p>
      <div className="dev-field" aria-hidden>
        <IconLock size={18} stroke={1.75} className="text-dim" />
        <span className="flex-1 tracking-[0.2em]">••••••••••</span>
      </div>
      <p className="mt-2 text-sm text-muted">{exampleWords('settings.webhookHelp')}</p>
    </div>
  );
}

/** The form KROMA draws from the settings the module declares, and what one of them changes. */
export function SettingsForm({ minutes, onAllow }: Readonly<SettingsFormProps>) {
  return (
    <div>
      <div className="grid gap-6 sm:grid-cols-2">
        <Minutes minutes={minutes} onAllow={onAllow} />
        <Webhook />
      </div>
      <div className="mt-9">
        <HomeRow minutes={minutes} />
      </div>
    </div>
  );
}
