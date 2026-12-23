import { useCallback, useEffect, useRef, useState } from 'react';
import { readPasswordManagerPreference, writePasswordManagerPreference } from '@/utils/passwordManagerPreference';

export function usePasswordManagerPreference() {
	const [enabled, setEnabled] = useState(false);
	const changed = useRef(false);
	const pendingStorage = useRef<Promise<void>>(Promise.resolve());

	useEffect(() => {
		let active = true;
		void readPasswordManagerPreference().then(saved => {
			if (active && !changed.current) setEnabled(saved);
		});
		return () => { active = false; };
	}, []);

	const changeEnabled = useCallback((value: boolean) => {
		changed.current = true;
		setEnabled(value);
		pendingStorage.current = pendingStorage.current.then(() => writePasswordManagerPreference(value));
	}, []);

	return { enabled, changeEnabled };
}
