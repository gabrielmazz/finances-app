import { Checkbox, Drawer, MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import FormInfoPopover from '@/components/uiverse/shared/form-info-popover';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { SELF_ACCOUNT_PERMISSION_HELP, SELF_ACCOUNT_PERMISSION_OPTIONS } from '@/domain/linkedPermissions';
import { useSelfAccountPermissionsEditor } from '@/hooks/useSelfAccountPermissionsEditor';
import { useSession } from '@/hooks/useSession';
import { cn } from '@/lib/utils';

export default function SelfAccountPermissions() {
	const session = useSession();
	const uid = session.user?.uid ?? '';
	const editor = useSelfAccountPermissionsEditor(uid, session.selfPermissions, session.selfPermissionsLoading);
	const { themeMode } = useAppTheme();
	return <div className="grid gap-2">
		<div className="flex min-w-0 items-center justify-between gap-3">
			<div className="min-w-0 flex-1">
				<p className={ui.body}>Conta principal</p>
				<p aria-live="polite" className={ui.helper}>
					{session.selfPermissionsLoading ? 'Carregando permissões…' : session.selfPermissionsError ? 'Permissões indisponíveis.'
						: session.selfPermissions.length === 1 ? '1 permissão especial habilitada.'
							: session.selfPermissions.length ? `${session.selfPermissions.length} permissões especiais habilitadas.` : 'Nenhuma permissão especial habilitada.'}
				</p>
			</div>
			<button type="button" onClick={editor.open} disabled={!uid || session.selfPermissionsLoading || Boolean(session.selfPermissionsError)}
				aria-label="Permissões da conta principal" className={cn(ui.secondaryButton, ui.focusRing, ui.body, 'min-h-12 shrink-0 px-4 disabled:opacity-50')}>
				{session.selfPermissionsLoading ? 'Carregando…' : 'Permissões'}
			</button>
		</div>
		{editor.saved && <p role="status" className={ui.successText}>Permissões salvas.</p>}
		{session.selfPermissionsError && <div className="grid justify-items-start gap-2">
			<p role="alert" className={ui.errorText}>Não foi possível carregar as permissões da conta.</p>
			<button type="button" onClick={session.reloadSelfPermissions} className={cn(ui.secondaryButton, ui.focusRing, ui.body, 'min-h-12 px-4')}>Tentar novamente</button>
		</div>}
		<MantineProvider forceColorScheme={themeMode}>
			<Drawer position="right" offset={8} radius="md" size="md" opened={editor.opened} onClose={editor.close}
				closeButtonProps={{ 'aria-label': 'Fechar permissões', disabled: editor.saving }}
				title="Permissões da conta principal" classNames={{ title: cn(ui.body, 'font-bold'), content: ui.surfaceFill, header: ui.surfaceFill }}>
				<div className="grid gap-4">
					<p className={ui.helper}>Ative os recursos especiais que você quer usar na sua conta.</p>
					<fieldset aria-labelledby="self-permission-section-title" className={cn(ui.card, 'grid min-w-0 gap-1 p-3')}>
						<div className="flex min-w-0 items-center gap-1">
							<h3 id="self-permission-section-title" className={cn(ui.body, 'min-w-0 font-bold')}>Permissões especiais</h3>
							<FormInfoPopover accessibilityLabel="Informações sobre permissões especiais"
								content="Controle operações especiais na sua própria conta. Você pode ativar ou desativar cada recurso individualmente." textClassName={ui.body} />
						</div>
						{SELF_ACCOUNT_PERMISSION_OPTIONS.map(([key, label]) => <div key={key} className="inline-flex max-w-full items-center gap-1">
							<Checkbox color="yellow" label={label} checked={editor.draft.includes(key)} disabled={editor.saving}
								onChange={event => editor.toggle(key, event.currentTarget.checked)} className="w-fit min-w-0 max-w-full"
								classNames={{ body: 'min-h-12 min-w-0 items-center', label: cn(ui.body, 'max-w-[280px] py-2'), input: ui.focusRing }} />
							<FormInfoPopover accessibilityLabel={`Informações sobre ${label.toLowerCase()}`}
								content={SELF_ACCOUNT_PERMISSION_HELP[key]} textClassName={ui.body} />
						</div>)}
					</fieldset>
					{editor.error && <p role="alert" className={ui.errorText}>{editor.error}</p>}
					<div className={cn(ui.surfaceFill, 'sticky bottom-0 flex flex-wrap justify-end gap-2 py-2')}>
						<button type="button" onClick={editor.close} disabled={editor.saving}
							className={cn(ui.secondaryButton, ui.focusRing, ui.body, 'min-h-12 px-4 disabled:opacity-50')}>Fechar</button>
						<button type="button" onClick={() => void editor.save()} disabled={editor.saving || !editor.changed}
							className={cn(ui.primaryButton, ui.primaryButtonText, ui.focusRing, 'min-h-12 px-4 disabled:opacity-50')}>
							{editor.saving ? 'Salvando…' : 'Salvar permissões'}
						</button>
					</div>
				</div>
			</Drawer>
		</MantineProvider>
	</div>;
}
