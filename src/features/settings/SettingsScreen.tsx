import React, {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FONT_SCALE_OPTIONS,
  FontScaleKey,
  LanguageCode,
  languages,
  ThemeName,
  useAppPreferences,
} from '../../providers/AppPreferencesProvider';
import { useTransactions } from '../../providers/TransactionProvider';
import SafeAreaScreen from '../../components/SafeAreaScreen';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import {
  AppPermissionStatus,
  getAppPermissionStatus,
  openAppPermissionSettings,
  PermissionKind,
  requestSinglePermission,
} from '../../services/permissionsService';
import {
  exportBackupToAppFolder,
  getBackupFolderInfo,
  listSavedBackups,
  pickAndParseBackupFile,
  restoreBackupFromUri,
  SavedBackupItem,
  selectBackupFolder,
} from '../../services/backupService';
import {
  authenticateWithBiometrics,
  BiometricInfo,
  clearPin,
  getBiometricInfo,
  savePin,
} from '../../services/appLockService';
import {
  scaleFont,
  THEME_OPTIONS,
  ThemeColors,
} from '../../theme/colors';
import { translate } from '../../utils/translations';
import { showErrorToast, showInfoToast, showSuccessToast } from '../../utils/toast';
import { Transaction } from '../../types/transaction';

type PendingRestore = {
  transactions: Transaction[];
  monthlyLimit?: number;
};

