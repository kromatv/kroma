import { hasPermission } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { CommandDef } from '#web/shared/lib/commands/command-menu';
import { useAuth } from '#web/shared/lib/providers/auth';

type T = ReturnType<typeof useT>;

function useScanLibraries(t: T): CommandDef {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  return {
    label: t('commands.scanLibraries'),
    group: t('admin.groupMedia'),
    icon: 'refresh',
    keywords: 'scan rescan analyser bibliotheque library',
    cap: 'library.manage',
    done: t('commands.scanStarted'),
    run: async () => {
      const { libraries } = await client.library.list();
      await Promise.all(libraries.map(({ id }) => client.library.scan(id)));
      void queryClient.invalidateQueries({ queryKey: ['admin', 'libraries'] });
    },
  };
}

function useCheckForUpdates(t: T): CommandDef {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  return {
    label: t('admin.updatesCheck'),
    group: t('admin.groupMaintenance'),
    icon: 'refresh',
    keywords: 'update upgrade version',
    cap: 'settings.manage',
    run: async () => {
      const { available } = await client.admin.checkUpdates();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'updates'] });
      toast({
        message: t(available ? 'admin.updatesReady' : 'admin.updatesCurrent'),
        tone: 'success',
      });
    },
  };
}

function useRestart(t: T): CommandDef[] {
  const { user, client } = useAuth();
  const { data } = useQuery({
    queryKey: ['admin', 'updates'],
    queryFn: () => client.admin.updates(),
    enabled: !!user && hasPermission(user, 'settings.manage'),
  });
  if (!data?.restartable) {
    return [];
  }
  return [
    {
      label: t('admin.serverRestart'),
      group: t('admin.groupMaintenance'),
      icon: 'power',
      keywords: 'restart reboot redemarrer relancer serveur server',
      cap: 'settings.manage',
      to: '/admin/updates',
      search: { restart: true },
    },
  ];
}

/** What an admin can have the server do from anywhere: scan the libraries, look for an
 *  update and, where something would start it again, restart. */
export function useUpkeepCommands(): CommandDef[] {
  const t = useT();
  return [useScanLibraries(t), useCheckForUpdates(t), ...useRestart(t)];
}
