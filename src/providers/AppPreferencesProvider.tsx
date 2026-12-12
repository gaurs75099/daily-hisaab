import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getThemeColors,
  isDarkTheme,
  ResolvedThemeName,
  ThemeColors,
  ThemeName,
} from '../theme/colors';

export type { ResolvedThemeName, ThemeName };

export type FontScaleKey = 'small' | 'normal' | 'large' | 'xlarge';

export const FONT_SCALE_OPTIONS: {
  key: FontScaleKey;
  label: string;
  subtitle: string;
  multiplier: number;
}[] = [
  {
    key: 'small',
    label: 'Small',
    subtitle: 'Compact view (88%)',
    multiplier: 0.88,
  },
  {
    key: 'normal',
    label: 'Default',
    subtitle: 'Balanced readability (100%)',
    multiplier: 1.0,
  },
  {
    key: 'large',
    label: 'Large',
    subtitle: 'Easier reading (112%)',
    multiplier: 1.12,
  },
  {
    key: 'xlarge',
    label: 'Extra Large',
    subtitle: 'Maximum clarity (122%)',
    multiplier: 1.22,
  },
];

export type LanguageCode =
  | 'en' | 'hi' | 'pa' | 'ur' | 'bn' | 'as' | 'gu' | 'kn' | 'ks'
  | 'kok' | 'mai' | 'ml' | 'mni' | 'mr' | 'ne' | 'or' | 'sa'
  | 'sat' | 'sd' | 'ta' | 'te' | 'doi' | 'brx';

