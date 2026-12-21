import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ButtonText } from '@/components/ui/button';
import { Checkbox, CheckboxIcon, CheckboxIndicator, CheckboxLabel } from '@/components/ui/checkbox';
import { Drawer, DrawerBackdrop, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader } from '@/components/ui/drawer';
import { CheckIcon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import FormInfoPopover from '@/components/uiverse/shared/form-info-popover';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { SELF_BALANCE_ADJUSTMENT_PERMISSION_HELP } from '@/domain/linkedPermissions';
import { useSelfAccountPermissionsEditor } from '@/hooks/useSelfAccountPermissionsEditor';
import { useSession } from '@/hooks/useSession';
import { cn } from '@/lib/utils';

export default function SelfAccountPermissions() {
	const session = useSession();
	const uid = session.user?.uid ?? '';
	const editor = useSelfAccountPermissionsEditor(uid, session.selfPermissions, session.selfPermissionsLoading);
	const enabled = editor.draft.includes('balance-adjustment');

	return <View className="gap-2">
		<View className="flex-row items-center justify-between gap-3">
			<View className="min-w-0 flex-1">
				<Text className={ui.body}>Conta principal</Text>
				<Text className={ui.helper} accessibilityLiveRegion="polite">
					{session.selfPermissionsLoading ? 'Carregando permissões…' : session.selfPermissionsError ? 'Permissões indisponíveis.'
						: session.selfPermissions.includes('balance-adjustment') ? 'Ajuste de saldo habilitado.' : 'Ajuste de saldo desativado.'}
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
						<Text accessibilityRole="header" className={cn(ui.body, 'font-bold')}>Contas e categorias</Text>
						<View className="min-w-0 flex-row items-center gap-1">
							<Checkbox value="balance-adjustment" isChecked={enabled} isDisabled={editor.saving}
								onChange={checked => editor.toggle(checked)} accessibilityLabel="Registrar e reverter ajustes de saldo" className="min-h-12 min-w-0 py-2">
								<CheckboxIndicator className="shrink-0"><CheckboxIcon as={CheckIcon} /></CheckboxIndicator>
								<CheckboxLabel className={cn(ui.body, 'max-w-[230px]')}>Registrar e reverter ajustes de saldo</CheckboxLabel>
							</Checkbox>
							<FormInfoPopover accessibilityLabel="Informações sobre ajuste de saldo da conta principal"
								content={SELF_BALANCE_ADJUSTMENT_PERMISSION_HELP} textClassName={ui.body} />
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
