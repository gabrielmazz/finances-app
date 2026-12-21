export type { HomeMandatoryItem } from '@/types/presentation/home-mandatory-schedule';

import { APP_ROUTE_PATHS, type AppRoutePath, type NavigationParams } from '@/utils/navigation';
import type { HomeMandatoryItem } from '@/types/presentation/home-mandatory-schedule';

export type HomeMandatoryRegistrationDestination = {
	pathname: AppRoutePath;
	params: NavigationParams;
};

export function getHomeMandatoryRegistrationDestination(
	item: HomeMandatoryItem,
): HomeMandatoryRegistrationDestination | null {
	if (item.status !== 'pending' || !item.canRegister || !item.registration) return null;

	const templateParams = {
		templateName: encodeURIComponent(item.name),
		templateValueInCents: String(item.valueInCents),
		templateAdjustableInstallment: item.canAdjustAmount ? '1' : undefined,
		templateTagId: item.registration.tagId,
		templateDueDay: String(item.registration.dueDay),
		templateUsesBusinessDays: item.registration.usesBusinessDays ? '1' : undefined,
		templateDescription: item.registration.description
			? encodeURIComponent(item.registration.description.replace(/[\r\n]+/g, ' '))
			: undefined,
	};

	if (item.type === 'expense') {
		return {
			pathname: APP_ROUTE_PATHS.addRegisterExpenses,
			params: {
				...templateParams,
				templateMandatoryExpenseId: item.id,
				templateMandatoryExpenseInstallmentsCount: '1',
			},
		};
	}

	return {
		pathname: APP_ROUTE_PATHS.addRegisterGain,
		params: {
			...templateParams,
			templateMandatoryGainId: item.id,
			templateMandatoryGainInstallmentsCount: '1',
		},
	};
}
