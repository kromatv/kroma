import { IconCheck, IconCopy } from '@tabler/icons-react';
import { useFlash } from '#site/lib/use-flash.hook';
import { m } from '#site/paraglide/messages';

const COMMAND = 'bunx @kromatv/sdk create';

/** The command that starts a module, copied by pressing it. */
export function CopyCommand() {
  const [copied, flash] = useFlash<true>(1600);
  const handleCopy = () => {
    void navigator.clipboard?.writeText(COMMAND).then(() => flash(true));
  };
  const Icon = copied ? IconCheck : IconCopy;
  return (
    <button
      type="button"
      dir="ltr"
      onClick={handleCopy}
      aria-label={`${m.download_ui_copy_aria()}: ${COMMAND}`}
      className="dev-command"
    >
      <span aria-hidden className="text-[#ff7a63]">
        $
      </span>
      <span className="truncate">{COMMAND}</span>
      <Icon size={18} stroke={1.75} aria-hidden className="flex-none" />
    </button>
  );
}
