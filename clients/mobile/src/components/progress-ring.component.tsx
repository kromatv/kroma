import { ProgressRing as Ring, Spinner } from '@kromatv/ui/kit';

export function ProgressRing({
  progress,
  size = 34,
  thickness = 2.5,
}: Readonly<{
  progress: number;
  size?: number;
  thickness?: number;
}>) {
  if (progress < 0) {
    return <Spinner size={20} color="accent" />;
  }
  return (
    <Ring
      // A ring at 0 reads as broken.
      value={Math.max(0.02, progress)}
      size={size}
      thickness={thickness}
      track="borderStrong"
      fill="accent"
    />
  );
}
