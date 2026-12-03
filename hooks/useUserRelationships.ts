import React from 'react';
import { errorMessage } from '@/application/errors';
import { getFirebaseClient } from '@/firebase/client';
import { commitRelationship, readRelationshipDisplayName, reviewRelationship, setRelationshipDisplayName, type RelationshipAction, type RelationshipReview } from '@/firebase/relationships';
import { useSession } from './useSession';

export function useUserRelationships() {
  const session = useSession();
  const uid = session.user?.uid;
  const [name, changeName] = React.useState('');
  const [prepared, setPrepared] = React.useState<RelationshipReview | null>(null);
  const [feedback, setFeedback] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const pending = React.useRef(false);
  const [displayName, setDisplayName] = React.useState<string | null>(null);
  const [directoryReady, setDirectoryReady] = React.useState(false);
  const current = React.useRef(uid);
  current.current = uid;
  React.useEffect(() => {
    if (!uid) return;
    let active = true;
    setDirectoryReady(false);
    void readRelationshipDisplayName(getFirebaseClient(), uid).then(name => {
      if (!active) return;
      setDisplayName(name);
      setDirectoryReady(true);
    }).catch(() => {});
    return () => { active = false; };
  }, [uid]);
  async function run<T>(operation: (owner: string) => Promise<T>) {
    if (!uid || pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback('');
    try {
      const result = await operation(uid);
      if (current.current === uid) return result;
    } catch (error) {
      if (current.current === uid) setFeedback(errorMessage(error));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return {
    name, changeName, prepared, busy, feedback, displayName, directoryReady,
    profileName: session.profile?.name,
    changeDisplayName: async () => {
      const next = displayName ? null : session.profile?.name;
      if (next === undefined || next === '') return;
      const result = await run(async owner => {
        await setRelationshipDisplayName(getFirebaseClient(), owner, next);
        return { name: next };
      });
      if (result) setDisplayName(result.name);
    },
    overview: session.relationships,
    loading: !session.relationships && !session.relationshipError,
    loadError: session.relationshipError,
    reload: session.reloadRelationships,
    prepare: async (action: RelationshipAction, target = name) => {
      const review = await run(owner => reviewRelationship(getFirebaseClient(), owner, target, action));
      if (review) setPrepared(review);
    },
    confirm: async () => {
      if (!prepared) return;
      const result = await run(async owner => {
        await commitRelationship(getFirebaseClient(), owner, prepared);
        return prepared.action;
      });
      if (result) {
        setPrepared(null);
        if (result === 'invite') changeName('');
      }
      return result;
    },
    cancel: () => { setPrepared(null); setFeedback(''); },
    reset: () => changeName(''),
  };
}
