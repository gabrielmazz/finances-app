import React from 'react';
import { ActivityIndicator } from 'react-native';
import { createProgress } from '@gluestack-ui/core/progress/creator';
import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { Text } from '@/components/ui/text';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';

type Props = { label: string; value?: number };
const Progress = createProgress({ Root: Box, FilledTrack: Box });

/** Percentages represent SDK-reported bytes or a verified completed download, not a timer. */
export function AppUpdateProgress({ label, value }: Props) {
  const known = typeof value === 'number' && Number.isFinite(value);
  const percent = known ? Math.round(Math.max(0, Math.min(1, value!)) * 100) : undefined;
  return (
    <VStack className="gap-2">
      <HStack className="items-center justify-between gap-2">
        <Text className={`text-xs font-semibold ${ui.body}`}>{label}</Text>
        {percent === undefined ? <ActivityIndicator size="small" accessibilityLabel={label} /> :
          <Text className={`text-sm font-bold ${ui.heading}`}>{percent}%</Text>}
      </HStack>
      {percent !== undefined ? <Progress value={percent} accessibilityLabel={label}
        className="h-2 w-full overflow-hidden rounded-full bg-background-100 dark:bg-background-200">
        <Progress.FilledTrack className="rounded-full bg-lumus-accent web:transition-colors" />
      </Progress> : <Box accessibilityRole="progressbar" accessibilityLabel={label} className="h-2 w-full overflow-hidden rounded-full bg-background-100 dark:bg-background-200">
        <Box className="h-full w-1/3 rounded-full bg-lumus-accent web:animate-pulse" />
      </Box>}
    </VStack>
  );
}
