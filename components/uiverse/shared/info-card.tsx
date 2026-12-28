import React from 'react';
import { Text, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { cn } from '@/lib/utils';
import { Info } from 'lucide-react-native';

type InfoCardProps = {
	title: string;
	description: string;
	className?: string;
};

export default function InfoCard({ title, description, className }: InfoCardProps) {
	return (
		<View className={cn(ui.cardBordered, 'min-w-0 w-full flex-row items-start gap-2.5 rounded-control bg-transparent px-3 py-2.5', className)}>
			<Icon as={Info} size="sm" className="mt-0.5 h-4 w-4 flex-none text-sky-700 dark:text-sky-300" />
			<View className="min-w-0 flex-1 gap-0.5">
				<Text className={cn('text-xs font-semibold', ui.heading)}>{title}</Text>
				<Text className={cn('text-sm leading-5', ui.body)}>{description}</Text>
			</View>
		</View>
	);
}
