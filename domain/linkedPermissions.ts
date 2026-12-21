export const LINKED_PERMISSION_GROUPS = [
  { title: 'Gastos', options: [
    ['expense-create', 'Registrar gastos avulsos'],
    ['expense-manage', 'Editar e cancelar gastos avulsos'],
    ['expense-template-create', 'Cadastrar gastos obrigatórios'],
    ['expense-template-manage', 'Editar e arquivar gastos obrigatórios'],
    ['expense-cycle-confirm', 'Registrar pagamentos de gastos obrigatórios'],
    ['expense-cycle-reverse', 'Estornar pagamentos de gastos obrigatórios'],
  ] },
  { title: 'Ganhos', options: [
    ['gain-create', 'Registrar ganhos avulsos'],
    ['gain-manage', 'Editar e cancelar ganhos avulsos'],
    ['gain-template-create', 'Cadastrar ganhos obrigatórios'],
    ['gain-template-manage', 'Editar e arquivar ganhos obrigatórios'],
    ['gain-cycle-confirm', 'Registrar recebimentos de ganhos obrigatórios'],
    ['gain-cycle-reverse', 'Estornar recebimentos de ganhos obrigatórios'],
  ] },
  { title: 'Contas e categorias', options: [
    ['banks', 'Gerenciar contas bancárias'],
    ['categories', 'Cadastrar, editar e arquivar categorias'],
    ['transfers', 'Registrar e estornar transferências'],
    ['withdrawals', 'Registrar e estornar saques'],
    ['balance-adjustment', 'Registrar e reverter ajustes de saldo'],
  ] },
] as const;

export type LinkedPermission = (typeof LINKED_PERMISSION_GROUPS)[number]['options'][number][0];
export const LINKED_PERMISSIONS = LINKED_PERMISSION_GROUPS.flatMap(group => [...group.options]).map(([key]) => key);
export const BALANCE_ADJUSTMENT_PERMISSION_HELP = 'Permite que esta pessoa ajuste o saldo das suas contas pessoais ativas com saldo confirmado. O ajuste muda o saldo no Lumus e fica registrado no extrato. Conceda somente a alguém de confiança; você pode revogar esta permissão.';
export const SELF_BALANCE_ADJUSTMENT_PERMISSION_HELP = 'Permite ajustar e reverter o saldo das suas contas pessoais ativas com saldo confirmado. O ajuste altera o saldo no Lumus e fica registrado no extrato. Você pode desativar esta permissão a qualquer momento.';

export function parseLinkedPermissions(value: unknown): LinkedPermission[] {
  return Array.isArray(value) ? LINKED_PERMISSIONS.filter(permission => value.includes(permission)) : [];
}
