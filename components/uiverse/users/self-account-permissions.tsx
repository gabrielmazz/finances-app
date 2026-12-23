import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ButtonText } from '@/components/ui/button';
import { Checkbox, CheckboxIcon, CheckboxIndicator, CheckboxLabel } from '@/components/ui/checkbox';
import { Drawer, DrawerBackdrop, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader } from '@/components/ui/drawer';
import { CheckIcon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import FormInfoPopover from '@/components/uiverse/shared/form-info-popover';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { SELF_ACCOUNT_PERMISSION_HELP, SELF_ACCOUNT_PERMISSION_OPTIONS } from '@/domain/linkedPermissions';
import { useSelfAccountPermissionsEditor } from '@/hooks/useSelfAccountPermissionsEditor';
import { useSession } from '@/hooks/useSession';
import { cn } from '@/lib/utils';

export default function SelfAccountPermissions() {
	const session = useSession();
	const uid = session.user?.uid ?? '';
	const editor = useSelfAccountPermissionsEditor(uid, session.selfPermissions, session.selfPermissionsLoading);
	return <View className="gap-2">
		<View className="flex-row items-center justify-between gap-3">
			<View className="min-w-0 flex-1">
				<Text className={ui.body}>Conta principal</Text>
				<Text className={ui.helper} accessibilityLiveRegion="polite">
					{session.selfPermissionsLoading ? 'Carregando permissões…' : session.selfPermissionsError ? 'Permissões indisponíveis.'
						: session.selfPermissions.length === 1 ? '1 permissão especial habilitada.'
							: session.selfPermissions.length ? `${session.selfPermissions.length} permissões especiais habilitadas.` : 'Nenhuma permissão especial habilitada.'}
				</Text>
			</View>
			<Button variant="outline" onPress={editor.open} isDisabled={!uid || session.selfPermissionsLoading || Boolean(session.selfPermissionsError)}
				accessibilityLabel="Permissões da conta principal" className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12 shrink-0')}>
				<ButtonText className={ui.body}>{session.selfPermissionsLoading ? 'Carregando…' : 'Permissões'}</ButtonText>
			</Button>
		</View>
		{editor.saved && <Text className={ui.successText} accessibilityLiveRegion="polite">Permissões salvas.</Text>}
		{session.selfPermissionsError && <View className="gap-2">
			<Text accessibilityRole="alert" className={ui.errorText}>Não foi possível carregar as permissões da conta.</Text>
			<Button variant="outline" onPress={session.reloadSelfPermissions} className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12 self-start')}>
				<ButtonText className={ui.body}>Tentar novamente</ButtonText>
			</Button>
		</View>}
		<Drawer isOpen={editor.opened} onClose={editor.close} anchor="bottom" size="lg">
			<DrawerBackdrop />
			<DrawerContent className={cn(ui.surfaceFill, 'rounded-t-2xl p-0')} accessibilityLabel="Permissões da conta principal">
				<SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 gap-3 p-4">
					<DrawerHeader>
						<Text accessibilityRole="header" className={cn(ui.body, 'text-lg font-bold')}>Permissões da conta principal</Text>
					</DrawerHeader>
					<Text className={ui.helper}>Ative os recursos especiais que você quer usar na sua conta.</Text>
					<DrawerBody className="my-0 flex-1 shrink">
						<View className={cn(ui.card, 'mb-3 p-3')}>
							<View className="mb-1 min-w-0 flex-row items-center gap-1">
								<Text accessibilityRole="header" className={cn(ui.body, 'shrink font-bold')}>Permissões especiais</Text>
								<FormInfoPopover accessibilityLabel="Informações sobre permissões especiais"
									content="Controle operações especiais na sua própria conta. Você pode ativar ou desativar cada recurso individualmente." textClassName={ui.body} />
							</View>
							{SELF_ACCOUNT_PERMISSION_OPTIONS.map(([key, label]) => <View key={key} className="min-w-0 flex-row items-center gap-1">
								<Checkbox value={key} isChecked={editor.draft.includes(key)} isDisabled={editor.saving}
									onChange={checked => editor.toggle(key, checked)} accessibilityLabel={label} className="min-h-12 min-w-0 shrink py-2">
									<CheckboxIndicator className="shrink-0"><CheckboxIcon as={CheckIcon} /></CheckboxIndicator>
									<CheckboxLabel className={cn(ui.body, 'shrink')}>{label}</CheckboxLabel>
								</Checkbox>
								<FormInfoPopover accessibilityLabel={`Informações sobre ${label.toLowerCase()}`}
									content={SELF_ACCOUNT_PERMISSION_HELP[key]} textClassName={ui.body} />
							</View>)}
						</View>
					</DrawerBody>
					{editor.error && <Text accessibilityRole="alert" className={ui.errorText}>{editor.error}</Text>}
					<DrawerFooter className="flex-wrap gap-2">
						<Button variant="outline" onPress={editor.close} isDisabled={editor.saving} className={ui.secondaryButton}>
							<ButtonText className={ui.body}>Fechar</ButtonText>
						</Button>
						<Button onPress={() => void editor.save()} isDisabled={editor.saving || !editor.changed} className={ui.primaryButton}>
							<ButtonText className={ui.primaryButtonText}>{editor.saving ? 'Salvando…' : 'Salvar permissões'}</ButtonText>
						</Button>
					</DrawerFooter>
				</SafeAreaView>
			</DrawerContent>
		</Drawer>
	</View>;
}
