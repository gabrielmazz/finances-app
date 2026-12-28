type AccessMode = 'login' | 'register' | 'reset';

export function credentialAutofillHints(platform: string, mode: AccessMode) {
	const emailHint = mode === 'login' ? 'username' : 'email';
	const passwordHint = mode === 'register' ? 'new-password' : mode === 'login' ? 'current-password' : 'off';
	const emailTextContentType = emailHint === 'username' ? 'username' : 'emailAddress';
	const passwordTextContentType = passwordHint === 'off' ? 'none' : passwordHint === 'new-password' ? 'newPassword' : 'password';

	return {
		email: {
			autoComplete: platform === 'ios' ? undefined : emailHint,
			textContentType: platform === 'ios' ? emailTextContentType : undefined,
			importantForAutofill: platform === 'android' ? 'yes' : undefined,
		},
		password: {
			autoComplete: platform === 'ios' ? undefined : passwordHint,
			textContentType: platform === 'ios' ? passwordTextContentType : undefined,
			importantForAutofill: platform === 'android' ? (passwordHint === 'off' ? 'no' : 'yes') : undefined,
		},
	} as const;
}
