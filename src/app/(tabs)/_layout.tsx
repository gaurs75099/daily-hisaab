import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';
import { scaleFont } from '../../theme/colors';
import { translate } from '../../utils/translations';

const tabColor = (color: unknown, fallback: string) =>
  typeof color === 'string' ? color : fallback;

export default function TabsLayout() {
  const { themeColors, language, fontScale } = useThemeAndLanguage();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        lazy: true,
        animation: 'fade',
        sceneStyle: {
          backgroundColor: themeColors.bg,
        },
        tabBarActiveTintColor: themeColors.accent,
        tabBarInactiveTintColor: themeColors.muted,
        tabBarStyle: {
          backgroundColor: themeColors.tabBar,
          borderTopColor: themeColors.tabBarBorder,
          borderTopWidth: 1,
          height: 62 + insets.bottom,
          paddingTop: 8,
          paddingBottom: Math.max(8, insets.bottom),
        },
        tabBarLabelStyle: {
          fontSize: scaleFont(11, fontScale),
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: translate('home', language),
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="home"
              size={size}
              color={tabColor(color, themeColors.muted)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: translate('transactions', language),
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="receipt-outline"
              size={size}
              color={tabColor(color, themeColors.muted)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: translate('reports', language),
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="stats-chart"
              size={size}
              color={tabColor(color, themeColors.muted)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: translate('settings', language),
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="settings-outline"
              size={size}
              color={tabColor(color, themeColors.muted)}
            />
          ),
        }}
      />
    </Tabs>
  );
}
