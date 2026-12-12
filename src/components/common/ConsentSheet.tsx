import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTransactions } from '../../providers/TransactionProvider';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';
import { translate } from '../../utils/translations';
import { showInfoToast } from '../../utils/toast';
import { requestAppPermissions } from '../../services/permissionsService';

const CONSENT_COMPLETE_KEY = 'hisabbook.permissionConsentComplete';
const CONSENT_STATUS_KEY = 'hisabbook.permissionConsentStatus';

type Props = {
  visible: boolean;
  onComplete: () => void;
};

export default function ConsentSheet({ visible, onComplete }: Props) {
  const { syncSms } = useTransactions();
  const { language } = useThemeAndLanguage();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);

  const notNow = useCallback(async () => {
    if (loading) return;
    await Promise.all([
      AsyncStorage.setItem(CONSENT_STATUS_KEY, 'dismissed'),
      AsyncStorage.setItem(CONSENT_COMPLETE_KEY, 'true'),
    ]);
    onComplete();
  }, [loading, onComplete]);

  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      void notNow();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [visible, notNow]);

  const allow = async () => {
    setLoading(true);
    let perms = {
      smsGranted: false,
      notificationGranted: false,
      smsNeverAskAgain: false,
      notificationNeverAskAgain: false,
    };

    try {
      perms = await requestAppPermissions();
      if (perms.smsGranted) {
        await syncSms({ requestPermission: false }).catch(() => ({
          importedCount: 0,
          totalDetected: 0,
        }));
      }
    } finally {
      await Promise.all([
        AsyncStorage.setItem(CONSENT_STATUS_KEY, 'completed'),
        AsyncStorage.setItem(CONSENT_COMPLETE_KEY, 'true'),
      ]);
      setLoading(false);
      onComplete();
    }

    if (perms.smsNeverAskAgain || perms.notificationNeverAskAgain) {
      showInfoToast(
        'Permissions needed',
        'Some permissions were denied. Enable them anytime in Settings → Permissions.',
      );
    }
  };

  if (!visible) return null;

  return (
    <View style={styles.overlay} pointerEvents="auto">
      <View style={[styles.sheet, { paddingBottom: Math.max(30, insets.bottom + 18) }]}>
        <View style={styles.handle} />
        <View style={styles.shield}>
          <Ionicons name="shield-checkmark-outline" size={30} color="#167D77" />
        </View>
        <Text style={styles.title}>{translate('yourConsentFirst', language)}</Text>
        <Text style={styles.subtitle}>
          {translate('consentSubtitle', language)}
        </Text>

        <View style={styles.feature}>
          <View style={styles.featureIcon}>
            <Ionicons name="chatbubble-ellipses-outline" size={23} color="#167D77" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.featureTitle}>
              {translate('smsPermissionTitle', language)}
            </Text>
            <Text style={styles.featureText}>
              {translate('smsPermissionDesc', language)}
            </Text>
          </View>
        </View>
        <View style={styles.feature}>
          <View style={styles.featureIcon}>
            <Ionicons name="notifications-outline" size={23} color="#167D77" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.featureTitle}>
              {translate('notifPermissionTitle', language)}
            </Text>
            <Text style={styles.featureText}>
              {translate('notifPermissionDesc', language)}
            </Text>
          </View>
        </View>

        <Pressable
          style={[styles.allowButton, loading && styles.disabledButton]}
          onPress={() => void allow()}
          disabled={loading}
        >
          <Text style={styles.allowText}>
            {loading
              ? translate('requestingSyncing', language)
              : translate('allowPermissions', language)}
          </Text>
        </Pressable>
        <Pressable
          style={styles.notNowButton}
          onPress={() => void notNow()}
          disabled={loading}
        >
          <Text style={styles.notNowText}>{translate('notNow', language)}</Text>
        </Pressable>
      </View>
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
    backgroundColor: '#102A2A66',
    justifyContent: 'flex-end',
    zIndex: 1000,
    elevation: 20,
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 30,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D7DEDD',
    alignSelf: 'center',
    marginBottom: 18,
  },
  shield: {
    width: 74,
    height: 74,
    borderRadius: 20,
    backgroundColor: '#EDF7F6',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: { color: '#111827', fontSize: 25, fontWeight: '900', textAlign: 'center' },
  subtitle: {
    color: '#70777A',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 18,
  },
  feature: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#EDF7F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: { color: '#111827', fontSize: 18, fontWeight: '800' },
  featureText: { color: '#686F72', fontSize: 13, lineHeight: 18, marginTop: 3 },
  allowButton: {
    height: 58,
    borderRadius: 15,
    backgroundColor: '#167D77',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  disabledButton: { opacity: 0.7 },
  allowText: { color: '#fff', fontSize: 17, fontWeight: '900' },
  notNowButton: {
    height: 54,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E6E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  notNowText: { color: '#66706F', fontSize: 16, fontWeight: '700' },
});
