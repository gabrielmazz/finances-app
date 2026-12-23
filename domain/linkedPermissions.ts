// Keep the wire order stable for existing relationship records and older clients.
const LINKED_PERMISSION_OPTIONS = [
  ['expense-create', 'Registrar gastos avulsos'],
  ['expense-manage', 'Editar e cancelar gastos avulsos'],
  ['expense-template-create', 'Cadastrar gastos obrigatórios'],
  ['expense-template-manage', 'Editar e arquivar gastos obrigatórios'],
  ['expense-cycle-confirm', 'Registrar pagamentos de gastos obrigatórios'],
  ['expense-cycle-adjust', 'Ajustar valor de pagamentos obrigatórios'],
  ['expense-cycle-reverse', 'Estornar pagamentos de gastos obrigatórios'],
  ['gain-create', 'Registrar ganhos avulsos'],
  ['gain-manage', 'Editar e cancelar ganhos avulsos'],
  ['gain-template-create', 'Cadastrar ganhos obrigatórios'],
  ['gain-template-manage', 'Editar e arquivar ganhos obrigatórios'],
  ['gain-cycle-confirm', 'Registrar recebimentos de ganhos obrigatórios'],
  ['gain-cycle-adjust', 'Ajustar valor de recebimentos obrigatórios'],
  ['gain-cycle-reverse', 'Estornar recebimentos de ganhos obrigatórios'],
  ['banks', 'Gerenciar contas bancárias'],
  ['categories', 'Cadastrar, editar e arquivar categorias'],
  ['transfers', 'Registrar e estornar transferências'],
  ['withdrawals', 'Registrar e estornar saques'],
  ['balance-adjustment', 'Registrar e reverter ajustes de saldo'],
  ['expense-reminder', 'Receber notificações dos meus gastos previstos'],
  ['gain-reminder', 'Receber notificações dos meus ganhos previstos'],
] as const;

export type LinkedPermission = (typeof LINKED_PERMISSION_OPTIONS)[number][0];
export const LINKED_PERMISSIONS = LINKED_PERMISSION_OPTIONS.map(([key]) => key);

export const LINKED_BANK_REGISTRATION_PERMISSIONS = [
  'expense-create', 'gain-create', 'expense-cycle-confirm', 'gain-cycle-confirm',
] as const satisfies readonly LinkedPermission[];

function permissionGroup(title: string, description: string, keys: readonly LinkedPermission[]) {
  return { title, description, options: keys.map(key => LINKED_PERMISSION_OPTIONS.find(([option]) => option === key)!) };
}

export const LINKED_PERMISSION_GROUPS = [
  permissionGroup('Lançamentos nas minhas contas', 'Permita que esta pessoa selecione suas contas bancárias para registrar cada tipo de lançamento. Não concede edição, estorno ou cadastro de compromissos.', LINKED_BANK_REGISTRATION_PERMISSIONS),
  permissionGroup('Edição de lançamentos', 'Controle alterações ou cancelamentos de lançamentos avulsos já registrados.', ['expense-manage', 'gain-manage']),
  permissionGroup('Cadastro de gastos obrigatórios', 'Controle os compromissos recorrentes, sem efetivar pagamentos.', ['expense-template-create', 'expense-template-manage']),
  permissionGroup('Cadastro de ganhos obrigatórios', 'Controle as receitas recorrentes, sem efetivar recebimentos.', ['gain-template-create', 'gain-template-manage']),
  permissionGroup('Ajustes e estornos obrigatórios', 'Controle correções de valores e estornos de pagamentos ou recebimentos.', ['expense-cycle-adjust', 'expense-cycle-reverse', 'gain-cycle-adjust', 'gain-cycle-reverse']),
  permissionGroup('Contas e categorias', 'Controle o cadastro e a manutenção das contas e categorias.', ['banks', 'categories']),
  permissionGroup('Operações bancárias', 'Controle movimentações entre contas e ajustes do saldo.', ['transfers', 'withdrawals', 'balance-adjustment']),
  permissionGroup('Notificações financeiras', 'Autorize esta pessoa a receber lembretes dos seus compromissos previstos. Não concede autorização para registrar, editar ou estornar lançamentos.', ['expense-reminder', 'gain-reminder']),
] as const;

export const SELF_ACCOUNT_PERMISSION_KEYS = ['balance-adjustment', 'expense-cycle-adjust', 'gain-cycle-adjust'] as const;
export type SelfAccountPermission = (typeof SELF_ACCOUNT_PERMISSION_KEYS)[number];
export const SELF_ACCOUNT_PERMISSION_OPTIONS = [
  ['balance-adjustment', 'Registrar e reverter ajustes de saldo'],
  ['expense-cycle-adjust', 'Ajustar valor de pagamentos obrigatórios'],
  ['gain-cycle-adjust', 'Ajustar valor de recebimentos obrigatórios'],
] as const satisfies readonly (readonly [SelfAccountPermission, string])[];
export const BALANCE_ADJUSTMENT_PERMISSION_HELP = 'Permite que esta pessoa ajuste o saldo das suas contas pessoais ativas com saldo confirmado. O ajuste muda o saldo no Lumus e fica registrado no extrato. Conceda somente a alguém de confiança; você pode revogar esta permissão.';
export const SELF_BALANCE_ADJUSTMENT_PERMISSION_HELP = 'Permite ajustar e reverter o saldo das suas contas pessoais ativas com saldo confirmado. O ajuste altera o saldo no Lumus e fica registrado no extrato. Você pode desativar esta permissão a qualquer momento.';
export const MANDATORY_AMOUNT_ADJUSTMENT_PERMISSION_HELP = 'Permite alterar o valor efetivo deste pagamento ou recebimento obrigatório sem mudar a previsão dos próximos ciclos. Também exige a permissão para registrar o ciclo. O recurso depende do suporte técnico na versão do app, no recibo e nas Rules publicadas.';
export const LINKED_PERMISSION_HELP: Partial<Record<LinkedPermission, string>> = {
  'balance-adjustment': BALANCE_ADJUSTMENT_PERMISSION_HELP,
  'expense-cycle-adjust': MANDATORY_AMOUNT_ADJUSTMENT_PERMISSION_HELP,
  'gain-cycle-adjust': MANDATORY_AMOUNT_ADJUSTMENT_PERMISSION_HELP,
};
export const SELF_ACCOUNT_PERMISSION_HELP: Record<SelfAccountPermission, string> = {
  'balance-adjustment': SELF_BALANCE_ADJUSTMENT_PERMISSION_HELP,
  'expense-cycle-adjust': MANDATORY_AMOUNT_ADJUSTMENT_PERMISSION_HELP,
  'gain-cycle-adjust': MANDATORY_AMOUNT_ADJUSTMENT_PERMISSION_HELP,
};

export function parseLinkedPermissions(value: unknown): LinkedPermission[] {
  return Array.isArray(value) ? LINKED_PERMISSIONS.filter(permission => value.includes(permission)) : [];
}
