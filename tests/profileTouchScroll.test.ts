import fs from 'node:fs';

test('mobile profile keeps a single native scroll surface without a competing touch responder', () => {
	const screen = fs.readFileSync('screens/mobile/PerfilPersonScreen.tsx', 'utf8');
	expect(screen).not.toMatch(/<ScreenDismissKeyboard|<TouchableWithoutFeedback/);
	expect(screen).toContain('<ScrollView ref={keyboard.scrollViewRef} className="flex-1" scrollEnabled');
	expect(screen).toContain('keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"');
	expect(screen).toContain('<View pointerEvents="none" className="absolute left-0 right-0 top-0');
});
