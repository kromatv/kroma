import { ProgressRing as Ring } from '@kromatv/ui/kit';

export function ProgressRing({
  progress,
  size = 34,
  thickness = 2.5,
}: Readonly<{
  progress: number;
  size?: number;
  thickness?: number;
}>) {
  return (
    <Ring
      // A ring at 0 reads as broken.
      value={Math.max(0.02, progress)}
      indeterminate={progress < 0}
      size={size}
      thickness={thickness}
      track="borderStrong"
      fill="accent"
    />
  );
}
