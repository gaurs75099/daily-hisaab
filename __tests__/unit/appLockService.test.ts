import * as LocalAuthentication from 'expo-local-authentication';
import {
  authenticateWithBiometrics,
  clearPin,
  getBiometricInfo,
  hashPin,
  hasSavedPin,
  savePin,
  verifyPin,
} from '../../src/services/appLockService';

describe('appLockService', () => {
  test('hashes PIN deterministically without storing plain text', () => {
    const h1 = hashPin('1234');
    const h2 = hashPin('1234');
    const h3 = hashPin('4321');
    expect(h1).toBe(h2);
    expect(h1).not.toBe('1234');
    expect(h1).not.toBe(h3);
  });

  test('saves, verifies, and clears 4-digit PIN', async () => {
    expect(await hasSavedPin()).toBe(false);
    await expect(savePin('12')).rejects.toThrow(
      'PIN must be exactly 4 digits.',
    );

    await savePin('2580');
    expect(await hasSavedPin()).toBe(true);
    expect(await verifyPin('2580')).toBe(true);
    expect(await verifyPin('1111')).toBe(false);
    expect(await verifyPin('abcd')).toBe(false);

    await clearPin();
    expect(await hasSavedPin()).toBe(false);
    expect(await verifyPin('2580')).toBe(false);
  });

  test('reports biometric hardware & runs authentication prompt', async () => {
    const info = await getBiometricInfo();
    expect(info.nativeLinked).toBe(true);
    expect(info.available).toBe(true);
    expect(info.enrolled).toBe(true);

    const ok = await authenticateWithBiometrics('Unlock Daily Hisaab');
    expect(ok.success).toBe(true);

    (
      LocalAuthentication.authenticateAsync as jest.Mock
    ).mockResolvedValueOnce({
      success: false,
      error: 'user_cancel',
    });
    const cancelled = await authenticateWithBiometrics('Unlock Daily Hisaab');
    expect(cancelled.success).toBe(false);
    expect(cancelled.error).toBe('user_cancel');
  });
});
