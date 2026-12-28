import { credentialAutofillHints } from '@/utils/credentialAutofillHints';

test('Android login uses native credential manager hints', () => {
	expect(credentialAutofillHints('android', 'login')).toEqual({
		email: { autoComplete: 'username', textContentType: undefined, importantForAutofill: 'yes' },
		password: { autoComplete: 'current-password', textContentType: undefined, importantForAutofill: 'yes' },
	});
});

test('iOS and Web use platform credential manager hints without an app preference', () => {
	expect(credentialAutofillHints('ios', 'login')).toEqual({
		email: { autoComplete: undefined, textContentType: 'username', importantForAutofill: undefined },
		password: { autoComplete: undefined, textContentType: 'password', importantForAutofill: undefined },
	});
	expect(credentialAutofillHints('web', 'login').password.autoComplete).toBe('current-password');
	expect(credentialAutofillHints('web', 'login').email.autoComplete).toBe('username');
	expect(credentialAutofillHints('web', 'register').password.autoComplete).toBe('new-password');
	expect(credentialAutofillHints('android', 'reset').email.autoComplete).toBe('email');
	expect(credentialAutofillHints('ios', 'reset').password.textContentType).toBe('none');
});
