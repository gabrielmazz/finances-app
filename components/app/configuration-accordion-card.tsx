import React from 'react';
import type { SvgProps } from 'react-native-svg';
import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { Text } from '@/components/ui/text';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';

const ILLUSTRATION_SIZE = 82;

type Props = {
  title: string;
  description: string;
  liveDescription?: boolean;
  Illustration: React.ComponentType<SvgProps>;
  children?: React.ReactNode;
  action?: React.ReactNode;
  testID?: string;
};

/** Common illustrated card for Settings accordions, including balance adjustment. */
export default function ConfigurationAccordionCard({ title, description, liveDescription, Illustration, children, action, testID }: Props) {
  return (
    <Box className={`${ui.cardBordered} px-4 py-4`} testID={testID}>
      <VStack className="gap-4">
        <HStack className="items-center gap-4">
          <Box
            className="shrink-0 items-center justify-center"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            testID={testID ? `${testID}-illustration` : undefined}
          >
            <Illustration width={ILLUSTRATION_SIZE} height={ILLUSTRATION_SIZE} className="opacity-90" />
          </Box>
          <VStack className="min-w-0 flex-1 gap-1">
            <Text className="text-base font-semibold">{title}</Text>
            <Text className={`${ui.helper} text-sm leading-5`} accessibilityLiveRegion={liveDescription ? 'polite' : undefined}>{description}</Text>
          </VStack>
        </HStack>
        {children}
        {action}
      </VStack>
    </Box>
  );
}
