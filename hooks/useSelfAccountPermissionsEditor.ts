import { useRef, useState } from 'react';
import { errorMessage } from '@/application/errors';
import { SELF_ACCOUNT_PERMISSION_KEYS, type SelfAccountPermission } from '@/domain/linkedPermissions';
import { getFirebaseClient } from '@/firebase/client';
import { setSelfAccountPermissions, type SelfAccountPermissions } from '@/firebase/selfAccountPermissions';

export function useSelfAccountPermissionsEditor(
	uid: string,
	permissions: SelfAccountPermissions,
	loading: boolean,
) {
	const [baseline, setBaseline] = useState<{ uid: string; permissions: SelfAccountPermissions } | null>(null);
	const [draft, setDraft] = useState<SelfAccountPermissions>([]);
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const locked = useRef(false);

	function open() {
		if (loading || locked.current) return;
		const current = [...permissions];
		setBaseline({ uid, permissions: current });
		setDraft(current);
		setError(null);
		setSaved(false);
	}

	function close() {
		if (!locked.current) setBaseline(null);
	}

	function toggle(permission: SelfAccountPermission, enabled: boolean) {
		setDraft(current => {
			const next = enabled
				? current.includes(permission) ? current : [...current, permission]
				: current.filter(item => item !== permission);
			return SELF_ACCOUNT_PERMISSION_KEYS.filter(item => next.includes(item));
		});
	}

	async function save() {
		if (!baseline || baseline.uid !== uid || locked.current) return;
		locked.current = true;
		setSaving(true);
		setError(null);
		try {
			await setSelfAccountPermissions(getFirebaseClient(), uid, baseline.permissions, draft);
			setBaseline(null);
			setSaved(true);
		} catch (failure) {
			setError(errorMessage(failure));
		} finally {
			locked.current = false;
			setSaving(false);
		}
	}

	const currentBaseline = baseline?.uid === uid ? baseline.permissions : null;
	return {
		opened: currentBaseline !== null,
		open,
		close,
		draft,
		toggle,
		save,
		saving,
		saved,
		error,
		changed: currentBaseline !== null && currentBaseline.join() !== draft.join(),
	};
}
