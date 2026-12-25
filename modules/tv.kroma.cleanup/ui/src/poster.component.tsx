import { posterGradient, resolveImageUrl, sizedImageUrl } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { Box, Img } from '@kromatv/ui/kit';
import type { Title } from './api.gen';

const WIDTH = 36;

export function Poster({ title }: Readonly<{ title: Title }>) {
  const { apiBase } = useAdminHost();
  const url = resolveImageUrl(apiBase, sizedImageUrl(title.poster, WIDTH, 2));
  return (
    <Box w={WIDTH} h={54} radius="xs" overflow="hidden">
      <Img src={url} background={posterGradient(title.title)} fit="cover" fill />
    </Box>
  );
}
