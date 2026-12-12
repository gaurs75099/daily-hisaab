import React, { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  secondaryLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
};

export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  secondaryLabel,
  destructive = false,
  onConfirm,
  onSecondary,
  onCancel,
}: Props) {
  const { themeColors } = useThemeAndLanguage();

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancel();
      return true;
    });
    return () => {
      sub.remove();
    };
  }, [visible, onCancel]);

  if (!visible) return null;

  return (
    <View style={styles.overlay} pointerEvents="auto">
      <Pressable style={styles.backdropTap} onPress={onCancel} />
      <View
        style={[
          styles.card,
          {
            backgroundColor: themeColors.surface,
            borderColor: themeColors.border,
          },
        ]}
      >
        <Text style={[styles.title, { color: themeColors.text }]}>
          {title}
        </Text>
        <Text style={[styles.message, { color: themeColors.muted }]}>
          {message}
        </Text>

        <View style={styles.actions}>
          <Pressable
            style={[
              styles.btn,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.border,
                borderWidth: 1,
              },
            ]}
            onPress={onCancel}
          >
            <Text style={[styles.btnText, { color: themeColors.text }]}>
              {cancelLabel}
            </Text>
          </Pressable>

          {Boolean(secondaryLabel && onSecondary) && (
            <Pressable
              style={[
                styles.btn,
                {
                  backgroundColor: themeColors.accentSoft,
                  borderColor: `${themeColors.accent}44`,
                  borderWidth: 1,
                },
              ]}
              onPress={onSecondary}
            >
              <Text style={[styles.btnText, { color: themeColors.accent }]}>
                {secondaryLabel}
              </Text>
            </Pressable>
          )}

          <Pressable
            style={[
              styles.btn,
              {
                backgroundColor: destructive
                  ? themeColors.danger
                  : themeColors.accent,
              },
            ]}
            onPress={onConfirm}
          >
            <Text
              style={[
                styles.btnText,
                {
                  color: destructive ? '#FFFFFF' : themeColors.accentText,
                },
              ]}
            >
              {confirmLabel}
            </Text>
          </Pressable>
        </View>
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
    backgroundColor: '#00000088',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
    zIndex: 1200,
    elevation: 25,
  },
  backdropTap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
  },
  message: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 18,
  },
  btn: {
    minWidth: 82,
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
