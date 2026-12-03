import type { CategoryAnalysisBankBreakdown, CategoryAnalysisData, CategoryAnalysisMonthBucket, CategoryAnalysisRecentMovement } from '../types/presentation/category-analysis';
import type { MovementRecord } from '../types/bankMovements';
import { CASH_HISTORY_ID, isIncomeOrExpenseTotal } from './movements';
import { sumCents } from './money';
import { buildCategoryAnalysisMonths, calculateCategoryAnalysisMetric, formatCategoryAnalysisDate, type CategoryAnalysisRange } from '../utils/categoryAnalysis';
import { toFinancialCivilDate } from '../utils/financialCivilDate';
import type { BankAccount } from './banks';

export function summarizeCategoryAnalysis(movements: MovementRecord[], banks: BankAccount[], range: CategoryAnalysisRange, generatedAt: Date): CategoryAnalysisData {
  const now = toFinancialCivilDate(generatedAt);
  const references = buildCategoryAnalysisMonths(range, now);
  const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
  const baselineMonthCount = references.filter(month => month.isComparisonMonth).length;
  const bankLookup = new Map(banks.map(bank => [bank.id, bank]));
  const categories = new Map<string, {
    name: string;
    rows: CategoryAnalysisRecentMovement[];
    usageType: MovementRecord['tagUsageType'];
    isMandatoryExpense: boolean;
    isMandatoryGain: boolean;
  }>();
  for (const movement of movements) {
    if (!movement.tagId || !movement.date || !isIncomeOrExpenseTotal(movement) || movement.type === 'sync') continue;
    const tag = categories.get(movement.tagId) ?? {
      name: movement.ownerName ? `${movement.tagName ?? 'Categoria indisponível'} · ${movement.ownerName}` : movement.tagName ?? 'Categoria indisponível',
      rows: [], usageType: movement.tagUsageType,
      isMandatoryExpense: movement.tagIsMandatoryExpense === true, isMandatoryGain: movement.tagIsMandatoryGain === true,
    };
    const bank = movement.bankId ? bankLookup.get(movement.bankId) : null;
    const name = movement.ownerName ? `${movement.name} · ${movement.ownerName}` : movement.name;
    tag.rows.push({
      id: movement.id, type: movement.type, name, date: movement.date, valueInCents: movement.valueInCents,
      bankId: movement.bankId ?? null,
      bankName: bank?.name ?? (movement.bankId ? 'Conta do extrato' : 'Dinheiro'),
      isCash: movement.bankId == null, explanation: movement.explanation ?? null,
    });
    categories.set(movement.tagId, tag);
  }

  const reportsByTagId: CategoryAnalysisData['reportsByTagId'] = {};
  const tags = [];
  for (const [id, tag] of categories) {
    const months: CategoryAnalysisMonthBucket[] = references.map(month => ({
      key: month.key, label: month.label, isCurrentMonth: month.isCurrentMonth, isComparisonMonth: month.isComparisonMonth,
      daysInMonth: month.daysInMonth, firstDay: month.startDate.getDate(), lastDay: month.endDate.getDate(),
      dailyMovementsByDay: {}, expenseInCents: 0, gainInCents: 0, expenseCount: 0, gainCount: 0,
    }));
    const breakdown = new Map<string, CategoryAnalysisBankBreakdown>();
    for (const row of tag.rows) {
      const date = row.date!;
      const referenceIndex = references.findIndex(month => month.startDate <= date && date <= month.endDate);
      if (referenceIndex < 0) continue;
      const month = months[referenceIndex], day = String(date.getDate());
      const daily = month.dailyMovementsByDay[day] ?? { expenseInCents: 0, gainInCents: 0 };
      const amount = row.type === 'expense' ? 'expenseInCents' : 'gainInCents';
      const count = row.type === 'expense' ? 'expenseCount' : 'gainCount';
      daily[amount] = sumCents([daily[amount], row.valueInCents]);
      month[amount] = sumCents([month[amount], row.valueInCents]);
      month[count]++;
      month.dailyMovementsByDay[day] = daily;
      if (!month.isCurrentMonth) continue;
      const bankId = row.bankId ?? CASH_HISTORY_ID;
      const bank = breakdown.get(bankId) ?? {
        id: bankId, name: row.bankName, colorHex: row.bankId ? bankLookup.get(row.bankId)?.colorHex ?? null : null,
        isCash: row.isCash, expenseInCents: 0, gainInCents: 0, movementCount: 0,
      };
      bank[amount] = sumCents([bank[amount], row.valueInCents]);
      bank.movementCount++;
      breakdown.set(bankId, bank);
    }
    const current = months.at(-1)!;
    reportsByTagId[id] = {
      tagId: id, tagName: tag.name, currentMonthLabel: monthLabel.format(now), months, baselineMonthCount,
      expense: calculateCategoryAnalysisMetric(months, tag.rows, 'expense', now.getDate()),
      gain: calculateCategoryAnalysisMetric(months, tag.rows, 'gain', now.getDate()),
      bankBreakdown: [...breakdown.values()], movements: tag.rows,
      historyPeriodLabel: `${formatCategoryAnalysisDate(range.startDate)} a ${formatCategoryAnalysisDate(range.endDate)}`,
      currentPeriodLabel: `Parcial até ${formatCategoryAnalysisDate(now)}`,
      comparisonLabel: baselineMonthCount ? `Média de ${baselineMonthCount} meses completos até o dia ${now.getDate()}.` : 'O período não contém meses completos para comparação.',
    };
    tags.push({
      id, name: tag.name, currentExpenseInCents: current.expenseInCents, currentGainInCents: current.gainInCents,
      usageType: tag.usageType ?? null, isMandatoryExpense: tag.isMandatoryExpense, isMandatoryGain: tag.isMandatoryGain,
      icon: null, movementCount: tag.rows.length,
    });
  }
  tags.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return { tags, reportsByTagId, defaultTagId: tags[0]?.id ?? null, generatedAt, baselineMonthCount };
}
