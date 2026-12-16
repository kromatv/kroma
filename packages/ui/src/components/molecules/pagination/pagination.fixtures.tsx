import { type ReactNode, useState } from 'react';

import { Box } from '#ui/components/atoms/box';

import { Text } from '#ui/components/atoms/text';

import type { ControlSize } from '#ui/lib/field/field-shell';

import { Pagination } from './pagination.component';

export interface DemoProps {
  pageCount?: number;
  siblings?: number;
  size?: ControlSize;
  start?: number;
}

export function Demo({ pageCount = 24, siblings, size, start = 1 }: Readonly<DemoProps>) {
  const [page, setPage] = useState(start);
  return (
    <Pagination.Root
      label="Releases"
      page={page}
      pageCount={pageCount}
      siblings={siblings}
      size={size}
      onPageChange={setPage}
    />
  );
}

export function Composed({ pageCount = 24, siblings, size }: Readonly<DemoProps>) {
  const [page, setPage] = useState(6);
  return (
    <Pagination.Root
      label="Releases"
      page={page}
      pageCount={pageCount}
      siblings={siblings}
      size={size}
      onPageChange={setPage}
    >
      <Pagination.Status />
      <Pagination.Previous />
      <Pagination.Pages />
      <Pagination.Next />
    </Pagination.Root>
  );
}

export function Usage() {
  const [page, setPage] = useState(2);
  return (
    <Pagination.Root label="Releases" page={page} pageCount={10} onPageChange={setPage}>
      <Pagination.Previous />
      <Pagination.Item page={1} />
      <Pagination.Item page={2} />
      <Pagination.Item page={3} />
      <Pagination.Ellipsis />
      <Pagination.Next />
    </Pagination.Root>
  );
}

export function Simple() {
  const [page, setPage] = useState(2);
  return (
    <Pagination.Root label="Releases" page={page} pageCount={5} onPageChange={setPage}>
      <Pagination.Pages />
    </Pagination.Root>
  );
}

export function Steps() {
  const [page, setPage] = useState(1);
  return (
    <Pagination.Root label="Rows" page={page} pageCount={8} onPageChange={setPage}>
      <Pagination.Previous />
      <Pagination.Next />
    </Pagination.Root>
  );
}

export function Labelled({ children, name }: Readonly<{ children: ReactNode; name: string }>) {
  return (
    <Box gap={10}>
      <Text variant="overline" color="textDim">
        {name}
      </Text>
      {children}
    </Box>
  );
}
