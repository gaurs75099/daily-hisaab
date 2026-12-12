import React from 'react';
import { Tabs } from 'expo-router';
import CurvedTabBar from '../../components/common/CurvedTabBar';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';
import { translate } from '../../utils/translations';

export default function TabsLayout() {
  const { themeColors, language } = useThemeAndLanguage();

  return (
    <Tabs
      tabBar={props => <CurvedTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: true,
        animation: 'fade',
        sceneStyle: {
          backgroundColor: themeColors.bg,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: translate('home', language),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: translate('transactions', language),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: translate('reports', language),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: translate('settings', language),
        }}
      />
    </Tabs>
  );
}
