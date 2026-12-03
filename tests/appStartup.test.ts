import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { AppBootstrapScreen, AppRouteError } from '../components/app/startup-status';
import { hide } from 'expo-splash-screen';

jest.mock('react-native', () => ({ ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', View: 'View' }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('expo-splash-screen', () => ({ hide: jest.fn() }));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test('shows a retry when startup cannot make progress and cleans up the timer', async () => {
	jest.useFakeTimers();
	const schedule = jest.spyOn(globalThis, 'setTimeout');
	const cancel = jest.spyOn(globalThis, 'clearTimeout');
	const renderer = createRoot({ textComponentTypes: ['Text'] });
	const retry = jest.fn();
	try {
		await act(() => renderer.render(React.createElement(AppBootstrapScreen, { retry })));
		expect(JSON.stringify(renderer.container.toJSON())).toContain('Iniciando Lumus Finanças');
		expect(renderer.container.queryAll(node => node.type === 'View')[0]?.props.onLayout).toBe(hide);
		await act(() => { jest.advanceTimersByTime(15_000); });
		const [button] = renderer.container.queryAll(node => node.type === 'Pressable');
		expect(button?.props.accessibilityRole).toBe('button');
		(button?.props.onPress as () => void)();
		expect(retry).toHaveBeenCalledTimes(1);
		const waitTimer = schedule.mock.results[schedule.mock.calls.findIndex(([, delay]) => delay === 15_000)].value;
		await act(() => renderer.unmount());
		expect(cancel).toHaveBeenCalledWith(waitTimer);
	} finally {
		schedule.mockRestore();
		cancel.mockRestore();
		jest.useRealTimers();
	}
});

test('the route recovery surface does not render technical error details', async () => {
	const renderer = createRoot({ textComponentTypes: ['Text'] });
	const error = new Error('private-detail');
	const retry = jest.fn(async () => {});
	await act(() => renderer.render(React.createElement(AppRouteError, { retry, error })));
	const surface = JSON.stringify(renderer.container.toJSON());
	expect(surface).toContain('Não foi possível abrir esta tela do Lumus.');
	expect(surface).not.toContain(error.message);
	await act(() => renderer.unmount());
});
