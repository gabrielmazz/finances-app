import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';
import { WEB_DASHBOARD_CLASS_NAMES as movementUi } from '@/design-system/web-dashboard';

export default function RegisteredMovementDetailCard({ colors, children }: {
  colors: readonly [string, string, string];
  children: React.ReactNode;
}) {
  const gradientColors = [colors[0], colors[2]] as const;
  return (
    <LinearGradient colors={gradientColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} className={`${movementUi.movementDetail} mr-4`}>
      <View className={movementUi.movementDetailContent}>{children}</View>
    </LinearGradient>
  );
}
