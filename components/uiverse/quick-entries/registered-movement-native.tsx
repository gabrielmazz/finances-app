import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Text as LumusText } from '@/components/ui/text';
import { CalendarDaysIcon, ChevronDownIcon, ChevronUpIcon, Icon } from '@/components/ui/icon';
import { TagIcon, type TagIconSelection } from '@/hooks/useTagIcons';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { NATIVE_MOVEMENT_ACTION_STYLE, NATIVE_MOVEMENT_GRADIENT_STYLES } from '@/design-system/native-styles';
import { WEB_DASHBOARD_CLASS_NAMES as movementUi } from '@/design-system/web-dashboard';
import { cn } from '@/lib/utils';

/** The native gradient does not resolve NativeWind className. Apply the same
 * radius, dimensions and padding as the BankMovementsScreen directly. */
export function RegisteredNativeGradient({ variant, colors, children }: {
  variant: 'icon' | 'detail';
  colors: readonly [string, string];
  children: React.ReactNode;
}) {
  return <LinearGradient testID={`registered-native-${variant}`} colors={colors}
    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={NATIVE_MOVEMENT_GRADIENT_STYLES[variant]}>
    {children}
  </LinearGradient>;
}

export function useCompactRegisteredMovement() {
  const { width, fontScale } = useWindowDimensions();
  return width < 375 || fontScale > 1.2;
}

export function RegisteredNativeTimelineItem({ title, subtitle, amount, date, icon, colors, dotClassName, lineClassName, amountClassName,
  expanded, last, onToggle, children }: {
  title: string; subtitle: string; amount: string; date: string; icon: TagIconSelection;
  colors: readonly [string, string]; dotClassName: string; lineClassName: string;
  amountClassName: string; expanded: boolean; last: boolean; onToggle: () => void; children?: React.ReactNode;
}) {
  const compact = useCompactRegisteredMovement() || amount.length > 17;
  return (
    <View className="w-full flex-row">
      <View className="w-6 items-center pt-1.5">
        <View className={cn('h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-950', dotClassName)} />
        {!last && <View className={cn('my-0.5 w-0.75 flex-1 rounded-full', lineClassName)} />}
      </View>
      <View className="min-w-0 flex-1 pb-3.5">
        <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? 'Recolher' : 'Expandir'} detalhes de ${title}`}
          accessibilityState={{ expanded }} onPress={onToggle}
          testID="registered-native-movement-header"
          className={cn('min-h-touch w-full rounded-control py-1', compact ? 'gap-2' : 'flex-row items-center gap-3')}>
          <View className={cn('min-w-0 flex-row items-center gap-3', compact ? 'w-full' : 'flex-1')}>
            <RegisteredNativeGradient variant="icon" colors={colors}><TagIcon {...icon} size={18} color="white" /></RegisteredNativeGradient>
            <View className="min-w-0 flex-1">
              <Text numberOfLines={2} className={cn(movementUi.movementName, ui.heading)}>{title}</Text>
              <Text numberOfLines={2} className={cn('mt-0.5 text-xs leading-5', ui.helper)}>{subtitle}</Text>
            </View>
          </View>
          <View className={cn('flex-row items-center gap-2', compact ? 'self-end' : 'shrink-0')}>
            <View className="items-end">
              {!!amount && <Text className={cn(movementUi.amount, 'tabular-nums', amountClassName)}>{amount}</Text>}
              <View className="mt-1 flex-row items-center gap-1">
                <Icon as={CalendarDaysIcon} size="xs" className="text-slate-400 dark:text-slate-500" />
                <Text className={cn(movementUi.dateText, ui.helper)}>{date}</Text>
              </View>
            </View>
            <Icon as={expanded ? ChevronUpIcon : ChevronDownIcon} size="sm" className="text-slate-500 dark:text-slate-400" />
          </View>
        </Pressable>
        {expanded && children}
      </View>
    </View>
  );
}

/** The same inline text/icon treatment used in the native BankMovementsScreen. */
export function RegisteredNativeMovementAction({ icon, label, accessibilityLabel, disabled, onPress }: {
  icon: React.ComponentProps<typeof Icon>['as']; label: string; accessibilityLabel: string;
  disabled: boolean; onPress: () => void;
}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled }} activeOpacity={0.85} disabled={disabled} onPress={onPress}
    className={disabled ? 'opacity-50' : undefined} style={NATIVE_MOVEMENT_ACTION_STYLE}>
    <Icon as={icon} size="sm" className="text-white" />
    <LumusText size="xs" className="font-semibold text-white">{label}</LumusText>
  </TouchableOpacity>;
}
