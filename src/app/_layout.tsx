import React, { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { enableFreeze } from 'react-native-screens';
import { TransactionProvider } from '../providers/TransactionProvider';
import {
  AppPreferencesProvider,
  usePermissionPreferences,
  useThemeAndLanguage,
} from '../providers/AppPreferencesProvider';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ConsentSheet from '../components/common/ConsentSheet';
import AppLockGate from '../components/common/AppLockGate';
import AppToastHost from '../components/common/AppToastHost';
import { getAppPermissionStatus } from '../services/permissionsService';

enableFreeze(true);

function ThemeStatusBar() {
  const { isDark } = useThemeAndLanguage();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppPreferencesProvider>
        <RootContent />
      </AppPreferencesProvider>
    </SafeAreaProvider>
  );
}

function RootContent() {
  const { prefsHydrated } = usePermissionPreferences();
  const segments = useSegments();
  const router = useRouter();
  const [onboardingReady, setOnboardingReady] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const consentCheckedRef = useRef(false);

  useEffect(() => {
    let active = true;

    AsyncStorage.getItem('hisabbook.onboardingComplete').then(async value => {
      if (!active) return;
      const inOnboarding = segments[0] === 'onboarding';
      if (value !== 'true' && !inOnboarding) router.replace('/onboarding');
      if (value === 'true' && inOnboarding) router.replace('/(tabs)');
      setOnboardingReady(true);

      if (
        value === 'true' &&
        Platform.OS !== 'web' &&
        Constants.executionEnvironment !== 'storeClient' &&
        !consentCheckedRef.current
      ) {
        consentCheckedRef.current = true;
        const [consentStatus, perms] = await Promise.all([
          AsyncStorage.getItem('hisabbook.permissionConsentStatus'),
          getAppPermissionStatus(),
        ]);
        if (!active) return;

        const needsPermission =
          Platform.OS === 'android'
            ? !perms.smsGranted || !perms.notificationGranted
            : !perms.notificationGranted;

        if (consentStatus !== 'dismissed' && needsPermission) {
          setShowConsent(true);
        }
      }
    });

    return () => {
      active = false;
    };
  }, [segments, router]);

  if (!onboardingReady || !prefsHydrated) return null;
  return (
    <TransactionProvider>
      <ThemeStatusBar />
      <Stack screenOptions={{ headerShown: false }} />
      {showConsent && (
        <ConsentSheet visible onComplete={() => setShowConsent(false)} />
      )}
      <AppLockGate />
      <AppToastHost />
    </TransactionProvider>
  );
}