export default function SettingsScreen() {
  const {
    theme,
    resolvedTheme,
    themeColors,
    language,
    fontScaleKey,
    fontScale,
    smsEnabled,
    notificationsEnabled,
    cameraEnabled,
    photosEnabled,
    canViewTransactions,
    canEditTransactions,
    canDeleteTransactions,
    appLockEnabled,
    biometricLockEnabled,
    pinLockEnabled,
    setTheme,
    setLanguage,
    setFontScaleKey,
    setSmsEnabled,
    setNotificationsEnabled,
    setCameraEnabled,
    setPhotosEnabled,
    setCanViewTransactions,
    setCanEditTransactions,
    setCanDeleteTransactions,
    setAppLockEnabled,
    setBiometricLockEnabled,
    setPinLockEnabled,
    lockApp,
  } = useAppPreferences();
  const { transactions, smsSyncing, restoreTransactions, syncSms } =
    useTransactions();
  const { contentPadding, modalMaxWidth } = useResponsiveLayout();

  const [languageModal, setLanguageModal] = useState(false);
  const [themeModal, setThemeModal] = useState(false);
  const [fontModal, setFontModal] = useState(false);
  const [lockModal, setLockModal] = useState(false);
  const [permissionsModal, setPermissionsModal] = useState(false);
  const [backupModal, setBackupModal] = useState(false);
  const [privacyModal, setPrivacyModal] = useState(false);

  const [bioInfo, setBioInfo] = useState<BiometricInfo>({
    available: false,
    enrolled: false,
    label: 'Biometrics',
    nativeLinked: false,
  });
  const [pinSetupStep, setPinSetupStep] = useState<null | 'enter' | 'confirm'>(
    null,
  );
  const [pinDraft, setPinDraft] = useState('');
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');
  const [busyLock, setBusyLock] = useState(false);

  const [applyingTheme, setApplyingTheme] = useState<ThemeName | null>(null);
  const [applyingLanguage, setApplyingLanguage] = useState<LanguageCode | null>(
    null,
  );
  const [applyingFont, setApplyingFont] = useState<FontScaleKey | null>(null);
  const [backupBusy, setBackupBusy] = useState<'export' | 'restore' | null>(
    null,
  );
  const [busyPermission, setBusyPermission] = useState<PermissionKind | null>(
    null,
  );
  const [refreshingPerms, setRefreshingPerms] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<PermissionKind | null>(
    null,
  );
  const [pendingBlocked, setPendingBlocked] = useState<PermissionKind | null>(
    null,
  );
  const [folderLabel, setFolderLabel] = useState('App storage (Daily Hisaab)');
  const [savedBackups, setSavedBackups] = useState<SavedBackupItem[]>([]);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(
    null,
  );

  const [permStatus, setPermStatus] = useState<AppPermissionStatus>({
    smsGranted: false,
    notificationGranted: false,
    cameraGranted: false,
    photosGranted: false,
    smsNeverAskAgain: false,
    notificationNeverAskAgain: false,
    cameraCanAskAgain: true,
    photosCanAskAgain: true,
  });

  const mountedRef = useRef(true);
  const smsSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    const rafIds = rafIdsRef.current;
    return () => {
      mountedRef.current = false;
      if (smsSyncTimerRef.current) {
        clearTimeout(smsSyncTimerRef.current);
        smsSyncTimerRef.current = null;
      }
      rafIds.forEach(id => {
        cancelAnimationFrame(id);
      });
      rafIds.clear();
    };
  }, []);

  const scheduleFrame = useCallback((cb: () => void) => {
    const id = requestAnimationFrame(() => {
      rafIdsRef.current.delete(id);
      if (!mountedRef.current) return;
      cb();
    });
    rafIdsRef.current.add(id);
  }, []);

  const selectedLanguage =
    languages.find(item => item.code === language) || languages[0];

  const refreshPermissions = useCallback(async (showSpinner = false) => {
    if (showSpinner && mountedRef.current) setRefreshingPerms(true);
    try {
      const status = await getAppPermissionStatus();
      if (!mountedRef.current) return;
      setPermStatus(prev =>
        prev.smsGranted === status.smsGranted &&
        prev.notificationGranted === status.notificationGranted &&
        prev.cameraGranted === status.cameraGranted &&
        prev.photosGranted === status.photosGranted &&
        prev.smsNeverAskAgain === status.smsNeverAskAgain &&
        prev.notificationNeverAskAgain === status.notificationNeverAskAgain &&
        prev.cameraCanAskAgain === status.cameraCanAskAgain &&
        prev.photosCanAskAgain === status.photosCanAskAgain
          ? prev
          : status,
      );
    } finally {
      if (showSpinner && mountedRef.current) setRefreshingPerms(false);
    }
  }, []);

  const refreshBackups = useCallback(async () => {
    const [info, list] = await Promise.all([
      getBackupFolderInfo(),
      listSavedBackups(),
    ]);
    if (!mountedRef.current) return;
    setFolderLabel(info.label);
    setSavedBackups(list);
  }, []);

  const refreshBioStatus = useCallback(async () => {
    const info = await getBiometricInfo();
    if (mountedRef.current) {
      setBioInfo(info);
    }
    return info;
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshPermissions();
      void refreshBioStatus();
    }, [refreshBioStatus, refreshPermissions]),
  );

  const openPinSetup = () => {
    setPinDraft('');
    setPinEntry('');
    setPinError('');
    setPinSetupStep('enter');
  };

  const handleToggleMasterLock = async (nextValue: boolean) => {
    if (busyLock) return;
    if (!nextValue) {
      if (biometricLockEnabled) {
        setBusyLock(true);
        try {
          const info = await refreshBioStatus();
          if (info.available && info.enrolled) {
            const auth = await authenticateWithBiometrics(
              'Verify to turn off App Lock',
            );
            if (!auth.success) {
              showInfoToast('Cancelled', 'App Lock stays active.');
              return;
            }
          }
        } finally {
          setBusyLock(false);
        }
      }
      setAppLockEnabled(false);
      showInfoToast('App Lock turned off');
      return;
    }

    if (pinLockEnabled || biometricLockEnabled) {
      setAppLockEnabled(true);
      showSuccessToast('App Lock enabled');
      return;
    }

    setBusyLock(true);
    try {
      const info = await refreshBioStatus();
      if (info.available && info.enrolled) {
        const auth = await authenticateWithBiometrics(
          `Verify ${info.label} to enable App Lock`,
        );
        if (auth.success) {
          setBiometricLockEnabled(true);
          setAppLockEnabled(true);
          showSuccessToast(`${info.label} lock enabled`);
          return;
        }
      }
    } finally {
      setBusyLock(false);
    }

    openPinSetup();
  };

  const handleToggleBiometricLock = async (nextValue: boolean) => {
    if (busyLock) return;
    if (!nextValue) {
      setBiometricLockEnabled(false);
      if (!pinLockEnabled) {
        setAppLockEnabled(false);
      }
      showInfoToast(`${bioInfo.label} unlock turned off`);
      return;
    }

    setBusyLock(true);
    try {
      const info = await refreshBioStatus();
      if (!info.nativeLinked) {
        showInfoToast(
          'Rebuild needed',
          'Rebuild the Android/iOS app to activate native biometrics, or set a 4-digit PIN below.',
        );
        return;
      }
      if (!info.available) {
        showInfoToast(
          'Biometrics unavailable',
          'This device does not have biometric hardware. Use 4-digit PIN instead.',
        );
        return;
      }
      if (!info.enrolled) {
        showInfoToast(
          'No biometrics enrolled',
          'Add Fingerprint or Face ID in Phone Settings first, or set a 4-digit PIN below.',
        );
        return;
      }
      const auth = await authenticateWithBiometrics(
        `Verify ${info.label} to enable App Lock`,
      );
      if (auth.success) {
        setBiometricLockEnabled(true);
        setAppLockEnabled(true);
        showSuccessToast(`${info.label} lock enabled`);
      } else {
        showInfoToast('Verification cancelled');
      }
    } finally {
      setBusyLock(false);
    }
  };

  const handleTogglePinLock = async (nextValue: boolean) => {
    if (busyLock) return;
    if (nextValue) {
      openPinSetup();
      return;
    }
    setBusyLock(true);
    try {
      await clearPin();
      setPinLockEnabled(false);
      if (!biometricLockEnabled) {
        setAppLockEnabled(false);
      }
      showInfoToast('PIN lock removed');
    } finally {
      setBusyLock(false);
    }
  };

  const handleSetupPinDigit = async (digit: string) => {
    if (pinEntry.length >= 4 || busyLock) return;
    const next = `${pinEntry}${digit}`;
    setPinEntry(next);
    if (pinError) setPinError('');

    if (next.length < 4) return;

    if (pinSetupStep === 'enter') {
      setPinDraft(next);
      setPinEntry('');
      setPinSetupStep('confirm');
      return;
    }

    if (next !== pinDraft) {
      setPinError('PINs did not match. Enter again.');
      setPinEntry('');
      return;
    }

    setBusyLock(true);
    try {
      await savePin(next);
      setPinLockEnabled(true);
      setAppLockEnabled(true);
      setPinSetupStep(null);
      setPinDraft('');
      setPinEntry('');
      setPinError('');
      showSuccessToast('4-digit PIN saved', 'App Lock is now active.');
    } catch (error) {
      showErrorToast(
        'Could not save PIN',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setBusyLock(false);
    }
  };

  const lockActive = appLockEnabled && (pinLockEnabled || biometricLockEnabled);
  const lockStatusLabel = !lockActive
    ? translate('off', language)
    : biometricLockEnabled && pinLockEnabled
      ? `${bioInfo.label} + PIN enabled`
      : biometricLockEnabled
        ? `${bioInfo.label} enabled`
        : 'PIN enabled';

  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void refreshPermissions();
      }
    });
    return () => {
      sub.remove();
    };
  }, [refreshPermissions]);

  const smsActive = permStatus.smsGranted && smsEnabled;
  const notifActive = permStatus.notificationGranted && notificationsEnabled;
  const cameraActive = permStatus.cameraGranted && cameraEnabled;
  const photosActive = permStatus.photosGranted && photosEnabled;

  const scheduleSmsSync = useCallback(() => {
    if (smsSyncTimerRef.current) {
      clearTimeout(smsSyncTimerRef.current);
    }
    smsSyncTimerRef.current = setTimeout(() => {
      smsSyncTimerRef.current = null;
      if (!mountedRef.current) return;
      void syncSms({ requestPermission: false }).catch(() => {});
    }, 250);
  }, [syncSms]);

  const handleSelectTheme = (value: ThemeName) => {
    if (applyingTheme !== null) return;
    if (value === theme) {
      setThemeModal(false);
      return;
    }
    setApplyingTheme(value);
    scheduleFrame(() => {
      startTransition(() => {
        setTheme(value);
      });
      setApplyingTheme(null);
      setThemeModal(false);
    });
  };

  const handleSelectLanguage = (code: LanguageCode) => {
    if (applyingLanguage !== null) return;
    if (code === language) {
      setLanguageModal(false);
      return;
    }
    setApplyingLanguage(code);
    scheduleFrame(() => {
      startTransition(() => {
        setLanguage(code);
      });
      setApplyingLanguage(null);
      setLanguageModal(false);
    });
  };

  const handleSelectFont = (key: FontScaleKey) => {
    if (applyingFont !== null) return;
    if (key === fontScaleKey) {
      setFontModal(false);
      return;
    }
    setApplyingFont(key);
    scheduleFrame(() => {
      startTransition(() => {
        setFontScaleKey(key);
      });
      setApplyingFont(null);
      setFontModal(false);
    });
  };

  const disableInAppOnly = (kind: PermissionKind, silent = false) => {
    if (kind === 'sms') {
      setSmsEnabled(false);
      if (!silent) {
        showInfoToast(
          'SMS sync turned off in app',
          'OS permission is still On in Phone Settings.',
        );
      }
    } else if (kind === 'notifications') {
      setNotificationsEnabled(false);
      if (!silent) {
        showInfoToast(
          'Notifications paused in app',
          'OS permission is still On in Phone Settings.',
        );
      }
    } else if (kind === 'camera') {
      setCameraEnabled(false);
      if (!silent) {
        showInfoToast(
          'Camera paused in app',
          'OS permission is still On in Phone Settings.',
        );
      }
    } else {
      setPhotosEnabled(false);
      if (!silent) {
        showInfoToast(
          'Photos paused in app',
          'OS permission is still On in Phone Settings.',
        );
      }
    }
  };

  const getOsGrantedForKind = (kind: PermissionKind) => {
    if (kind === 'sms') return permStatus.smsGranted;
    if (kind === 'notifications') return permStatus.notificationGranted;
    if (kind === 'camera') return permStatus.cameraGranted;
    return permStatus.photosGranted;
  };

  const handleTogglePermission = async (
    kind: PermissionKind,
    nextValue: boolean,
  ) => {
    const osGranted = getOsGrantedForKind(kind);

    if (!nextValue) {
      if (osGranted) {
        setPendingRevoke(kind);
        return;
      }
      disableInAppOnly(kind, true);
      showInfoToast('Permission is already off');
      return;
    }

    if (osGranted) {
      if (kind === 'sms') {
        setSmsEnabled(true);
        showSuccessToast('SMS access enabled');
        scheduleSmsSync();
      } else if (kind === 'notifications') {
        setNotificationsEnabled(true);
        showSuccessToast('Notifications enabled');
      } else if (kind === 'camera') {
        setCameraEnabled(true);
        showSuccessToast('Camera access enabled');
      } else {
        setPhotosEnabled(true);
        showSuccessToast('Photos access enabled');
      }
      return;
    }

    if (busyPermission !== null) return;
    setBusyPermission(kind);
    try {
      const res = await requestSinglePermission(kind);
      setPermStatus(prev => {
        if (kind === 'sms') {
          return {
            ...prev,
            smsGranted: res.granted,
            smsNeverAskAgain: res.blocked,
          };
        }
        if (kind === 'notifications') {
          return {
            ...prev,
            notificationGranted: res.granted,
            notificationNeverAskAgain: res.blocked,
          };
        }
        if (kind === 'camera') {
          return {
            ...prev,
            cameraGranted: res.granted,
            cameraCanAskAgain: !res.blocked,
          };
        }
        return {
          ...prev,
          photosGranted: res.granted,
          photosCanAskAgain: !res.blocked,
        };
      });

      if (kind === 'sms') {
        if (res.granted) {
          setSmsEnabled(true);
          showSuccessToast('SMS access enabled');
          scheduleSmsSync();
        } else if (res.blocked) {
          setPendingBlocked('sms');
        } else {
          showInfoToast('SMS permission not granted');
        }
      } else if (kind === 'notifications') {
        if (res.granted) {
          setNotificationsEnabled(true);
          showSuccessToast('Notifications enabled');
        } else if (res.blocked) {
          setPendingBlocked('notifications');
        } else {
          showInfoToast('Notification permission not granted');
        }
      } else if (kind === 'camera') {
        if (res.granted) {
          setCameraEnabled(true);
          showSuccessToast('Camera access enabled');
        } else if (res.blocked) {
          setPendingBlocked('camera');
        } else {
          showInfoToast('Camera permission not granted');
        }
      } else {
        if (res.granted) {
          setPhotosEnabled(true);
          showSuccessToast('Photos access enabled');
        } else if (res.blocked) {
          setPendingBlocked('photos');
        } else {
          showInfoToast('Photos permission not granted');
        }
      }
    } finally {
      setBusyPermission(null);
    }
  };

  const handleChooseFolder = async () => {
    const picked = await selectBackupFolder();
    if (picked) {
      setFolderLabel(picked.label);
      await refreshBackups();
      showSuccessToast('Backup folder updated', picked.label);
    }
  };

  const handleExportBackup = async () => {
    if (backupBusy !== null) return;
    setBackupBusy('export');
    try {
      const { count, filename, folderLabel: savedLabel } =
        await exportBackupToAppFolder(transactions);
      await refreshBackups();
      showSuccessToast(
        'Backup exported',
        `${count} transaction${count === 1 ? '' : 's'} saved to ${savedLabel} (${filename})`,
      );
    } catch (error) {
      showErrorToast(
        'Export failed',
        error instanceof Error ? error.message : 'Could not export backup.',
      );
    } finally {
      setBackupBusy(null);
    }
  };

  const startRestoreFromData = (parsed: PendingRestore | null) => {
    if (!parsed) return;
    if (parsed.transactions.length === 0 && !parsed.monthlyLimit) {
      showInfoToast(
        'Empty backup',
        'No valid transactions were found in the selected file.',
      );
      return;
    }
    setPendingRestore(parsed);
  };

  const handleImportFromDevice = async () => {
    if (backupBusy !== null) return;
    setBackupBusy('restore');
    try {
      const parsed = await pickAndParseBackupFile();
      startRestoreFromData(parsed);
    } catch (error) {
      showErrorToast(
        'Import failed',
        error instanceof Error ? error.message : 'Could not read backup file.',
      );
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestoreSavedFile = async (uri: string) => {
    if (backupBusy !== null) return;
    setBackupBusy('restore');
    try {
      const parsed = await restoreBackupFromUri(uri);
      startRestoreFromData(parsed);
    } catch (error) {
      showErrorToast(
        'Restore failed',
        error instanceof Error ? error.message : 'Could not read backup file.',
      );
    } finally {
      setBackupBusy(null);
    }
  };

  const executeRestore = (mode: 'merge' | 'replace') => {
    if (!pendingRestore) return;
    const { transactions: restoredItems, monthlyLimit } = pendingRestore;
    setPendingRestore(null);

    restoreTransactions(restoredItems, mode);
    if (monthlyLimit) {
      void AsyncStorage.setItem('hisabbook.monthlyLimit', String(monthlyLimit));
    }
    setBackupModal(false);
    showSuccessToast(
      'Restore complete',
      mode === 'merge'
        ? `${restoredItems.length} transaction(s) merged.`
        : `Restored ${restoredItems.length} transaction(s).`,
    );
  };

  const enabledCount = [
    smsActive,
    notifActive,
    cameraActive,
    photosActive,
  ].filter(Boolean).length;

  const txControlEnabledCount = [
    canViewTransactions,
    canEditTransactions,
    canDeleteTransactions,
  ].filter(Boolean).length;

  const currentThemeMeta =
    THEME_OPTIONS.find(item => item.id === theme) || THEME_OPTIONS[0];
  const resolvedThemeMeta =
    THEME_OPTIONS.find(item => item.id === resolvedTheme) || THEME_OPTIONS[1];
  const themeDisplaySubtitle =
    theme === 'system'
      ? `${currentThemeMeta.name} (${resolvedThemeMeta.name})`
      : currentThemeMeta.name;

  const currentFontOption =
    FONT_SCALE_OPTIONS.find(item => item.key === fontScaleKey) ||
    FONT_SCALE_OPTIONS[2];

  const txPermissionItems: {
    key: 'view' | 'edit' | 'delete';
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    desc: string;
    value: boolean;
    onToggle: (val: boolean) => void;
  }[] = [
    {
      key: 'view',
      icon: 'eye-outline',
      title: translate('viewTxPermissionTitle', language),
      desc: translate('viewTxPermissionDesc', language),
      value: canViewTransactions,
      onToggle: val => {
        setCanViewTransactions(val);
        showSuccessToast(
          val
            ? 'Transaction viewing enabled'
            : 'Transaction viewing locked',
        );
      },
    },
    {
      key: 'edit',
      icon: 'create-outline',
      title: translate('editTxPermissionTitle', language),
      desc: translate('editTxPermissionDesc', language),
      value: canEditTransactions,
      onToggle: val => {
        setCanEditTransactions(val);
        showSuccessToast(
          val ? 'Transaction editing enabled' : 'Transaction editing locked',
        );
      },
    },
    {
      key: 'delete',
      icon: 'trash-outline',
      title: translate('deleteTxPermissionTitle', language),
      desc: translate('deleteTxPermissionDesc', language),
      value: canDeleteTransactions,
      onToggle: val => {
        setCanDeleteTransactions(val);
        showSuccessToast(
          val ? 'Transaction deleting enabled' : 'Transaction deleting locked',
        );
      },
    },
  ];

  const permissionItems: {
    kind: PermissionKind;
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    desc: string;
    value: boolean;
    osGranted: boolean;
  }[] = [
    {
      kind: 'sms',
      icon: 'chatbubble-ellipses-outline',
      title: translate('smsPermissionTitle', language),
      desc: translate('smsPermissionDesc', language),
      value: smsActive,
      osGranted: permStatus.smsGranted,
    },
    {
      kind: 'notifications',
      icon: 'notifications-outline',
      title: translate('notifPermissionTitle', language),
      desc: translate('notifPermissionDesc', language),
      value: notifActive,
      osGranted: permStatus.notificationGranted,
    },
    {
      kind: 'camera',
      icon: 'camera-outline',
      title: translate('cameraPermissionTitle', language),
      desc: translate('cameraPermissionDesc', language),
      value: cameraActive,
      osGranted: permStatus.cameraGranted,
    },
    {
      kind: 'photos',
      icon: 'images-outline',
      title: translate('photosPermissionTitle', language),
      desc: translate('photosPermissionDesc', language),
      value: photosActive,
      osGranted: permStatus.photosGranted,
    },
  ];

  const getPermTitle = (kind: PermissionKind) =>
    permissionItems.find(item => item.kind === kind)?.title || 'Permission';

  return (
    <SafeAreaScreen style={{ backgroundColor: themeColors.bg }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: contentPadding },
        ]}
      >
        <Text
          style={[
            styles.title,
            { color: themeColors.text, fontSize: scaleFont(24, fontScale) },
          ]}
        >
          {translate('settings', language)}
        </Text>
        <View
          style={[styles.offline, { backgroundColor: themeColors.accentSoft }]}
        >
          <View
            style={[styles.dot, { backgroundColor: themeColors.accent }]}
          />
          <Text
            style={[
              styles.offlineText,
              { color: themeColors.accent, fontSize: scaleFont(12, fontScale) },
            ]}
          >
            {translate('privacy', language)}
          </Text>
        </View>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => setThemeModal(true)}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons
              name="contrast-outline"
              size={20}
              color={themeColors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('theme', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
              numberOfLines={1}
            >
              {themeDisplaySubtitle}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => setFontModal(true)}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons
              name="text-outline"
              size={20}
              color={themeColors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('fontSize', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
            >
              {currentFontOption.label} · {Math.round(fontScale * 100)}%
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => setLanguageModal(true)}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons
              name="language-outline"
              size={20}
              color={themeColors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('language', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
            >
              {selectedLanguage.native} · {selectedLanguage.english}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => {
            void refreshBioStatus();
            setPinSetupStep(null);
            setLockModal(true);
          }}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons
              name="lock-closed-outline"
              size={20}
              color={themeColors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('appLock', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
              numberOfLines={1}
            >
              {lockStatusLabel} · Fingerprint, Face ID, PIN
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => {
            void refreshPermissions(true);
            setPermissionsModal(true);
          }}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons name="key-outline" size={20} color={themeColors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('permissions', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
              numberOfLines={1}
            >
              {enabledCount}/4 Device · {txControlEnabledCount}/3 Controls
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => {
            void refreshBackups();
            setBackupModal(true);
          }}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons
              name="cloud-download-outline"
              size={20}
              color={themeColors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('backupRestore', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
              numberOfLines={1}
            >
              {transactions.length} transaction
              {transactions.length === 1 ? '' : 's'} · {folderLabel}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>

        <Pressable
          style={[
            styles.preferenceRow,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => setPrivacyModal(true)}
        >
          <View
            style={[styles.icon, { backgroundColor: themeColors.accentSoft }]}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={20}
              color={themeColors.accent}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.name,
                { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
              ]}
            >
              {translate('privacyPolicy', language)}
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: themeColors.muted, fontSize: scaleFont(11, fontScale) },
              ]}
            >
              100% offline · Zero cloud upload
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={themeColors.muted} />
        </Pressable>
      </ScrollView>

      {/* Theme Overlay (System Automatic + 5 Themes) */}
      {themeModal && (
        <OverlaySheet
          visible
          title={translate('theme', language)}
          onClose={() => {
            setApplyingTheme(null);
            setThemeModal(false);
          }}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
        >
          {THEME_OPTIONS.map(opt => {
            const selected = theme === opt.id;
            const loading = applyingTheme === opt.id;
            return (
              <Pressable
                key={opt.id}
                style={[
                  styles.themeOptionCard,
                  {
                    backgroundColor:
                      selected || loading
                        ? themeColors.accentSoft
                        : themeColors.surfaceElevated,
                    borderColor:
                      selected || loading
                        ? themeColors.accent
                        : themeColors.border,
                  },
                ]}
                onPress={() => handleSelectTheme(opt.id)}
                disabled={applyingTheme !== null}
              >
                <View
                  style={[
                    styles.swatchRing,
                    {
                      backgroundColor: opt.previewBg,
                      borderColor: opt.previewAccent,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.swatchSplit,
                      { backgroundColor: opt.previewSurface },
                    ]}
                  />
                  <View
                    style={[
                      styles.swatchDot,
                      { backgroundColor: opt.previewAccent },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.themeOptionName,
                      {
                        color:
                          selected || loading
                            ? themeColors.accent
                            : themeColors.text,
                      },
                    ]}
                  >
                    {opt.id === 'system'
                      ? translate('systemAuto', language)
                      : opt.name}
                  </Text>
                  <Text
                    style={[
                      styles.themeOptionSub,
                      { color: themeColors.muted },
                    ]}
                  >
                    {opt.subtitle}
                  </Text>
                </View>
                {loading ? (
                  <ActivityIndicator size="small" color={themeColors.accent} />
                ) : (
                  selected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={themeColors.accent}
                    />
                  )
                )}
              </Pressable>
            );
          })}
        </OverlaySheet>
      )}

      {/* Font Size Overlay with Live Preview */}
      {fontModal && (
        <OverlaySheet
          visible
          title={translate('fontSize', language)}
          onClose={() => {
            setApplyingFont(null);
            setFontModal(false);
          }}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
        >
          <View
            style={[
              styles.fontPreviewCard,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Text style={[styles.fontPreviewTag, { color: themeColors.muted }]}>
              LIVE PREVIEW ({Math.round(fontScale * 100)}%)
            </Text>
            <View style={styles.fontPreviewRow}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.fontPreviewTitle,
                    {
                      color: themeColors.text,
                      fontSize: scaleFont(14, fontScale),
                    },
                  ]}
                >
                  Swiggy Order
                </Text>
                <Text
                  style={[
                    styles.fontPreviewMeta,
                    {
                      color: themeColors.muted,
                      fontSize: scaleFont(11, fontScale),
                    },
                  ]}
                >
                  Food · UPI · 12 Dec
                </Text>
              </View>
              <Text
                style={[
                  styles.fontPreviewAmount,
                  {
                    color: themeColors.expense,
                    fontSize: scaleFont(14, fontScale),
                  },
                ]}
              >
                -₹450
              </Text>
            </View>
          </View>

          {FONT_SCALE_OPTIONS.map(opt => (
            <Option
              key={opt.key}
              label={`${opt.label} · ${opt.subtitle}`}
              selected={fontScaleKey === opt.key}
              loading={applyingFont === opt.key}
              disabled={applyingFont !== null}
              themeColors={themeColors}
              onPress={() => handleSelectFont(opt.key)}
            />
          ))}
        </OverlaySheet>
      )}

      {/* Language Overlay */}
      {languageModal && (
        <OverlaySheet
          visible
          title={translate('language', language)}
          onClose={() => {
            setApplyingLanguage(null);
            setLanguageModal(false);
          }}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
        >
          {languages.map(item => (
            <Option
              key={item.code}
              label={`${item.native} · ${item.english}`}
              selected={language === item.code}
              loading={applyingLanguage === item.code}
              disabled={applyingLanguage !== null}
              themeColors={themeColors}
              onPress={() => handleSelectLanguage(item.code)}
            />
          ))}
        </OverlaySheet>
      )}

      {/* App Lock Overlay (Biometric + 4-Digit PIN) */}
      {lockModal && (
        <OverlaySheet
          visible
          title={
            pinSetupStep === 'enter'
              ? translate('enterPin', language)
              : pinSetupStep === 'confirm'
                ? translate('confirmPin', language)
                : translate('appLock', language)
          }
          onClose={() => {
            setPinSetupStep(null);
            setPinDraft('');
            setPinEntry('');
            setPinError('');
            setLockModal(false);
          }}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
        >
          {pinSetupStep !== null ? (
            <View style={styles.pinSetupWrap}>
              <Text style={[styles.modalDesc, { color: themeColors.muted, textAlign: 'center' }]}>
                {pinSetupStep === 'enter'
                  ? 'Choose a 4-digit PIN to lock your Daily Hisaab ledger.'
                  : 'Re-enter the same 4-digit PIN to confirm.'}
              </Text>
              <View style={styles.pinDotsRow}>
                {[0, 1, 2, 3].map(idx => {
                  const filled = idx < pinEntry.length;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.pinSetupDot,
                        {
                          borderColor: pinError
                            ? themeColors.danger
                            : filled
                              ? themeColors.accent
                              : themeColors.border,
                          backgroundColor: filled
                            ? themeColors.accent
                            : themeColors.surfaceElevated,
                        },
                      ]}
                    />
                  );
                })}
              </View>
              <Text style={[styles.pinErrorText, { color: themeColors.danger }]}>
                {pinError || ' '}
              </Text>
              <View style={styles.setupKeypad}>
                {[
                  ['1', '2', '3'],
                  ['4', '5', '6'],
                  ['7', '8', '9'],
                ].map((row, rowIdx) => (
                  <View key={rowIdx} style={styles.setupKeypadRow}>
                    {row.map(digit => (
                      <Pressable
                        key={digit}
                        style={[
                          styles.setupKeyBtn,
                          {
                            backgroundColor: themeColors.surfaceElevated,
                            borderColor: themeColors.border,
                          },
                        ]}
                        onPress={() => void handleSetupPinDigit(digit)}
                        disabled={busyLock}
                      >
                        <Text
                          style={[
                            styles.setupKeyText,
                            { color: themeColors.text },
                          ]}
                        >
                          {digit}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ))}
                <View style={styles.setupKeypadRow}>
                  <Pressable
                    style={[
                      styles.setupKeyBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                      },
                    ]}
                    onPress={() => {
                      setPinSetupStep(null);
                      setPinDraft('');
                      setPinEntry('');
                      setPinError('');
                    }}
                  >
                    <Text
                      style={[styles.setupCancelText, { color: themeColors.muted }]}
                    >
                      {translate('cancel', language)}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.setupKeyBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                      },
                    ]}
                    onPress={() => void handleSetupPinDigit('0')}
                    disabled={busyLock}
                  >
                    <Text
                      style={[styles.setupKeyText, { color: themeColors.text }]}
                    >
                      0
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.setupKeyBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                      },
                    ]}
                    onPress={() => {
                      setPinEntry(prev => prev.slice(0, -1));
                      if (pinError) setPinError('');
                    }}
                  >
                    <Ionicons
                      name="backspace-outline"
                      size={22}
                      color={themeColors.muted}
                    />
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <>
              <Text style={[styles.modalDesc, { color: themeColors.muted }]}>
                Protect your offline financial ledger with Fingerprint, Face ID, or a 4-digit PIN stored securely on this device.
              </Text>

              {/* Master App Lock Toggle */}
              <View
                style={[
                  styles.permCard,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: lockActive
                      ? `${themeColors.accent}66`
                      : themeColors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.permIcon,
                    { backgroundColor: themeColors.accentSoft },
                  ]}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={20}
                    color={themeColors.accent}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.permTitleRow}>
                    <Text style={[styles.permTitle, { color: themeColors.text }]}>
                      {translate('appLock', language)}
                    </Text>
                    <View
                      style={[
                        styles.permBadge,
                        {
                          backgroundColor: lockActive
                            ? themeColors.incomeSoft
                            : themeColors.inputBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.permBadgeText,
                          {
                            color: lockActive
                              ? themeColors.income
                              : themeColors.muted,
                          },
                        ]}
                      >
                        {lockActive
                          ? translate('enabled', language)
                          : translate('off', language)}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.permDesc, { color: themeColors.muted }]}>
                    Requires unlock on app launch or after 15s in background.
                  </Text>
                </View>
                <View style={styles.permSwitchSlot}>
                  {busyLock ? (
                    <ActivityIndicator size="small" color={themeColors.accent} />
                  ) : (
                    <Switch
                      value={lockActive}
                      onValueChange={val => void handleToggleMasterLock(val)}
                      trackColor={{
                        false: themeColors.border,
                        true: themeColors.accentSoft,
                      }}
                      thumbColor={lockActive ? themeColors.accent : themeColors.muted}
                    />
                  )}
                </View>
              </View>

              {/* Biometric Unlock Card */}
              <View
                style={[
                  styles.permCard,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.permIcon,
                    { backgroundColor: themeColors.accentSoft },
                  ]}
                >
                  <Ionicons
                    name="finger-print-outline"
                    size={20}
                    color={themeColors.accent}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.permTitleRow}>
                    <Text style={[styles.permTitle, { color: themeColors.text }]}>
                      {translate('biometricLock', language)}
                    </Text>
                    <View
                      style={[
                        styles.permBadge,
                        {
                          backgroundColor: biometricLockEnabled
                            ? themeColors.incomeSoft
                            : themeColors.inputBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.permBadgeText,
                          {
                            color: biometricLockEnabled
                              ? themeColors.income
                              : themeColors.muted,
                          },
                        ]}
                      >
                        {biometricLockEnabled
                          ? bioInfo.label
                          : !bioInfo.nativeLinked
                            ? 'Rebuild needed'
                            : !bioInfo.available
                              ? 'Unavailable'
                              : !bioInfo.enrolled
                                ? 'Not enrolled'
                                : 'Ready'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.permDesc, { color: themeColors.muted }]}>
                    Use {bioInfo.label} to unlock Daily Hisaab instantly.
                  </Text>
                </View>
                <View style={styles.permSwitchSlot}>
                  <Switch
                    value={biometricLockEnabled}
                    disabled={busyLock}
                    onValueChange={val => void handleToggleBiometricLock(val)}
                    trackColor={{
                      false: themeColors.border,
                      true: themeColors.accentSoft,
                    }}
                    thumbColor={
                      biometricLockEnabled ? themeColors.accent : themeColors.muted
                    }
                  />
                </View>
              </View>

              {/* 4-Digit PIN Card */}
              <View
                style={[
                  styles.permCard,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.permIcon,
                    { backgroundColor: themeColors.accentSoft },
                  ]}
                >
                  <Ionicons
                    name="keypad-outline"
                    size={20}
                    color={themeColors.accent}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.permTitleRow}>
                    <Text style={[styles.permTitle, { color: themeColors.text }]}>
                      {translate('pinLock', language)}
                    </Text>
                    <View
                      style={[
                        styles.permBadge,
                        {
                          backgroundColor: pinLockEnabled
                            ? themeColors.incomeSoft
                            : themeColors.inputBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.permBadgeText,
                          {
                            color: pinLockEnabled
                              ? themeColors.income
                              : themeColors.muted,
                          },
                        ]}
                      >
                        {pinLockEnabled
                          ? translate('allowed', language)
                          : translate('off', language)}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.permDesc, { color: themeColors.muted }]}>
                    Offline 4-digit PIN encrypted on your device.
                  </Text>
                  {pinLockEnabled && (
                    <Pressable
                      style={styles.osRevokeLinkWrap}
                      onPress={openPinSetup}
                    >
                      <Text
                        style={[
                          styles.osRevokeLink,
                          { color: themeColors.accent },
                        ]}
                      >
                        {translate('changePin', language)} →
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View style={styles.permSwitchSlot}>
                  <Switch
                    value={pinLockEnabled}
                    disabled={busyLock}
                    onValueChange={val => void handleTogglePinLock(val)}
                    trackColor={{
                      false: themeColors.border,
                      true: themeColors.accentSoft,
                    }}
                    thumbColor={
                      pinLockEnabled ? themeColors.accent : themeColors.muted
                    }
                  />
                </View>
              </View>

              {lockActive && (
                <Pressable
                  style={[
                    styles.systemSettingsBtn,
                    {
                      backgroundColor: themeColors.accentSoft,
                      borderColor: `${themeColors.accent}44`,
                    },
                  ]}
                  onPress={() => {
                    setLockModal(false);
                    lockApp();
                  }}
                >
                  <Ionicons
                    name="lock-closed"
                    size={18}
                    color={themeColors.accent}
                  />
                  <Text
                    style={[
                      styles.systemSettingsText,
                      { color: themeColors.accent },
                    ]}
                  >
                    {translate('lockNow', language)}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </OverlaySheet>
      )}

      {/* Interactive Permissions Manager Overlay */}
      {permissionsModal && (
        <OverlaySheet
          visible
          title={translate('permissions', language)}
          onClose={() => setPermissionsModal(false)}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
          loading={refreshingPerms}
        >
          <Text style={[styles.modalDesc, { color: themeColors.muted }]}>
            Control both device permissions and transaction actions. Android/iOS security lets you revoke device permissions only in Phone Settings, so we link you directly there when needed.
          </Text>

          <Text style={[styles.permSectionTitle, { color: themeColors.muted }]}>
            {translate('devicePermissions', language).toUpperCase()}
          </Text>
          {permissionItems.map(item => {
            const pausedInApp = item.osGranted && !item.value;
            const badgeBg = item.value
              ? themeColors.incomeSoft
              : pausedInApp
                ? '#F59E0B26'
                : themeColors.inputBg;
            const badgeColor = item.value
              ? themeColors.income
              : pausedInApp
                ? '#F59E0B'
                : themeColors.muted;
            const badgeText = item.value
              ? translate('allowed', language)
              : pausedInApp
                ? 'Paused (OS On)'
                : translate('off', language);

            return (
              <View
                key={item.kind}
                style={[
                  styles.permCard,
                  {
                    backgroundColor: themeColors.surfaceElevated,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.permIcon,
                    { backgroundColor: themeColors.accentSoft },
                  ]}
                >
                  <Ionicons name={item.icon} size={20} color={themeColors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.permTitleRow}>
                    <Text style={[styles.permTitle, { color: themeColors.text }]}>
                      {item.title}
                    </Text>
                    <View style={[styles.permBadge, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.permBadgeText, { color: badgeColor }]}>
                        {badgeText}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.permDesc, { color: themeColors.muted }]}>
                    {item.desc}
                  </Text>
                  {pausedInApp && (
                    <Pressable
                      style={styles.osRevokeLinkWrap}
                      onPress={() => void openAppPermissionSettings()}
                    >
                      <Text
                        style={[
                          styles.osRevokeLink,
                          { color: themeColors.accent },
                        ]}
                      >
                        Turn off in Phone Settings →
                      </Text>
                    </Pressable>
                  )}
                  {item.kind === 'sms' && smsActive && (
                    <Pressable
                      style={[
                        styles.osRevokeLinkWrap,
                        smsSyncing && { opacity: 0.5 },
                      ]}
                      disabled={smsSyncing}
                      onPress={() => {
                        void AsyncStorage.removeItem(
                          'hisabbook.smsFullHistoryV2',
                        ).then(() => {
                          scheduleSmsSync();
                          showInfoToast(
                            'Re-scanning SMS',
                            'Importing last 2 years in background.',
                          );
                        });
                      }}
                    >
                      <Text
                        style={[
                          styles.osRevokeLink,
                          { color: themeColors.accent },
                        ]}
                      >
                        {smsSyncing
                          ? 'Scanning SMS history...'
                          : 'Re-scan last 2 years of SMS'}
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View style={styles.permSwitchSlot}>
                  {busyPermission === item.kind ? (
                    <ActivityIndicator size="small" color={themeColors.accent} />
                  ) : (
                    <Switch
                      value={item.value}
                      disabled={busyPermission !== null}
                      onValueChange={val =>
                        void handleTogglePermission(item.kind, val)
                      }
                      trackColor={{
                        false: themeColors.border,
                        true: themeColors.accentSoft,
                      }}
                      thumbColor={item.value ? themeColors.accent : themeColors.muted}
                    />
                  )}
                </View>
              </View>
            );
          })}

          <Text
            style={[
              styles.permSectionTitle,
              { color: themeColors.muted, marginTop: 8 },
            ]}
          >
            {translate('transactionControls', language).toUpperCase()}
          </Text>
          {txPermissionItems.map(item => (
            <View
              key={item.key}
              style={[
                styles.permCard,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.permIcon,
                  { backgroundColor: themeColors.accentSoft },
                ]}
              >
                <Ionicons name={item.icon} size={20} color={themeColors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.permTitleRow}>
                  <Text style={[styles.permTitle, { color: themeColors.text }]}>
                    {item.title}
                  </Text>
                  <View
                    style={[
                      styles.permBadge,
                      {
                        backgroundColor: item.value
                          ? themeColors.incomeSoft
                          : themeColors.inputBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.permBadgeText,
                        {
                          color: item.value
                            ? themeColors.income
                            : themeColors.muted,
                        },
                      ]}
                    >
                      {item.value
                        ? translate('allowed', language)
                        : translate('locked', language)}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.permDesc, { color: themeColors.muted }]}>
                  {item.desc}
                </Text>
              </View>
              <View style={styles.permSwitchSlot}>
                <Switch
                  value={item.value}
                  onValueChange={item.onToggle}
                  trackColor={{
                    false: themeColors.border,
                    true: themeColors.accentSoft,
                  }}
                  thumbColor={item.value ? themeColors.accent : themeColors.muted}
                />
              </View>
            </View>
          ))}

          <Pressable
            style={[
              styles.systemSettingsBtn,
              {
                backgroundColor: themeColors.inputBg,
                borderColor: themeColors.border,
              },
            ]}
            onPress={() => void openAppPermissionSettings()}
          >
            <Ionicons name="settings-outline" size={18} color={themeColors.accent} />
            <Text
              style={[styles.systemSettingsText, { color: themeColors.accent }]}
            >
              {translate('openSystemSettings', language)}
            </Text>
          </Pressable>
        </OverlaySheet>
      )}

      {/* Backup & Restore Overlay */}
      {backupModal && (
        <OverlaySheet
          visible
          title={translate('backupRestore', language)}
          onClose={() => setBackupModal(false)}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
        >
        <View
          style={[
            styles.folderBox,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.border,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.folderLabel, { color: themeColors.muted }]}>
              {translate('backupFolder', language)}
            </Text>
            <Text
              style={[styles.folderValue, { color: themeColors.text }]}
              numberOfLines={1}
            >
              {folderLabel}
            </Text>
          </View>
          <Pressable
            style={[
              styles.changeFolderBtn,
              { backgroundColor: themeColors.accentSoft },
            ]}
            onPress={() => void handleChooseFolder()}
          >
            <Text
              style={[styles.changeFolderText, { color: themeColors.accent }]}
            >
              {translate('changeFolder', language)}
            </Text>
          </Pressable>
        </View>

        <Pressable
          style={[
            styles.backupActionBtn,
            { backgroundColor: themeColors.accent },
          ]}
          onPress={() => void handleExportBackup()}
          disabled={backupBusy !== null}
        >
          {backupBusy === 'export' ? (
            <ActivityIndicator size="small" color={themeColors.accentText} />
          ) : (
            <Ionicons
              name="download-outline"
              size={20}
              color={themeColors.accentText}
            />
          )}
          <Text
            style={[styles.backupActionText, { color: themeColors.accentText }]}
          >
            {translate('exportBackup', language)}
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.backupActionBtn,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderWidth: 1,
              borderColor: themeColors.border,
            },
          ]}
          onPress={() => void handleImportFromDevice()}
          disabled={backupBusy !== null}
        >
          {backupBusy === 'restore' ? (
            <ActivityIndicator size="small" color={themeColors.accent} />
          ) : (
            <Ionicons
              name="folder-open-outline"
              size={20}
              color={themeColors.accent}
            />
          )}
          <Text style={[styles.backupActionText, { color: themeColors.text }]}>
            {translate('importFromDevice', language)}
          </Text>
        </Pressable>

        <Text style={[styles.savedTitle, { color: themeColors.muted }]}>
          {translate('savedBackups', language)} ({savedBackups.length})
        </Text>
        {savedBackups.length === 0 ? (
          <Text style={[styles.emptyBackups, { color: themeColors.muted }]}>
            No backups saved yet. Tap Export Backup to save your first backup into the Daily Hisaab folder.
          </Text>
        ) : (
          savedBackups.slice(0, 8).map(item => (
            <Pressable
              key={`${item.location}-${item.name}`}
              style={[
                styles.savedItem,
                {
                  backgroundColor: themeColors.surfaceElevated,
                  borderColor: themeColors.border,
                },
              ]}
              onPress={() => void handleRestoreSavedFile(item.uri)}
              disabled={backupBusy !== null}
            >
              <Ionicons
                name="document-text-outline"
                size={18}
                color={themeColors.accent}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.savedName, { color: themeColors.text }]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                <Text style={[styles.savedMeta, { color: themeColors.muted }]}>
                  {item.location === 'device' ? 'Device Daily Hisaab folder' : 'App storage'}
                  {item.size > 0 ? ` · ${Math.max(1, Math.round(item.size / 1024))} KB` : ''}
                </Text>
              </View>
              <Text style={[styles.restoreLink, { color: themeColors.accent }]}>
                Restore
              </Text>
            </Pressable>
          ))
        )}
        </OverlaySheet>
      )}

      {/* Privacy Policy Overlay */}
      {privacyModal && (
        <OverlaySheet
          visible
          title={translate('privacyPolicy', language)}
          onClose={() => setPrivacyModal(false)}
          themeColors={themeColors}
          maxWidth={modalMaxWidth}
        >
          <PolicySection
            title="1. 100% Offline Storage"
            body="Daily Hisaab does not have user accounts, remote servers, or cloud sync. All your transactions, budgets, notes, and receipt photos remain stored locally on this phone."
            themeColors={themeColors}
          />
          <PolicySection
            title="2. Financial SMS Reading"
            body="Only after you grant SMS permission, Daily Hisaab scans SMS locally on your device to detect bank and UPI debits or credits. OTPs, promo messages, and equity/demat approvals are ignored and messages are never uploaded anywhere."
            themeColors={themeColors}
          />
          <PolicySection
            title="3. Camera & Photos"
            body="Camera and Photos permissions are requested only when you choose to attach receipts or payment screenshots to a transaction. Copies are stored privately inside app storage."
            themeColors={themeColors}
          />
          <PolicySection
            title="4. Local Notifications"
            body="Notification permission is used solely for on-device monthly spending limit reminders."
            themeColors={themeColors}
          />
          <PolicySection
            title="5. Your Control & Deletion"
            body="You can enable or disable permissions anytime from Settings → Permissions or Android System Settings, export your own backup JSON to your Daily Hisaab folder, or delete any transaction permanently."
            themeColors={themeColors}
          />
        </OverlaySheet>
      )}

      {pendingRevoke !== null && (
        <ConfirmDialog
          visible
          title={`Turn off ${getPermTitle(pendingRevoke)}?`}
          message={`Daily Hisaab will stop using ${getPermTitle(pendingRevoke)} immediately. Because Android/iOS security does not allow apps to turn off Phone Settings automatically, tap "Phone Settings" if you also want to turn it off in system settings.`}
          confirmLabel="Phone Settings"
          secondaryLabel="Off in App Only"
          cancelLabel={translate('close', language)}
          onConfirm={() => {
            const target = pendingRevoke;
            setPendingRevoke(null);
            disableInAppOnly(target, true);
            void openAppPermissionSettings();
          }}
          onSecondary={() => {
            const target = pendingRevoke;
            setPendingRevoke(null);
            disableInAppOnly(target, false);
          }}
          onCancel={() => setPendingRevoke(null)}
        />
      )}

      {pendingBlocked !== null && (
        <ConfirmDialog
          visible
          title={`${getPermTitle(pendingBlocked)} blocked`}
          message={`You denied ${getPermTitle(pendingBlocked)} earlier. Open Phone Settings to turn it on, then return to Daily Hisaab.`}
          confirmLabel="Open Phone Settings"
          cancelLabel={translate('close', language)}
          onConfirm={() => {
            setPendingBlocked(null);
            void openAppPermissionSettings();
          }}
          onCancel={() => setPendingBlocked(null)}
        />
      )}

      {pendingRestore !== null && (
        <ConfirmDialog
          visible
          title={translate('restoreBackup', language)}
          message={`Found ${pendingRestore.transactions.length} transaction(s). Merge with existing records or replace everything?`}
          confirmLabel="Replace All"
          secondaryLabel="Merge"
          cancelLabel={translate('close', language)}
          destructive
          onConfirm={() => executeRestore('replace')}
          onSecondary={() => executeRestore('merge')}
          onCancel={() => setPendingRestore(null)}
        />
      )}
    </SafeAreaScreen>
  );
}

