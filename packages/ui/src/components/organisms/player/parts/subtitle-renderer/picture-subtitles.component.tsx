import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Img } from '#ui/components/atoms/img';
import { SUBTITLE_LAYER_ID } from './layer-id';
import { type PicturePlaces, picturePlaces } from './picture-places';
import { type PictureTrack, usePictureTrack } from './picture-track.hook';
import { readText } from './read-text';
import type { PlaybackClock } from './running-position.hook';

interface PictureSubtitlesProps extends PlaybackClock, Omit<PictureTrack, 'read'> {
  /** Height of the controls drawn over the film's foot, 0 when none are up. */
  clearance: number;
  /** How a file of the track is read. Fetched by default. */
  read?: PictureTrack['read'];
  /** The first file of the track could not be read. */
  onFailed: () => void;
}

function useBox() {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setBox({ width, height });
  };
  return { box, measure };
}

/** The subtitles of a Blu-ray or a DVD, which are pictures with a place on the
 * frame. Fills the box of the film, and draws nothing between two of them. */
export function PictureSubtitles({
  positionSec,
  playing,
  clearance,
  read = readText,
  onFailed,
  ...track
}: Readonly<PictureSubtitlesProps>) {
  const shown = usePictureTrack({ ...track, read }, { positionSec, playing }, onFailed);
  const { box, measure } = useBox();

  return (
    <Box
      dir="ltr"
      absolute
      start={0}
      end={0}
      top={0}
      bottom={0}
      z={3}
      pointerEvents="none"
      onLayout={measure}
    >
      {shown && box.height > 0 ? (
        <Pictures key={shown.from} {...picturePlaces(shown, box, clearance)} />
      ) : null}
    </Box>
  );
}

function Pictures({ around, pictures }: Readonly<PicturePlaces>) {
  return (
    <Box
      nativeID={SUBTITLE_LAYER_ID}
      absolute
      start={around.start}
      top={around.top}
      w={around.width}
      h={around.height}
    >
      {pictures.map(({ id, png, start, top, width, height }) => (
        <Box key={id} absolute start={start} top={top} w={width} h={height}>
          <Img src={`data:image/png;base64,${png}`} fill fit="contain" duration={0} noCrossFade />
        </Box>
      ))}
    </Box>
  );
}
