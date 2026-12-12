import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  ensureNotificationSetup,
  notificationPermissionStatus,
  requestNotificationPermission,
} from './notificationService';

export type PermissionKind = 'sms' | 'notifications' | 'camera' | 'photos';

export type AppPermissionStatus = {
  smsGranted: boolean;
  notificationGranted: boolean;
  cameraGranted: boolean;
  photosGranted: boolean;
  smsNeverAskAgain: boolean;
  notificationNeverAskAgain: boolean;
  cameraCanAskAgain: boolean;
  photosCanAskAgain: boolean;
};

const EMPTY_STATUS: AppPermissionStatus = {
  smsGranted: false,
  notificationGranted: false,
  cameraGranted: false,
  photosGranted: false,
  smsNeverAskAgain: false,
  notificationNeverAskAgain: false,
  cameraCanAskAgain: true,
  photosCanAskAgain: true,
};

export const isAndroidApi33OrHigher = () =>
  Platform.OS === 'android' && Number(Platform.Version) >= 33;

function getAndroidMediaPermission() {
  return isAndroidApi33OrHigher()
    ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
    : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
}

export function openAppPermissionSettings(): Promise<void> {
  return Linking.openSettings();
}

export async function getAppPermissionStatus(): Promise<AppPermissionStatus> {
  if (Platform.OS === 'web' || Constants.executionEnvironment === 'storeClient') {
    return EMPTY_STATUS;
  }

  if (Platform.OS === 'android') {
    const checkNotification = () =>
      isAndroidApi33OrHigher()
        ? PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          ).catch(async () => (await notificationPermissionStatus()) === 'granted')
        : notificationPermissionStatus()
            .then(status => status === 'granted')
            .catch(() => false);

    const [smsGranted, notificationGranted, cameraGranted, photosGranted] =
      await Promise.all([
        PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS).catch(
          () => false,
        ),
        checkNotification(),
        PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA).catch(
          () => false,
        ),
        PermissionsAndroid.check(getAndroidMediaPermission()).catch(() => false),
      ]);

    return {
      smsGranted,
      notificationGranted,
      cameraGranted,
      photosGranted,
      smsNeverAskAgain: false,
      notificationNeverAskAgain: false,
      cameraCanAskAgain: true,
      photosCanAskAgain: true,
    };
  }

  const [camRes, libRes, notifStatus] = await Promise.all([
    ImagePicker.getCameraPermissionsAsync().catch(() => null),
    ImagePicker.getMediaLibraryPermissionsAsync().catch(() => null),
    notificationPermissionStatus().catch(() => 'denied' as const),
  ]);

  const cameraGranted = Boolean(camRes?.granted);
  const cameraCanAskAgain = camRes?.canAskAgain ?? true;
  const photosGranted = Boolean(
    libRes?.granted || libRes?.accessPrivileges === 'limited',
  );
  const photosCanAskAgain = libRes?.canAskAgain ?? true;
  const notificationGranted = notifStatus === 'granted';

  return {
    smsGranted: false,
    notificationGranted,
    cameraGranted,
    photosGranted,
    smsNeverAskAgain: false,
    notificationNeverAskAgain: false,
    cameraCanAskAgain,
    photosCanAskAgain,
  };
}

export async function checkPermissionBeforeMedia(
  kind: 'camera' | 'photos',
): Promise<{ granted: boolean; enabledInApp: boolean; blocked: boolean }> {
  const prefKey =
    kind === 'camera' ? 'hisabbook.cameraEnabled' : 'hisabbook.photosEnabled';
  const prefValue = await AsyncStorage.getItem(prefKey);
  const enabledInApp = prefValue !== 'false';

  if (Platform.OS === 'web') {
    return { granted: true, enabledInApp, blocked: false };
  }

  if (Platform.OS === 'android') {
    const perm =
      kind === 'camera'
        ? PermissionsAndroid.PERMISSIONS.CAMERA
        : getAndroidMediaPermission();
    const granted = await PermissionsAndroid.check(perm).catch(() => false);
    return { granted, enabledInApp, blocked: false };
  }

  if (kind === 'camera') {
    const res = await ImagePicker.getCameraPermissionsAsync().catch(() => null);
    return {
      granted: Boolean(res?.granted),
      enabledInApp,
      blocked: Boolean(res && !res.granted && !res.canAskAgain),
    };
  }

  const res = await ImagePicker.getMediaLibraryPermissionsAsync().catch(() => null);
  const granted = Boolean(res?.granted || res?.accessPrivileges === 'limited');
  return {
    granted,
    enabledInApp,
    blocked: Boolean(res && !granted && !res.canAskAgain),
  };
}