function PolicySection({
  title,
  body,
  themeColors,
}: {
  title: string;
  body: string;
  themeColors: ThemeColors;
}) {
  return (
    <View
      style={[
        styles.policyCard,
        {
          backgroundColor: themeColors.surfaceElevated,
          borderColor: themeColors.border,
        },
      ]}
    >
      <Text style={[styles.policyTitle, { color: themeColors.text }]}>
        {title}
      </Text>
      <Text style={[styles.policyBody, { color: themeColors.muted }]}>
        {body}
      </Text>
    </View>
  );
}

function OverlaySheet({
  visible,
  title,
  onClose,
  themeColors,
  maxWidth,
  loading = false,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  themeColors: ThemeColors;
  maxWidth?: number;
  loading?: boolean;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => {
      sub.remove();
    };
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <View style={styles.modalOverlay} pointerEvents="auto">
      <Pressable style={styles.modalBackdropTap} onPress={onClose} />
      <View
        style={[
          styles.modalSheet,
          {
            backgroundColor: themeColors.surface,
            borderColor: themeColors.border,
            paddingBottom: Math.max(24, 14 + insets.bottom),
          },
          maxWidth !== undefined && {
            maxWidth,
            width: '100%',
            alignSelf: 'center',
          },
        ]}
      >
        <View
          style={[styles.modalHandle, { backgroundColor: themeColors.border }]}
        />
        <View style={styles.modalHeader}>
          <View style={styles.modalTitleWrap}>
            <Text style={[styles.modalTitle, { color: themeColors.text }]}>
              {title}
            </Text>
            {loading && (
              <ActivityIndicator size="small" color={themeColors.accent} />
            )}
          </View>
          <Pressable onPress={onClose}>
            <Ionicons name="close" size={22} color={themeColors.text} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

function Option({
  label,
  selected,
  loading = false,
  disabled = false,
  themeColors,
  onPress,
}: {
  label: string;
  selected: boolean;
  loading?: boolean;
  disabled?: boolean;
  themeColors: ThemeColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[
        styles.option,
        {
          backgroundColor:
            selected || loading
              ? themeColors.accentSoft
              : themeColors.surfaceElevated,
        },
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text
        style={[
          styles.optionText,
          { color: selected || loading ? themeColors.accent : themeColors.text },
        ]}
      >
        {label}
      </Text>
      {loading ? (
        <ActivityIndicator size="small" color={themeColors.accent} />
      ) : (
        selected && (
          <Ionicons name="checkmark-circle" size={20} color={themeColors.accent} />
        )
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 100 },
  title: { fontSize: 24, fontWeight: '900', marginVertical: 16 },
  offline: {
    height: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  offlineText: { fontSize: 12, fontWeight: '700' },
  preferenceRow: {
    height: 72,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 14, fontWeight: '700' },
  subtitle: { fontSize: 11, marginTop: 3 },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#00000088',
    justifyContent: 'flex-end',
    zIndex: 1000,
    elevation: 20,
  },
  modalBackdropTap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    height: 46,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  modalDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  permCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  permIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  permTitle: { fontSize: 14, fontWeight: '800' },
  permBadge: {
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  permBadgeText: { fontSize: 10, fontWeight: '800' },
  permDesc: { fontSize: 11, lineHeight: 16, marginTop: 3 },
  osRevokeLinkWrap: {
    marginTop: 5,
    alignSelf: 'flex-start',
  },
  osRevokeLink: {
    fontSize: 11,
    fontWeight: '800',
  },
  permSwitchSlot: {
    width: 52,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  systemSettingsBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 8,
  },
  systemSettingsText: { fontSize: 14, fontWeight: '800' },
  folderBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  folderLabel: { fontSize: 11, fontWeight: '700' },
  folderValue: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  changeFolderBtn: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  changeFolderText: { fontSize: 12, fontWeight: '800' },
  backupActionBtn: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 10,
  },
  backupActionText: { fontSize: 14, fontWeight: '800' },
  savedTitle: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 6,
    marginBottom: 8,
  },
  emptyBackups: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 8,
  },
  savedItem: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  savedName: { fontSize: 12, fontWeight: '800' },
  savedMeta: { fontSize: 11, marginTop: 2 },
  restoreLink: { fontSize: 12, fontWeight: '800' },
  policyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    marginBottom: 10,
  },
  policyTitle: { fontSize: 14, fontWeight: '800', marginBottom: 4 },
  policyBody: { fontSize: 12, lineHeight: 18 },
  option: {
    height: 52,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  optionText: { fontSize: 14, fontWeight: '600' },
  themeOptionCard: {
    minHeight: 64,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  swatchRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchSplit: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '45%',
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  themeOptionName: { fontSize: 14, fontWeight: '800' },
  themeOptionSub: { fontSize: 11, marginTop: 2 },
  fontPreviewCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  fontPreviewTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  fontPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fontPreviewTitle: { fontWeight: '800' },
  fontPreviewMeta: { marginTop: 2 },
  fontPreviewAmount: { fontWeight: '900' },
  permSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  pinSetupWrap: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  pinDotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 10,
  },
  pinSetupDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  pinErrorText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10,
    minHeight: 18,
  },
  setupKeypad: {
    width: '100%',
    maxWidth: 300,
    gap: 10,
    marginTop: 8,
  },
  setupKeypadRow: {
    flexDirection: 'row',
    gap: 10,
  },
  setupKeyBtn: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setupKeyText: {
    fontSize: 20,
    fontWeight: '800',
  },
  setupCancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
