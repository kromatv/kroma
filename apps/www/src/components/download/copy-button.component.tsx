import { IconCheck, IconCopy } from '@tabler/icons-react';
import { useFlash } from '#site/lib/use-flash.hook';
import { m } from '#site/paraglide/messages';

export interface CopyButtonProps {
  value: string;
  /** Defaults to a quiet button beside a line of text. */
  className?: string;
}

const QUIET =
  'inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-sans text-xs font-medium text-dim transition-colors hover:bg-wash hover:text-text focus-visible:text-text focus-visible:outline-none';

export function CopyButton({ value, className = QUIET }: Readonly<CopyButtonProps>) {
  const [copied, flash] = useFlash<true>(1600);

  const handleCopy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(value).then(() => flash(true));
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? m.download_ui_copied() : m.download_ui_copy_aria()}
      className={className}
    >
      {copied ? (
        <IconCheck size={14} stroke={2} className="text-accent-text" aria-hidden />
      ) : (
        <IconCopy size={14} stroke={1.75} aria-hidden />
      )}
      {copied ? m.download_ui_copied() : m.download_ui_copy()}
    </button>
  );
}
