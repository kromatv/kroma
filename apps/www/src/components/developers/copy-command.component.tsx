import { IconCheck, IconCopy } from '@tabler/icons-react';
import { useFlash } from '#site/lib/use-flash.hook';
import { m } from '#site/paraglide/messages';

export interface CopyCommandProps {
  /** Starts a new module by default. */
  command?: string;
}

/** A command, copied by pressing it. */
export function CopyCommand({ command = 'bunx @kromatv/sdk create' }: Readonly<CopyCommandProps>) {
  const [copied, flash] = useFlash<true>(1600);
  const handleCopy = () => {
    void navigator.clipboard?.writeText(command).then(() => flash(true));
  };
  const Icon = copied ? IconCheck : IconCopy;
  return (
    <button
      type="button"
      dir="ltr"
      onClick={handleCopy}
      aria-label={`${m.download_ui_copy_aria()}: ${command}`}
      className="dev-command"
    >
      <span aria-hidden className="text-[#ff7a63]">
        $
      </span>
      <span className="flex min-w-0 flex-wrap gap-x-[1ch]">
        {command.split(' ').map((word, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- words of a command keep their order
          <span key={index}>{word}</span>
        ))}
      </span>
      <Icon size={18} stroke={1.75} aria-hidden className="flex-none" />
    </button>
  );
}
