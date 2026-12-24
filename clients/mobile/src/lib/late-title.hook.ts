import { color, useTheme } from '@kromatv/ui/kit';
import type { NativeStackNavigationOptions } from 'expo-router';
import { useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { fadedAt } from '#mobile/lib/bar-fade';
import { BAR_TITLE } from '#mobile/lib/top-bar.hook';

const STEPS = 4;

/** A title the bar shows once the page has scrolled `after` points. The system
 *  draws it, because it blurs what passes under its own title and nothing under
 *  a view of ours, and has it from the start, for whoever goes back to the
 *  page. */
export function useLateTitle(title: string, after: number) {
  const theme = useTheme();
  const [step, setStep] = useState(0);
  const options: NativeStackNavigationOptions = {
    title,
    headerTitleStyle: { ...BAR_TITLE, color: color(`text/${(step * 100) / STEPS}`, theme) },
  };
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
    setStep(Math.round(fadedAt(nativeEvent.contentOffset.y, after) * STEPS));

  return { options, onScroll };
}
