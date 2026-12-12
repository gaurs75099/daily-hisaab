import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';

export const isExpoGo = Constants.executionEnvironment === 'storeClient';

let notificationSetupPromise: Promise<void> | null = null;

const isAndroidApi33OrHigher = () =>
  Platform.OS === 'android' && Number(Platform.Version) >= 33;

export async function ensureNotificationSetup(): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo) return;
  if (notificationSetupPromise) {
    return notificationSetupPromise;
  }

  notificationSetupPromise = (async () => {
    try {
      const Notifications = await import('expo-notifications');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });

      if (Platform.OS === 'android') {
        try {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'Daily Hisaab Alerts',
            importance: Notifications.AndroidImportance.DEFAULT,
          });
        } catch {
          // Channel creation can fail on older OEM builds; do not block permissions.
        }
      }
    } catch {
      notificationSetupPromise = null;
    }
  })();

  return notificationSetupPromise;
}

export async function notificationPermissionStatus() {
  if (Platform.OS === 'web' || isExpoGo) return 'unavailable';

  if (isAndroidApi33OrHigher()) {
    try {
      const granted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return granted ? 'granted' : 'denied';
    } catch {
      // Fall back to expo-notifications check below.
    }
  }

  try {
    const Notifications = await import('expo-notifications');
    const result = await Notifications.getPermissionsAsync();
    return result.status;
  } catch {
    return 'denied';
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web' || isExpoGo) return false;

  try {
    await ensureNotificationSetup();

    if (isAndroidApi33OrHigher()) {
      const alreadyGranted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (alreadyGranted) return true;

      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }

    const Notifications = await import('expo-notifications');
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') return true;
    const result = await Notifications.requestPermissionsAsync();
    return result.status === 'granted';
  } catch {
    return false;
  }
}

export async function sendLocalNotification(title: string, body: string) {
  if (Platform.OS === 'web' || isExpoGo) return;
  const enabled = await AsyncStorage.getItem('hisabbook.notificationsEnabled');
  if (enabled === 'false') return;
  await ensureNotificationSetup();
  const Notifications = await import('expo-notifications');
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: null,
  });
}
