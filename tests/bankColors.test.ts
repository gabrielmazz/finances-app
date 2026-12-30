import { BANK_ICON_OPTIONS, resolveBankIconSelection } from '../hooks/useBankIcons';

test('recognized institutions accept independent custom colors and preserve initials', () => {
  const defaultNubank = BANK_ICON_OPTIONS.find(option => option.key === 'nubank')!;
  expect(resolveBankIconSelection({ iconKey: 'nubank', name: 'Conta principal', colorHex: null })).toEqual(defaultNubank);
  const custom = resolveBankIconSelection({ iconKey: 'nubank', colorHex: '#2563EB' });
  expect(custom).toMatchObject({ key: 'nubank', shortLabel: 'NU', colorHex: '#2563EB', textColor: '#FFFFFF' });
  expect(resolveBankIconSelection({ iconKey: 'banco-do-brasil', colorHex: '#FACC15' })).toMatchObject({ shortLabel: 'BB', colorHex: '#FACC15', textColor: '#020617' });
  expect(resolveBankIconSelection({ iconKey: 'nubank', colorHex: 'invalid' })).toEqual(defaultNubank);
});

test('custom bank uses initials, color and readable contrast; no selection retains default', () => {
  expect(resolveBankIconSelection({ iconKey: 'outro-banco', name: 'Conta Principal', colorHex: '#FFD700' }))
    .toMatchObject({ shortLabel: 'CP', colorHex: '#FFD700', textColor: '#020617' });
  expect(resolveBankIconSelection({ iconKey: 'outro-banco', name: 'Conta Principal' }))
    .toMatchObject({ shortLabel: 'CP', colorHex: '#475569' });
});
