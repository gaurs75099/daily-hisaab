import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  usePermissionPreferences,
  useThemeAndLanguage,
} from '../../providers/AppPreferencesProvider';
import {
  authenticateWithBiometrics,
  getBiometricInfo,
  verifyPin,
} from '../../services/appLockService';
import { scaleFont } from '../../theme/colors';
import { translate } from '../../utils/translations';

const BACKGROUND_RELOCK_MS = 15_000;

export default function AppLockGate() {
  const insets = useSafeAreaInsets();
  const { themeColors, language, fontScale } = useThemeAndLanguage();
  const {
    appLockEnabled,
    biometricLockEnabled,
    pinLockEnabled,
    appLocked,
    lockApp,
    unlockApp,
  } = usePermissionPreferences();

  const lockActive =
    appLockEnabled && (pinLockEnabled || biometricLockEnabled);
  const isLocked = appLocked && lockActive;

  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');
  const [bioLabel, setBioLabel] = useState('Biometrics');
  const [shakeAnim] = useState(() => new Animated.Value(0));

  const backgroundAtRef = useRef<number | null>(null);
  const biometricBusyRef = useRef(false);
  const shakeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    return () => {
      shakeAnimRef.current?.stop();
      shakeAnimRef.current = null;
    };
  }, []);

  const triggerBiometricPrompt = useCallback(async () => {
    if (!biometricLockEnabled || biometricBusyRef.current) return;
    biometricBusyRef.current = true;
    try {
      const res = await authenticateWithBiometrics('Unlock Daily Hisaab');
      if (res.success) {
        setPinEntry('');
        setPinError('');
        unlockApp();
      }
    } finally {
      biometricBusyRef.current = false;
    }
  }, [biometricLockEnabled, unlockApp]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'background') {
        backgroundAtRef.current = Date.now();
        return;
      }
      if (nextState === 'active') {
        const bgAt = backgroundAtRef.current;
        backgroundAtRef.current = null;
        if (
          lockActive &&
          bgAt !== null &&
          Date.now() - bgAt >= BACKGROUND_RELOCK_MS
        ) {
          setPinEntry('');
          setPinError('');
          lockApp();
        }
      }
    });
    return () => {
      sub.remove();
    };
  }, [lockActive, lockApp]);

  useEffect(() => {
    if (!isLocked) return;
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      backSub.remove();
    };
  }, [isLocked]);

  useEffect(() => {
    if (!isLocked || !biometricLockEnabled) return;
    let active = true;
    void getBiometricInfo().then(info => {
      if (active) setBioLabel(info.label);
    });
    const timer = setTimeout(() => {
      if (active) void triggerBiometricPrompt();
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isLocked, biometricLockEnabled, triggerBiometricPrompt]);

  const runShake = () => {
    shakeAnimRef.current?.stop();
    const anim = Animated.sequence([
      Animated.timing(shakeAnim, {
        toValue: -10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: -6,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 6,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 0,
        duration: 45,
        useNativeDriver: true,
      }),
    ]);
    shakeAnimRef.current = anim;
    anim.start();
  };

  const handleDigit = async (digit: string) => {
    if (!pinLockEnabled || pinEntry.length >= 4) return;
    const next = `${pinEntry}${digit}`;
    setPinEntry(next);
    if (pinError) setPinError('');

    if (next.length === 4) {
      const valid = await verifyPin(next);
      if (valid) {
        setPinEntry('');
        setPinError('');
        unlockApp();
      } else {
        runShake();
        setPinEntry('');
        setPinError('Incorrect PIN. Try again.');
      }
    }
  };

  const handleBackspace = () => {
    if (pinEntry.length === 0) return;
    setPinEntry(prev => prev.slice(0, -1));
    if (pinError) setPinError('');
  };

  if (!isLocked) return null;

  return (
    <View
      style={[
        styles.overlay,
        {
          backgroundColor: themeColors.bg,
          paddingTop: Math.max(insets.top + 24, 48),
          paddingBottom: Math.max(insets.bottom + 24, 32),
        },
      ]}
      pointerEvents="auto"
    >
      <View style={styles.topSection}>
        <View
          style={[
            styles.shieldWrap,
            {
              backgroundColor: themeColors.accentSoft,
              borderColor: `${themeColors.accent}44`,
            },
          ]}
        >
          <Ionicons name="lock-closed" size={32} color={themeColors.accent} />
        </View>
        <Text
          style={[
            styles.brand,
            { color: themeColors.text, fontSize: scaleFont(24, fontScale) },
          ]}
        >
          Daily <Text style={{ color: themeColors.accent }}>Hisaab</Text>
        </Text>
        <Text
          style={[
            styles.subtitle,
            { color: themeColors.muted, fontSize: scaleFont(13, fontScale) },
          ]}
        >
          {pinLockEnabled
            ? translate('enterPin', language)
            : 'Your offline ledger is locked'}
        </Text>

        {pinLockEnabled && (
          <>
            <Animated.View
              style={[
                styles.dotsRow,
                { transform: [{ translateX: shakeAnim }] },
              ]}
            >
              {[0, 1, 2, 3].map(idx => {
                const filled = idx < pinEntry.length;
                return (
                  <View
                    key={idx}
                    style={[
                      styles.dot,
                      {
                        borderColor: pinError
                          ? themeColors.danger
                          : filled
                            ? themeColors.accent
                            : themeColors.border,
                        backgroundColor: filled
                          ? themeColors.accent
                          : themeColors.surface,
                      },
                    ]}
                  />
                );
              })}
            </Animated.View>
            <Text style={[styles.errorText, { color: themeColors.danger }]}>
              {pinError || ' '}
            </Text>
          </>
        )}
      </View>

      {pinLockEnabled ? (
        <View style={styles.keypad}>
          {[
            ['1', '2', '3'],
            ['4', '5', '6'],
            ['7', '8', '9'],
          ].map((row, rowIdx) => (
            <View key={rowIdx} style={styles.keypadRow}>
              {row.map(digit => (
                <Pressable
                  key={digit}
                  style={[
                    styles.keyBtn,
                    {
                      backgroundColor: themeColors.surface,
                      borderColor: themeColors.border,
                    },
                  ]}
                  onPress={() => void handleDigit(digit)}
                >
                  <Text
                    style={[
                      styles.keyText,
                      {
                        color: themeColors.text,
                        fontSize: scaleFont(22, fontScale),
                      },
                    ]}
                  >
                    {digit}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
          <View style={styles.keypadRow}>
            {biometricLockEnabled ? (
              <Pressable
                style={[
                  styles.keyBtn,
                  {
                    backgroundColor: themeColors.accentSoft,
                    borderColor: `${themeColors.accent}44`,
                  },
                ]}
                onPress={() => void triggerBiometricPrompt()}
                accessibilityLabel={translate('unlockWithBiometrics', language)}
              >
                <Ionicons
                  name="finger-print"
                  size={26}
                  color={themeColors.accent}
                />
              </Pressable>
            ) : (
              <View style={styles.keySpacer} />
            )}

            <Pressable
              style={[
                styles.keyBtn,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}
              onPress={() => void handleDigit('0')}
            >
              <Text
                style={[
                  styles.keyText,
                  {
                    color: themeColors.text,
                    fontSize: scaleFont(22, fontScale),
                  },
                ]}
              >
                0
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.keyBtn,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
              onPress={handleBackspace}
              accessibilityLabel="Backspace"
            >
              <Ionicons
                name="backspace-outline"
                size={24}
                color={themeColors.muted}
              />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.bioOnlyWrap}>
          <Pressable
            style={[styles.bioBtn, { backgroundColor: themeColors.accent }]}
            onPress={() => void triggerBiometricPrompt()}
          >
            <Ionicons
              name="finger-print"
              size={24}
              color={themeColors.accentText}
            />
            <Text style={[styles.bioBtnText, { color: themeColors.accentText }]}>
              Unlock with {bioLabel}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2000,
    elevation: 40,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  topSection: {
    alignItems: 'center',
    marginTop: 20,
  },
  shieldWrap: {
    width: 74,
    height: 74,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  brand: {
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 28,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    minHeight: 18,
  },
  keypad: {
    width: '100%',
    maxWidth: 320,
    gap: 12,
    marginBottom: 12,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  keyBtn: {
    flex: 1,
    height: 62,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySpacer: {
    flex: 1,
    height: 62,
  },
  keyText: {
    fontWeight: '800',
  },
  bioOnlyWrap: {
    width: '100%',
    maxWidth: 320,
    marginBottom: 36,
  },
  bioBtn: {
    height: 54,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  bioBtnText: {
    fontSize: 15,
    fontWeight: '900',
  },
});
