import React from 'react';
import { useSession } from './useSession';
import type { BankScope } from '../domain/banks';

export function useCategoryScope(): BankScope | null {
  const session = useSession();
  const uid = session.user?.uid;
  const kind = session.context?.kind;
  const groupId = session.context?.kind === 'group' ? session.context.groupId : null;
  const owners = session.context?.kind === 'linked' ? session.context.owners : null;
  const error = session.contextError;
  return React.useMemo<BankScope | null>(() => {
    if (!uid || !kind || error) return null;
    if (owners) return { uid, kind: 'personal', id: owners.map(owner => owner.id).join(':'), owners };
    return groupId === null
      ? { uid, kind: 'personal', id: uid, linkedPermissions: session.selfPermissions }
      : { uid, kind: 'group', id: groupId };
  }, [uid, kind, groupId, owners, error, session.selfPermissions]);
}