export async function requestSinglePermission(
  kind: PermissionKind,
): Promise<{ granted: boolean; blocked: boolean }> {
  if (Platform.OS === 'web' || Constants.executionEnvironment === 'storeClient') {
    return { granted: false, blocked: false };
  }

  if (kind === 'camera') {
    if (Platform.OS === 'android') {
      const already = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      ).catch(() => false);
      if (already) return { granted: true, blocked: false };

      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      return {
        granted: result === PermissionsAndroid.RESULTS.GRANTED,
        blocked: result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      };
    }

    const current = await ImagePicker.getCameraPermissionsAsync();
    if (current.granted) return { granted: true, blocked: false };
    if (!current.canAskAgain) return { granted: false, blocked: true };
    const requested = await ImagePicker.requestCameraPermissionsAsync();
    return {
      granted: requested.granted,
      blocked: !requested.granted && !requested.canAskAgain,
    };
  }

  if (kind === 'photos') {
    if (Platform.OS === 'android') {
      const mediaPerm = getAndroidMediaPermission();
      const already = await PermissionsAndroid.check(mediaPerm).catch(() => false);
      if (already) return { granted: true, blocked: false };

      const result = await PermissionsAndroid.request(mediaPerm);
      return {
        granted: result === PermissionsAndroid.RESULTS.GRANTED,
        blocked: result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      };
    }

    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (current.granted || current.accessPrivileges === 'limited') {
      return { granted: true, blocked: false };
    }
    if (!current.canAskAgain) return { granted: false, blocked: true };
    const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
    const granted =
      requested.granted || requested.accessPrivileges === 'limited';
    return {
      granted,
      blocked: !granted && !requested.canAskAgain,
    };
  }

  if (kind === 'notifications') {
    if (Platform.OS === 'android' && isAndroidApi33OrHigher()) {
      const already = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      ).catch(() => false);
      if (already) {
        void ensureNotificationSetup().catch(() => {});
        return { granted: true, blocked: false };
      }

      void ensureNotificationSetup().catch(() => {});
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return {
        granted: result === PermissionsAndroid.RESULTS.GRANTED,
        blocked: result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      };
    }
    const granted = await requestNotificationPermission();
    return { granted, blocked: false };
  }

  if (Platform.OS !== 'android') {
    return { granted: false, blocked: false };
  }

  const alreadySms = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.READ_SMS,
  ).catch(() => false);
  if (alreadySms) return { granted: true, blocked: false };

  const smsResult = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    {
      title: 'Read SMS for expense detection',
      message:
        'Daily Hisaab scans bank and payment SMS locally on this device to suggest transactions and never uploads them.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    },
  );
  return {
    granted: smsResult === PermissionsAndroid.RESULTS.GRANTED,
    blocked: smsResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
  };
}

export async function requestAppPermissions(): Promise<AppPermissionStatus> {
  if (Platform.OS === 'web' || Constants.executionEnvironment === 'storeClient') {
    return EMPTY_STATUS;
  }

  if (Platform.OS === 'android') {
    await ensureNotificationSetup();

    if (isAndroidApi33OrHigher()) {
      try {
        const results = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.READ_SMS,
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        ]);

        const smsResult = results[PermissionsAndroid.PERMISSIONS.READ_SMS];
        const notifResult =
          results[PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS];
        const base = await getAppPermissionStatus();

        return {
          ...base,
          smsGranted: smsResult === PermissionsAndroid.RESULTS.GRANTED,
          notificationGranted:
            notifResult === PermissionsAndroid.RESULTS.GRANTED,
          smsNeverAskAgain:
            smsResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
          notificationNeverAskAgain:
            notifResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
        };
      } catch {
        return getAppPermissionStatus();
      }
    }

    let smsGranted = false;
    let smsNeverAskAgain = false;
    try {
      const res = await requestSinglePermission('sms');
      smsGranted = res.granted;
      smsNeverAskAgain = res.blocked;
    } catch {
      smsGranted = false;
    }

    let notificationGranted = false;
    try {
      notificationGranted = await requestNotificationPermission();
    } catch {
      notificationGranted = false;
    }

    const base = await getAppPermissionStatus();
    return {
      ...base,
      smsGranted,
      notificationGranted,
      smsNeverAskAgain,
      notificationNeverAskAgain: false,
    };
  }

  const notificationGranted = await requestNotificationPermission();
  const base = await getAppPermissionStatus();
  return {
    ...base,
    notificationGranted,
  };
}
