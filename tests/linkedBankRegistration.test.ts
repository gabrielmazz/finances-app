import { canUseRecordPermission, recordIdForOwner, resolveScopedRecord, type BankScope } from '../domain/banks';
import { LINKED_PERMISSION_GROUPS, LINKED_PERMISSIONS, LINKED_BANK_REGISTRATION_PERMISSIONS, parseLinkedPermissions } from '../domain/linkedPermissions';

describe('linked account registration permissions', () => {
  const workspace = (permissions: readonly typeof LINKED_PERMISSIONS[number][] = []): BankScope => ({
    kind: 'personal', uid: 'me', id: 'me:other:third',
    owners: [
      { id: 'me', name: 'Você' },
      { id: 'other', name: 'Outro', permissions },
      { id: 'third', name: 'Terceiro', permissions: [] },
    ],
  });
  it('groups the four bank registration operations separately without changing existing permission keys or order', () => {
    expect(LINKED_PERMISSION_GROUPS[0].options.map(([key]) => key)).toEqual(LINKED_BANK_REGISTRATION_PERMISSIONS);
    expect(LINKED_PERMISSION_GROUPS.flatMap(group => group.options.map(([key]) => key)).sort()).toEqual([...LINKED_PERMISSIONS].sort());
    expect(parseLinkedPermissions(['gain-create', 'expense-create', 'invalid', 'gain-create'])).toEqual(['expense-create', 'gain-create']);
    expect(parseLinkedPermissions(undefined)).toEqual([]);
  });
  it.each(LINKED_BANK_REGISTRATION_PERMISSIONS)('grants only %s to the authorizing bank owner', permission => {
    const scope = workspace([permission]);
    for (const flag of LINKED_BANK_REGISTRATION_PERMISSIONS) {
      expect(canUseRecordPermission(scope, 'me:bank', flag)).toBe(true);
      expect(canUseRecordPermission(scope, 'other:bank', flag)).toBe(flag === permission);
      expect(canUseRecordPermission(scope, 'third:bank', flag)).toBe(false);
      expect(canUseRecordPermission(workspace(), 'other:bank', flag)).toBe(false);
    }
    for (const flag of LINKED_PERMISSIONS.filter(value => value !== permission)) {
      expect(canUseRecordPermission(scope, 'other:bank', flag)).toBe(false);
    }
  });
  it('does not combine the identity of a bank and a mandatory template from different owners', () => {
    const scope = workspace(['gain-cycle-confirm']);
    const owner = resolveScopedRecord(scope, 'other:template').scope;
    expect(recordIdForOwner(scope, owner, 'other:bank')).toBe('bank');
    expect(() => recordIdForOwner(scope, owner, 'me:bank')).toThrow('context/record-owner-mismatch');
    expect(() => recordIdForOwner(scope, owner, 'third:bank')).toThrow('context/record-owner-mismatch');
  });
});
