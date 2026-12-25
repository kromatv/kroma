import type { DropzoneRejection, DropzoneRootProps } from './dropzone-parts.component';

function accepts(file: File, accept: string | undefined): boolean {
  if (!accept) {
    return true;
  }
  const name = file.name.toLowerCase();
  return accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) => {
      if (rule.startsWith('.')) {
        return name.endsWith(rule);
      }
      if (rule.endsWith('/*')) {
        return file.type.startsWith(rule.slice(0, -1));
      }
      return file.type === rule;
    });
}

type Rules = Pick<DropzoneRootProps, 'accept' | 'maxSize' | 'multiple'>;

/** Split what arrived into what the zone takes and what it turns away. A
 *  single-file zone takes the first and says nothing about the rest: no rule
 *  turned them away, they were not asked for. */
export function sift(
  files: readonly File[],
  { accept, maxSize, multiple }: Rules,
): { taken: File[]; turned: DropzoneRejection[] } {
  const taken: File[] = [];
  const turned: DropzoneRejection[] = [];
  for (const file of files) {
    if (!accepts(file, accept)) {
      turned.push({ file, reason: 'type' });
      continue;
    }
    if (maxSize !== undefined && file.size > maxSize) {
      turned.push({ file, reason: 'size' });
      continue;
    }
    taken.push(file);
  }
  return { taken: multiple ? taken : taken.slice(0, 1), turned };
}

/** Sifts what arrived and reports each half, where there is one: what was taken
 * first, so a caller that starts afresh on it keeps what was refused. */
export function handOver(
  files: Iterable<File> | null,
  { onDrop, onReject, ...rules }: Rules & Pick<DropzoneRootProps, 'onDrop' | 'onReject'>,
): void {
  const { taken, turned } = sift([...(files ?? [])], rules);
  if (taken.length > 0) {
    onDrop?.(taken);
  }
  if (turned.length > 0) {
    onReject?.(turned);
  }
}
