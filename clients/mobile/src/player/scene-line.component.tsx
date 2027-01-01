import { type OnScreenData, OnScreenStrip, saysOnScreen } from '@kromatv/ui';

interface SceneLineProps {
  data?: OnScreenData;
  cur: number;
  onPress: () => void;
}

/** Who is on screen and the song playing, where the player has anything to say of the
 * film. Opens the list. */
export function SceneLine({ data, cur, onPress }: Readonly<SceneLineProps>) {
  return saysOnScreen(data) ? (
    <OnScreenStrip data={data} cur={Math.floor(cur)} onPress={onPress} />
  ) : null;
}
