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

const SMS_PAGE_SIZE = 500;
const SMS_HISTORY_DAYS = 730;
const SMS_MAX_PAGES = 40;
const PAGE_TIMEOUT_MS = 20_000;
const MS_PER_DAY = 86_400_000;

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
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-get-sms-android') as
      | { default?: SmsAndroidApi }
      | SmsAndroidApi;
    const candidate =
      (mod as { default?: SmsAndroidApi })?.default ?? (mod as SmsAndroidApi);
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

function listSmsPage(
  smsApi: SmsAndroidApi,
  params: { minDate: number; maxDate?: number; maxCount: number },
): Promise<RawSmsMessage[]> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Reading SMS inbox timed out. Please try again.'));
    }, PAGE_TIMEOUT_MS);

    const filter = JSON.stringify({
      box: 'inbox',
      sortOrder: 'date DESC',
      maxCount: params.maxCount,
      minDate: params.minDate,
      ...(params.maxDate !== undefined ? { maxDate: params.maxDate } : {}),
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
            resolve(Array.isArray(messages) ? messages : []);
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

export async function scanSmsForTransactions(
  options: { requestPermission?: boolean; minDate?: number } = {},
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

  const floor = options.minDate ?? Date.now() - SMS_HISTORY_DAYS * MS_PER_DAY;
  let cursor: number | undefined;
  const seen = new Set<string>();
  const allMessages: RawSmsMessage[] = [];

  for (let page = 0; page < SMS_MAX_PAGES; page += 1) {
    const batch = await listSmsPage(smsApi, {
      minDate: floor,
      maxDate: cursor,
      maxCount: SMS_PAGE_SIZE,
    });

    for (const message of batch) {
      const msgKey = String(
        message._id ?? `${message.date ?? '0'}-${message.address ?? 'bank'}`,
      );
      if (!seen.has(msgKey)) {
        seen.add(msgKey);
        allMessages.push(message);
      }
    }

    if (batch.length < SMS_PAGE_SIZE) {
      break;
    }

    const numericDates = batch
      .map(message => Number(message.date))
      .filter(value => Number.isFinite(value) && value > 0);
    const oldest =
      numericDates.length > 0 ? Math.min(...numericDates) : Number.NaN;

    if (
      !Number.isFinite(oldest) ||
      oldest <= floor ||
      (cursor !== undefined && oldest >= cursor)
    ) {
      break;
    }

    cursor = oldest - 1;
    // Yield briefly between pages so the JS thread stays responsive.
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  return allMessages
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
    .filter((item): item is SmsTransactionSuggestion => item !== null)
    .sort((a, b) => b.timestamp - a.timestamp);
}
