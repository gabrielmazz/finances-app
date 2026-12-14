import React from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { notifyCategoryChange } from '@/application/categoryChanges';
import { errorMessage } from '@/application/errors';
import { getFirebaseClient } from '@/firebase/client';
import { archiveCategory, readCategorySlice, type CategoryCursor, type CategoryFilter } from '@/firebase/categories';
import type { BankScope } from '@/domain/banks';
import type { Category } from '@/domain/categories';
import { useCategoryRevision } from './useCategoryRevision';
import { useCategoryScope } from './useCategoryScope';

type State = { identity: string; items: Category[]; loading: boolean; error: string | null };
const incompleteMessage = 'Algumas categorias não puderam ser verificadas. Os dados existentes não foram alterados.';
const unavailableMessage = 'Não foi possível consultar todas as fontes de categorias.';
const categoryBatchSize = 19;

export function useCategories(enabled: boolean, filter: CategoryFilter, requestedScope?: BankScope) {
  const workspace = useCategoryScope();
  const scope = requestedScope ?? workspace;
  const focused = useIsFocused();
  const revision = useCategoryRevision(workspace);
  const [version, setVersion] = React.useState(0);
  const identity = JSON.stringify([scope?.uid, scope?.kind, scope?.id, enabled, focused, filter, version, revision]);
  const currentIdentity = React.useRef(identity);
  currentIdentity.current = identity;
  const [state, setState] = React.useState<State>({ identity, items: [], loading: false, error: null });
  const reload = React.useCallback(() => setVersion(value => value + 1), []);
  React.useEffect(() => {
    if (!enabled || !focused || !scope) return;
    // Independent Firestore pages are refreshed when the app returns to the foreground.
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') reload(); });
    return () => subscription.remove();
  }, [enabled, focused, scope, reload]);
  React.useEffect(() => {
    let active = true;
    if (!enabled || !focused) { setState({ identity, items: [], loading: false, error: null }); return () => { active = false; }; }
    if (!scope) { setState({ identity, items: [], loading: false, error: 'Não foi possível identificar o contexto financeiro.' }); return () => { active = false; }; }
    setState({ identity, items: [], loading: true, error: null });
    void (async () => {
      const items: Category[] = [];
      let cursor: CategoryCursor | null = null;
      let issues = 0;
      let unavailable = false;
      do {
        const result = await readCategorySlice(getFirebaseClient(), scope, cursor, filter, () => active && currentIdentity.current === identity, categoryBatchSize);
        if (!active) return;
        items.push(...result.items);
        issues += result.issues;
        unavailable ||= result.unavailable;
        cursor = result.cursor;
      } while (cursor && active && currentIdentity.current === identity);
      if (!active || currentIdentity.current !== identity) return;
      if (issues) console.warn('Categorias incompatíveis ou com associação não verificada.');
      setState({ identity, items, loading: false, error: issues ? incompleteMessage : unavailable ? unavailableMessage : null });
    })().catch(reason => {
      if (active) setState({ identity, items: [], loading: false, error: errorMessage(reason) });
    });
    return () => { active = false; };
  }, [identity, scope]);
  const archive = React.useCallback(async (item: Category) => {
    if (!scope) throw Error('categories/invalid-context');
    await archiveCategory(getFirebaseClient(), scope, item);
    notifyCategoryChange(scope);
  }, [scope]);
  const visible = state.identity === identity ? state : { identity, items: [], loading: !!scope && enabled && focused, error: null };
  return { items: visible.items, loading: visible.loading, error: visible.error, archive, reload };
}
