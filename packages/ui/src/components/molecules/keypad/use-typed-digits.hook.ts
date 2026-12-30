import { useHardwareKeys } from '#ui/lib/focus/focus-remote.hook';

interface TypedDigits {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  disabled?: boolean;
}

const DIGIT = /^\d$/;

/** Fills a keypad from a keyboard, on a device that shows the pad for its remote. */
export function useTypedDigits({ onDigit, onDelete, disabled }: TypedDigits): void {
  useHardwareKeys((key) => {
    if (disabled) {
      return;
    }
    if (key === 'Backspace') {
      onDelete();
    } else if (DIGIT.test(key)) {
      onDigit(key);
    }
  });
}
