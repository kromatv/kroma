import { useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';

/** The phone's disk, in bytes. */
export interface Disk {
  free: number;
  total: number;
}

const readDisk = async (): Promise<Disk> => ({
  free: await FileSystem.getFreeDiskStorageAsync(),
  total: await FileSystem.getTotalDiskCapacityAsync(),
});

/** The phone's disk, null until it has said how large it is. */
export function useDisk(): Disk | null {
  const { data } = useQuery({
    queryKey: ['deviceStorage'],
    queryFn: readDisk,
    networkMode: 'always',
    refetchInterval: 30_000,
  });
  return data && data.total > 0 ? data : null;
}
