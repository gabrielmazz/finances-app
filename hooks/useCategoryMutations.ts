import { notifyCategoryChange } from '@/application/categoryChanges';
import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ownBankScope, resolveScopedRecord, scopedRecordId } from '@/domain/banks';
import { getFirebaseClient } from '@/firebase/client';
import { createCategory, newCategoryId, updateCategory } from '@/firebase/categories';
import type { Category, CategoryInput } from '@/domain/categories';
import { useCategoryScope } from './useCategoryScope';

export function useCategoryMutations() {
  const scope = useCategoryScope();
  const { categoryBankId } = useLocalSearchParams<{ categoryBankId?: string }>();
  const create = React.useCallback(async (input: CategoryInput, intent: { signature: string; id: string } | null) => {
    if (!scope) throw Error('categories/invalid-context');
    const client = getFirebaseClient();
    const target = categoryBankId ? resolveScopedRecord(scope, categoryBankId).scope : ownBankScope(scope);
    const signature = JSON.stringify([target.id, input]);
    const operation = intent?.signature === signature ? intent : { signature, id: newCategoryId(client, target) };
    return { operation, run: async () => {
      const category = await createCategory(client, target, operation.id, input);
      notifyCategoryChange(scope);
      return scope.owners ? { ...category, id: scopedRecordId(target.id, category.id) } : category;
    } };
  }, [scope, categoryBankId]);
  const update = React.useCallback(async (category: Category, input: Omit<CategoryInput, 'usageType'> & { usageType: CategoryInput['usageType'] | null }) => {
    if (!scope) throw Error('categories/invalid-context');
    const updated = await updateCategory(getFirebaseClient(), scope, category, input);
    notifyCategoryChange(scope);
    return updated;
  }, [scope]);
  return { scope, create, update };
}
