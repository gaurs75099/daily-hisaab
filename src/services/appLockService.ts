import type { AuthenticationType } from 'expo-local-authentication';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PIN_SECURE_KEY = 'daily_hisaab_pin_hash';
const PIN_FALLBACK_KEY = 'hisabbook.pinHashFallback';
const PIN_SALT = 'daily-hisaab::pin-v1::offline';

type SecureStoreModule = typeof import('expo-secure-store');
type LocalAuthModule = typeof import('expo-local-authentication');

function getSecureStoreModule(): SecureStoreModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as SecureStoreModule;
  } catch {
    return null;
  }
}

function getLocalAuthModule(): LocalAuthModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-local-authentication') as LocalAuthModule;
  } catch {
    return null;
  }
}

export type BiometricInfo = {
  available: boolean;
  enrolled: boolean;
  label: string;
  nativeLinked: boolean;
};

export function hashPin(pin: string): string {
  const input = `${PIN_SALT}:${pin}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x15051505;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (Math.imul(h2, 33) ^ (code + i)) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}

async function readSecureHash(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    try {
      const SecureStore = getSecureStoreModule();
      if (SecureStore && typeof SecureStore.getItemAsync === 'function') {
        const value = await SecureStore.getItemAsync(PIN_SECURE_KEY);
        if (value) return value;
      }
    } catch {
      // Fall back to AsyncStorage when native SecureStore is not yet linked.
    }
  }
  return AsyncStorage.getItem(PIN_FALLBACK_KEY).catch(() => null);
}

export async function savePin(pin: string): Promise<void> {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const hashed = hashPin(pin);
  let storedInSecureStore = false;

  if (Platform.OS !== 'web') {
    try {
      const SecureStore = getSecureStoreModule();
      if (SecureStore && typeof SecureStore.setItemAsync === 'function') {
        await SecureStore.setItemAsync(PIN_SECURE_KEY, hashed);
        storedInSecureStore = true;
      }
    } catch {
      storedInSecureStore = false;
    }
  }

  if (storedInSecureStore) {
    await AsyncStorage.removeItem(PIN_FALLBACK_KEY).catch(() => {});
  } else {
    await AsyncStorage.setItem(PIN_FALLBACK_KEY, hashed);
  }
}

export async function verifyPin(pin: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  const savedHash = await readSecureHash();
  if (!savedHash) return false;
  return savedHash === hashPin(pin);
}

export async function hasSavedPin(): Promise<boolean> {
  const savedHash = await readSecureHash();
  return Boolean(savedHash);
}

export async function clearPin(): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      const SecureStore = getSecureStoreModule();
      if (SecureStore && typeof SecureStore.deleteItemAsync === 'function') {
        await SecureStore.deleteItemAsync(PIN_SECURE_KEY);
      }
    } catch {
      // Ignore if native module isn't linked.
    }
  }
  await AsyncStorage.removeItem(PIN_FALLBACK_KEY).catch(() => {});
}

export async function getBiometricInfo(): Promise<BiometricInfo> {
  if (Platform.OS === 'web') {
    return {
      available: false,
      enrolled: false,
      label: 'Biometrics',
      nativeLinked: false,
    };
  }

  try {
    const LocalAuth = getLocalAuthModule();
    if (
      !LocalAuth ||
      typeof LocalAuth.hasHardwareAsync !== 'function' ||
      typeof LocalAuth.isEnrolledAsync !== 'function'
    ) {
      return {
        available: false,
        enrolled: false,
        label: 'Biometrics',
        nativeLinked: false,
      };
    }

    const [available, enrolled, types] = await Promise.all([
      LocalAuth.hasHardwareAsync(),
      LocalAuth.isEnrolledAsync(),
      typeof LocalAuth.supportedAuthenticationTypesAsync === 'function'
        ? LocalAuth.supportedAuthenticationTypesAsync().catch(
            (): AuthenticationType[] => [],
          )
        : Promise.resolve<AuthenticationType[]>([]),
    ]);

    let label = 'Biometrics';
    if (types.includes(LocalAuth.AuthenticationType.FACIAL_RECOGNITION)) {
      label = Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    } else if (types.includes(LocalAuth.AuthenticationType.FINGERPRINT)) {
      label = Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    }

    return {
      available,
      enrolled,
      label,
      nativeLinked: true,
    };
  } catch {
    return {
      available: false,
      enrolled: false,
      label: 'Biometrics',
      nativeLinked: false,
    };
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Daily Hisaab',
): Promise<{ success: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return { success: false, error: 'Biometrics not available on web' };
  }

  try {
    const LocalAuth = getLocalAuthModule();
    if (!LocalAuth || typeof LocalAuth.authenticateAsync !== 'function') {
      return {
        success: false,
        error: 'Biometric native module not linked in this build',
      };
    }

    const result = await LocalAuth.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN',
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: false,
    });

    if (result.success) {
      return { success: true };
    }
    return { success: false, error: result.error || 'Authentication cancelled' };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Biometric authentication failed',
    };
  }
}
