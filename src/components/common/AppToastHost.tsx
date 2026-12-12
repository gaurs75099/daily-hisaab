import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Toast, { ToastConfig, ToastConfigParams } from 'react-native-toast-message';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';
import { ThemeColors } from '../../theme/colors';

function ToastCard({
  params,
  accentColor,
  iconName,
  themeColors,
}: {
  params: ToastConfigParams<unknown>;
  accentColor: string;
  iconName: keyof typeof Ionicons.glyphMap;
  themeColors: ThemeColors;
}) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: themeColors.surface,
          borderColor: themeColors.border,
          borderLeftColor: accentColor,
        },
      ]}
    >
      <View
        style={[styles.iconWrap, { backgroundColor: `${accentColor}22` }]}
      >
        <Ionicons name={iconName} size={20} color={accentColor} />
      </View>
      <View style={styles.textWrap}>
        {Boolean(params.text1) && (
          <Text
            style={[styles.title, { color: themeColors.text }]}
            numberOfLines={2}
          >
            {params.text1}
          </Text>
        )}
        {Boolean(params.text2) && (
          <Text
            style={[styles.message, { color: themeColors.muted }]}
            numberOfLines={3}
          >
            {params.text2}
          </Text>
        )}
      </View>
    </View>
  );
}

export default function AppToastHost() {
  const insets = useSafeAreaInsets();
  const { themeColors } = useThemeAndLanguage();

  const toastConfig = useMemo<ToastConfig>(
    () => ({
      success: params => (
        <ToastCard
          params={params}
          accentColor={themeColors.income}
          iconName="checkmark-circle"
          themeColors={themeColors}
        />
      ),
      error: params => (
        <ToastCard
          params={params}
          accentColor={themeColors.expense}
          iconName="alert-circle"
          themeColors={themeColors}
        />
      ),
      info: params => (
        <ToastCard
          params={params}
          accentColor="#38BDF8"
          iconName="information-circle"
          themeColors={themeColors}
        />
      ),
    }),
    [themeColors],
  );

  return (
    <Toast
      config={toastConfig}
      position="top"
      topOffset={Math.max(insets.top + 10, 20)}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    width: '92%',
    maxWidth: 440,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 12,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
  },
  message: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
});
