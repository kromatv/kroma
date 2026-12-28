import { Notice, type NoticeProps } from '#demo/components/notice.component';

export interface AgainProps extends Omit<NoticeProps, 'children'> {
  action: string;
  onAgain: () => void;
}

/** A visit that has no server any more, or never had one, and the way to a new one. */
export function Again({ action, onAgain, ...notice }: Readonly<AgainProps>) {
  return (
    <Notice {...notice}>
      <button
        type="button"
        onClick={onAgain}
        className="mt-8 min-h-13 w-full cursor-pointer rounded-xl bg-accent px-6 py-2 font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent-hover"
      >
        {action}
      </button>
    </Notice>
  );
}
