import { useEffect, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Slider } from '#ui/components/atoms/slider';
import { Progress } from './progress.component';

export function Filling() {
  const [value, setValue] = useState(0.13);
  useEffect(() => {
    const timer = setTimeout(() => setValue(0.66), 500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Box w="60%" self="center">
      <Progress value={value} label="Progress" />
    </Box>
  );
}

export function Controlled() {
  const [value, setValue] = useState<readonly number[]>([50]);
  return (
    <Box w={384} gap={16} self="center">
      <Progress value={(value[0] ?? 0) / 100} label="Progress" />
      <Slider label="Progress" value={value} onValueChange={setValue} min={0} max={100} step={1} />
    </Box>
  );
}
