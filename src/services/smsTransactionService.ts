import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import Constants from 'expo-constants';
import { parseSmsTransaction, SmsTransactionSuggestion } from '../utils/smsParser';
import { showInfoToast } from '../utils/toast';

type SmsAndroidApi = {
  list: (
    filter: string,
    onFailure: (error: string) => void,
    onSuccess: (count: number, smsList: string) => void,
  ) => void;
};

type RawSmsMessage = {
  _id?: number | string;
  address?: string;
  body?: string;
  date?: number | string;
};

export class SmsPermissionDeniedError extends Error {
  readonly neverAskAgain: boolean;

  constructor(neverAskAgain: boolean) {
    super('SMS permission was not granted');
    this.name = 'SmsPermissionDeniedError';
    this.neverAskAgain = neverAskAgain;
  }
}

export async function smsScanningAvailable(): Promise<boolean> {
  return (
    Platform.OS === 'android' &&
    Constants.executionEnvironment !== 'storeClient'
  );
}

export async function hasSmsPermission(): Promise<boolean> {
  if (!(await smsScanningAvailable())) return false;
  try {
    return await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.READ_SMS,
    );
  } catch {
    return false;
  }
}

async function resolveSmsNativeModule(): Promise<SmsAndroidApi | null> {
  try {
    const mod = await import('react-native-get-sms-android');
    const candidate =
      (mod as unknown as { default?: SmsAndroidApi })?.default ??
      (mod as unknown as SmsAndroidApi) ??
      (NativeModules.Sms as SmsAndroidApi | undefined);
    if (candidate && typeof candidate.list === 'function') {
      return candidate;
    }
  } catch {
    // Fall back to NativeModules.Sms below.
  }

  const fallback = NativeModules.Sms as SmsAndroidApi | undefined;
  if (fallback && typeof fallback.list === 'function') {
    return fallback;
  }
  return null;
}

export async function scanSmsForTransactions(
  options: { requestPermission?: boolean; maxCount?: number } = {},
): Promise<SmsTransactionSuggestion[]> {
  if (Platform.OS !== 'android') {
    if (options.requestPermission !== false) {
      showInfoToast(
        'Not available on iPhone',
        'Apple does not allow apps to read the iPhone SMS inbox.',
      );
    }
    return [];
  }

  if (Constants.executionEnvironment === 'storeClient') {
    return [];
  }

  const alreadyGranted = await hasSmsPermission();

  if (!alreadyGranted) {
    if (options.requestPermission === false) return [];

    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.READ_SMS,
      {
        title: 'Read SMS for expense detection',
        message:
          'Daily Hisaab can scan bank and payment SMS on this device to suggest transactions. It processes messages locally and never uploads them.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not now',
      },
    );

    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new SmsPermissionDeniedError(
        granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
      );
    }
  }

  const smsApi = await resolveSmsNativeModule();
  if (!smsApi) {
    throw new Error(
      'SMS reader native module is unavailable. Please rebuild the Android app.',
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Reading SMS inbox timed out. Please try again.'));
    }, 20_000);

    const filter = JSON.stringify({
      box: 'inbox',
      sortOrder: 'date DESC',
      maxCount: options.maxCount ?? 500,
    });

    try {
      smsApi.list(
        filter,
        error => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          reject(new Error(error || 'Could not read SMS inbox'));
        },
        (_count, smsList) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          try {
            const messages = JSON.parse(smsList || '[]') as RawSmsMessage[];
            const suggestions = messages
              .map(message => {
                const numericDate = Number(message.date);
                const timestamp =
                  Number.isFinite(numericDate) && numericDate > 0
                    ? numericDate
                    : Date.now();
                const smsId = String(
                  message._id ?? `${timestamp}-${message.address ?? 'bank'}`,
                );
                return parseSmsTransaction(
                  smsId,
                  message.address || 'Bank',
                  message.body || '',
                  timestamp,
                );
              })
              .filter(
                (item): item is SmsTransactionSuggestion => item !== null,
              )
              .sort((a, b) => b.timestamp - a.timestamp);
            resolve(suggestions);
          } catch (error) {
            reject(error);
          }
        },
      );
    } catch (error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      reject(error);
    }
  });
}
