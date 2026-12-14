import { useRef, useState } from 'react';
import { errorMessage } from '@/application/errors';
import { parseLinkedPermissions, type LinkedPermission } from '@/domain/linkedPermissions';
import { getFirebaseClient } from '@/firebase/client';
import { setLinkedPermissions, type LinkedRelationship } from '@/firebase/relationships';

export function useLinkedPermissionsEditor(uid: string, person: LinkedRelationship) {
  const [baseline, setBaseline] = useState<LinkedRelationship | null>(null);
  const [draft, setDraft] = useState<readonly LinkedPermission[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);

  function open() {
    setBaseline(person);
    setDraft(person.grantedPermissions);
    setError(null);
    setSaved(false);
  }

  function close() {
    if (!locked.current) setBaseline(null);
  }

  function toggle(permission: LinkedPermission, checked: boolean) {
    setDraft(current => checked ? parseLinkedPermissions([...current, permission]) : current.filter(value => value !== permission));
  }

  async function save() {
    if (!baseline || locked.current) return;
    locked.current = true;
    setSaving(true);
    setError(null);
    try {
      await setLinkedPermissions(getFirebaseClient(), uid, baseline, draft);
      setBaseline(null);
      setSaved(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return { opened: !!baseline, open, close, draft, toggle, save, saving, saved, error,
    changed: draft.join() !== baseline?.grantedPermissions.join() };
}
