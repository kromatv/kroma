import { hasPermission, type Permission } from '@kromatv/client/accounts';
import { useAuth } from '#web/shared/lib/providers/auth';

/** Whether the person signed in holds `permission`. */
export function usePermission(permission: Permission): boolean {
  const { user } = useAuth();
  return user !== null && hasPermission(user, permission);
}
