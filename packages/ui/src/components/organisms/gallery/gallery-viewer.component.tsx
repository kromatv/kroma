import { type ReactNode, useState } from 'react';
import { type LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Pagination } from '#ui/components/molecules/pagination';
import { Dialog } from '#ui/components/organisms/dialog';
import { useTDefault } from '#ui/services/i18n';
import { GalleryPager } from './gallery-pager.component';

const HEADER_AND_FRAME = 240;
const PAD = 20;

interface GalleryViewerProps {
  label: string;
  ratio: number;
  pictures: ReactNode[];
  open: boolean;
  /** The picture on show. */
  at: number;
  onChange: (at: number) => void;
  onClose: () => void;
}

function useStage(ratio: number) {
  const [width, setWidth] = useState(0);
  const room = useWindowDimensions().height - HEADER_AND_FRAME;
  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  return { width, height: Math.max(120, Math.min(width / ratio, room)), measure };
}

const countOf = (page: number, pageCount: number) => `${page} / ${pageCount}`;

type ViewerHeadProps = Pick<GalleryViewerProps, 'label' | 'at' | 'onChange' | 'onClose'> & {
  count: number;
};

function ViewerHead({ label, count, at, onChange, onClose }: Readonly<ViewerHeadProps>) {
  const t = useTDefault();
  return (
    <Box row gap={12} align="center">
      <Text variant="label" lines={1} flex>
        {label}
      </Text>
      {count > 1 ? (
        <Pagination.Root
          page={at + 1}
          pageCount={count}
          onPageChange={(page) => onChange(page - 1)}
          label={label}
        >
          <Pagination.Previous />
          <Pagination.Status format={countOf} />
          <Pagination.Next />
        </Pagination.Root>
      ) : null}
      <IconButton icon="x" variant="ghost" label={t('common.close')} onPress={onClose} />
    </Box>
  );
}

/** The pictures of a gallery one at a time, as large as the window lets them
 *  be. */
export function GalleryViewer({ ratio, pictures, open, ...head }: Readonly<GalleryViewerProps>) {
  const stage = useStage(ratio);
  return (
    <Dialog.Root open={open} onClose={head.onClose} width="2xl" pad={PAD}>
      <Dialog.Header>
        <ViewerHead {...head} count={pictures.length} />
      </Dialog.Header>
      <Dialog.Panel>
        <Box onLayout={stage.measure}>
          {stage.width > 0 ? (
            <GalleryPager
              key={stage.width}
              pictures={pictures}
              width={stage.width}
              height={stage.height}
              at={head.at}
              onChange={head.onChange}
            />
          ) : null}
        </Box>
      </Dialog.Panel>
    </Dialog.Root>
  );
}