export const languages: { code: LanguageCode; native: string; english: string }[] = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { code: 'ur', native: 'اردو', english: 'Urdu' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali' },
  { code: 'as', native: 'অসমীয়া', english: 'Assamese' },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ks', native: 'کٲشُر', english: 'Kashmiri' },
  { code: 'kok', native: 'कोंकणी', english: 'Konkani' },
  { code: 'mai', native: 'मैथिली', english: 'Maithili' },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam' },
  { code: 'mni', native: 'মৈতৈলোন', english: 'Manipuri' },
  { code: 'mr', native: 'मराठी', english: 'Marathi' },
  { code: 'ne', native: 'नेपाली', english: 'Nepali' },
  { code: 'or', native: 'ଓଡ଼ିଆ', english: 'Odia' },
  { code: 'sa', native: 'संस्कृतम्', english: 'Sanskrit' },
  { code: 'sat', native: 'ᱥᱟᱱᱛᱟᱞᱤ', english: 'Santali' },
  { code: 'sd', native: 'سنڌي', english: 'Sindhi' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil' },
  { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'doi', native: 'डोगरी', english: 'Dogri' },
  { code: 'brx', native: 'बोड़ो', english: 'Bodo' },
];

type ThemeLanguageContextValue = {
  theme: ThemeName;
  resolvedTheme: ResolvedThemeName;
  themeColors: ThemeColors;
  language: LanguageCode;
  isDark: boolean;
  fontScaleKey: FontScaleKey;
  fontScale: number;
  setTheme: (theme: ThemeName) => void;
  setLanguage: (language: LanguageCode) => void;
  setFontScaleKey: (key: FontScaleKey) => void;
};

type PermissionPrefsContextValue = {
  smsEnabled: boolean;
  notificationsEnabled: boolean;
  cameraEnabled: boolean;
  photosEnabled: boolean;
  canViewTransactions: boolean;
  canEditTransactions: boolean;
  canDeleteTransactions: boolean;
  setSmsEnabled: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setCameraEnabled: (enabled: boolean) => void;
  setPhotosEnabled: (enabled: boolean) => void;
  setCanViewTransactions: (enabled: boolean) => void;
  setCanEditTransactions: (enabled: boolean) => void;
  setCanDeleteTransactions: (enabled: boolean) => void;
};

type PreferencesContextValue = ThemeLanguageContextValue &
  PermissionPrefsContextValue;

const ThemeLanguageContext = createContext<ThemeLanguageContextValue | null>(
  null,
);
const PermissionPrefsContext =
  createContext<PermissionPrefsContextValue | null>(null);

const THEME_KEY = 'hisabbook.theme';
const LANGUAGE_KEY = 'hisabbook.language';
const FONT_SCALE_KEY = 'hisabbook.fontScale';
const SMS_ENABLED_KEY = 'hisabbook.smsEnabled';
const NOTIF_ENABLED_KEY = 'hisabbook.notificationsEnabled';
const CAMERA_ENABLED_KEY = 'hisabbook.cameraEnabled';
const PHOTOS_ENABLED_KEY = 'hisabbook.photosEnabled';
const CAN_VIEW_TX_KEY = 'hisabbook.canViewTransactions';
const CAN_EDIT_TX_KEY = 'hisabbook.canEditTransactions';
const CAN_DELETE_TX_KEY = 'hisabbook.canDeleteTransactions';

const VALID_THEMES = new Set<ThemeName>([
  'system',
  'dark',
  'light',
  'midnight',
  'royal',
  'sunset',
]);

const VALID_FONT_SCALES = new Set<FontScaleKey>([
  'small',
  'normal',
  'large',
  'xlarge',
]);

export function AppPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme();
  const [theme, setThemeState] = useState<ThemeName>('system');
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [fontScaleKey, setFontScaleKeyState] = useState<FontScaleKey>('normal');
  const [smsEnabled, setSmsEnabledState] = useState(true);
  const [notificationsEnabled, setNotificationsEnabledState] = useState(true);
  const [cameraEnabled, setCameraEnabledState] = useState(true);
  const [photosEnabled, setPhotosEnabledState] = useState(true);
  const [canViewTransactions, setCanViewTransactionsState] = useState(true);
  const [canEditTransactions, setCanEditTransactionsState] = useState(true);
  const [canDeleteTransactions, setCanDeleteTransactionsState] = useState(true);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(THEME_KEY),
      AsyncStorage.getItem(LANGUAGE_KEY),
      AsyncStorage.getItem(FONT_SCALE_KEY),
      AsyncStorage.getItem(SMS_ENABLED_KEY),
      AsyncStorage.getItem(NOTIF_ENABLED_KEY),
      AsyncStorage.getItem(CAMERA_ENABLED_KEY),
      AsyncStorage.getItem(PHOTOS_ENABLED_KEY),
      AsyncStorage.getItem(CAN_VIEW_TX_KEY),
      AsyncStorage.getItem(CAN_EDIT_TX_KEY),
      AsyncStorage.getItem(CAN_DELETE_TX_KEY),
    ]).then(
      ([
        savedTheme,
        savedLanguage,
        savedFontScale,
        savedSms,
        savedNotif,
        savedCamera,
        savedPhotos,
        savedCanView,
        savedCanEdit,
        savedCanDelete,
      ]) => {
        if (savedTheme && VALID_THEMES.has(savedTheme as ThemeName)) {
          setThemeState(savedTheme as ThemeName);
        }
        if (savedLanguage) setLanguageState(savedLanguage as LanguageCode);
        if (
          savedFontScale &&
          VALID_FONT_SCALES.has(savedFontScale as FontScaleKey)
        ) {
          setFontScaleKeyState(savedFontScale as FontScaleKey);
        }
        if (savedSms === 'false') setSmsEnabledState(false);
        if (savedNotif === 'false') setNotificationsEnabledState(false);
        if (savedCamera === 'false') setCameraEnabledState(false);
        if (savedPhotos === 'false') setPhotosEnabledState(false);
        if (savedCanView === 'false') setCanViewTransactionsState(false);
        if (savedCanEdit === 'false') setCanEditTransactionsState(false);
        if (savedCanDelete === 'false') setCanDeleteTransactionsState(false);
      },
    );
  }, []);

  const setTheme = useCallback((value: ThemeName) => {
    setThemeState(value);
    void AsyncStorage.setItem(THEME_KEY, value);
  }, []);

  const setLanguage = useCallback((value: LanguageCode) => {
    setLanguageState(value);
    void AsyncStorage.setItem(LANGUAGE_KEY, value);
  }, []);

  const setFontScaleKey = useCallback((value: FontScaleKey) => {
    setFontScaleKeyState(value);
    void AsyncStorage.setItem(FONT_SCALE_KEY, value);
  }, []);

  const setSmsEnabled = useCallback((enabled: boolean) => {
    setSmsEnabledState(enabled);
    void AsyncStorage.setItem(SMS_ENABLED_KEY, enabled ? 'true' : 'false');
  }, []);

  const setNotificationsEnabled = useCallback((enabled: boolean) => {
    setNotificationsEnabledState(enabled);
    void AsyncStorage.setItem(NOTIF_ENABLED_KEY, enabled ? 'true' : 'false');
  }, []);

  const setCameraEnabled = useCallback((enabled: boolean) => {
    setCameraEnabledState(enabled);
    void AsyncStorage.setItem(CAMERA_ENABLED_KEY, enabled ? 'true' : 'false');
  }, []);

  const setPhotosEnabled = useCallback((enabled: boolean) => {
    setPhotosEnabledState(enabled);
    void AsyncStorage.setItem(PHOTOS_ENABLED_KEY, enabled ? 'true' : 'false');
  }, []);

  const setCanViewTransactions = useCallback((enabled: boolean) => {
    setCanViewTransactionsState(enabled);
    void AsyncStorage.setItem(CAN_VIEW_TX_KEY, enabled ? 'true' : 'false');
  }, []);

  const setCanEditTransactions = useCallback((enabled: boolean) => {
    setCanEditTransactionsState(enabled);
    void AsyncStorage.setItem(CAN_EDIT_TX_KEY, enabled ? 'true' : 'false');
  }, []);

  const setCanDeleteTransactions = useCallback((enabled: boolean) => {
    setCanDeleteTransactionsState(enabled);
    void AsyncStorage.setItem(CAN_DELETE_TX_KEY, enabled ? 'true' : 'false');
  }, []);

  const resolvedTheme: ResolvedThemeName =
    theme === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : theme;
  const isDark = isDarkTheme(resolvedTheme);
  const themeColors = useMemo(
    () => getThemeColors(resolvedTheme),
    [resolvedTheme],
  );
  const fontScale =
    FONT_SCALE_OPTIONS.find(item => item.key === fontScaleKey)?.multiplier ??
    1.0;

  const themeLangValue = useMemo<ThemeLanguageContextValue>(
    () => ({
      theme,
      resolvedTheme,
      themeColors,
      language,
      isDark,
      fontScaleKey,
      fontScale,
      setTheme,
      setLanguage,
      setFontScaleKey,
    }),
    [
      theme,
      resolvedTheme,
      themeColors,
      language,
      isDark,
      fontScaleKey,
      fontScale,
      setTheme,
      setLanguage,
      setFontScaleKey,
    ],
  );

  const permissionPrefsValue = useMemo<PermissionPrefsContextValue>(
    () => ({
      smsEnabled,
      notificationsEnabled,
      cameraEnabled,
      photosEnabled,
      canViewTransactions,
      canEditTransactions,
      canDeleteTransactions,
      setSmsEnabled,
      setNotificationsEnabled,
      setCameraEnabled,
      setPhotosEnabled,
      setCanViewTransactions,
      setCanEditTransactions,
      setCanDeleteTransactions,
    }),
    [
      smsEnabled,
      notificationsEnabled,
      cameraEnabled,
      photosEnabled,
      canViewTransactions,
      canEditTransactions,
      canDeleteTransactions,
      setSmsEnabled,
      setNotificationsEnabled,
      setCameraEnabled,
      setPhotosEnabled,
      setCanViewTransactions,
      setCanEditTransactions,
      setCanDeleteTransactions,
    ],
  );

  return (
    <ThemeLanguageContext.Provider value={themeLangValue}>
      <PermissionPrefsContext.Provider value={permissionPrefsValue}>
        {children}
      </PermissionPrefsContext.Provider>
    </ThemeLanguageContext.Provider>
  );
}

export const useThemeAndLanguage = (): ThemeLanguageContextValue => {
  const context = useContext(ThemeLanguageContext);
  if (!context) {
    throw new Error(
      'useThemeAndLanguage must be used inside AppPreferencesProvider',
    );
  }
  return context;
};

export const usePermissionPreferences = (): PermissionPrefsContextValue => {
  const context = useContext(PermissionPrefsContext);
  if (!context) {
    throw new Error(
      'usePermissionPreferences must be used inside AppPreferencesProvider',
    );
  }
  return context;
};

export const useAppPreferences = (): PreferencesContextValue => {
  const themeLang = useThemeAndLanguage();
  const permPrefs = usePermissionPreferences();
  return useMemo(
    () => ({
      ...themeLang,
      ...permPrefs,
    }),
    [themeLang, permPrefs],
  );
};
