import React from 'react';
import { Pressable } from 'react-native';

import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { ChevronDownIcon, ChevronUpIcon, Icon } from '@/components/ui/icon';
import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';
import { WEB_DASHBOARD_CLASS_NAMES } from '@/design-system/web-dashboard';

type HomeAccordionHeaderProps = {
	title: string;
	expanded: boolean;
	onPress: () => void;
	infoTip: React.ReactNode;
};

export default function HomeAccordionHeader({ title, expanded, onPress, infoTip }: HomeAccordionHeaderProps) {
	return (
		<HStack className="min-h-touch w-full flex-row items-center gap-1.25">
			<Pressable
				className="min-h-touch flex-1 flex-row items-center justify-between gap-3 rounded-control pl-0 pr-2 web:outline-none web:focus-visible:ring-2 web:focus-visible:ring-lumus-focus"
				accessibilityRole="button"
				accessibilityLabel={title}
				accessibilityState={{ expanded }}
				onPress={onPress}
			>
				<Heading className={WEB_DASHBOARD_CLASS_NAMES.sectionHeadingText} size="lg">
					{title}
				</Heading>
				<Icon
					as={expanded ? ChevronUpIcon : ChevronDownIcon}
					size="sm"
					className={LUMUS_CLASS_NAMES.helper}
				/>
			</Pressable>
			{infoTip}
		</HStack>
	);
}
