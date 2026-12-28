import { isRebuiltRoute } from '@/utils/availableRoutes';

describe('route availability', () => {
	it('enables the financial forecast after its data flow has been restored', () => {
		expect(isRebuiltRoute('financialForecast')).toBe(true);
	});
});
