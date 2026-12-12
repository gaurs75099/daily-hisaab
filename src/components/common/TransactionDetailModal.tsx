import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { scaleFont } from '../../theme/colors';
import { Transaction } from '../../types/transaction';
import { formatMoney } from '../../utils/format';
import { translate, translateCategory } from '../../utils/translations';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatDetailDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  const month = SHORT_MONTHS[Number(m) - 1];
  const dayNum = Number(d);
  if (!y || !month || Number.isNaN(dayNum)) return dateKey;
  return `${dayNum} ${month} ${y}`;
}

type Props = {
  visible: boolean;
  item: Transaction | null;
  onClose: () => void;
};

export default function TransactionDetailModal({
  visible,
  item,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { modalMaxWidth } = useResponsiveLayout();
  const { themeColors, language, fontScale } = useThemeAndLanguage();
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  if (!item) return null;

  const isIncome = item.type === 'income';
  const displayCategory = translateCategory(item.category, language);
  const displayTitle = item.title || displayCategory;
  const formattedDate = formatDetailDate(item.date);

  const handleClose = () => {
    setPreviewUri(null);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top + 16, 48) },
        ]}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              maxHeight: Math.max(360, windowHeight * 0.85),
            },
            modalMaxWidth !== undefined && {
              maxWidth: modalMaxWidth,
              width: '100%',
              alignSelf: 'center',
            },
          ]}
        >
          <View
            style={[
              styles.stickyHeader,
              { borderBottomColor: themeColors.border },
            ]}
          >
            <View
              style={[styles.handle, { backgroundColor: themeColors.border }]}
            />
            <View style={styles.header}>
              <Text
                style={[
                  styles.headerTitle,
                  { color: themeColors.text, fontSize: scaleFont(19, fontScale) },
                ]}
              >
                {translate('transactionDetails', language)}
              </Text>
              <Pressable
                style={[
                  styles.closeBtn,
                  { backgroundColor: themeColors.surfaceElevated },
                ]}
                onPress={handleClose}
                accessibilityLabel={translate('close', language)}
              >
                <Ionicons name="close" size={20} color={themeColors.text} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.heroCard}>
              <View
                style={[styles.heroIcon, { backgroundColor: `${item.color}22` }]}
              >
                <Ionicons name={item.icon} size={28} color={item.color} />
              </View>
              <Text
                style={[
                  styles.heroTitle,
                  { color: themeColors.text, fontSize: scaleFont(20, fontScale) },
                ]}
              >
                {displayTitle}
              </Text>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.typeBadge,
                    {
                      backgroundColor: isIncome
                        ? themeColors.incomeSoft
                        : themeColors.expenseSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.typeBadgeText,
                      {
                        color: isIncome
                          ? themeColors.income
                          : themeColors.expense,
                      },
                    ]}
                  >
                    {isIncome
                      ? translate('income', language)
                      : translate('expense', language)}
                  </Text>
                </View>
                {item.source === 'sms' && (
                  <View
                    style={[
                      styles.typeBadge,
                      { backgroundColor: themeColors.accentSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeBadgeText,
                        { color: themeColors.accent },
                      ]}
                    >
                      SMS
                    </Text>
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.heroAmount,
                  {
                    fontSize: scaleFont(30, fontScale),
                    color: isIncome
                      ? themeColors.income
                      : themeColors.expense,
                  },
                ]}
              >
                {isIncome ? '+' : '-'}
                {formatMoney(item.amount)}
              </Text>
            </View>

            <View
              style={[
                styles.detailCard,
                {
                  backgroundColor: themeColors.inputBg,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <DetailLine
                label={translate('category', language)}
                value={displayCategory}
                textColor={themeColors.text}
                mutedColor={themeColors.muted}
                borderColor={themeColors.border}
              />
              <DetailLine
                label={translate('wallet', language)}
                value={item.wallet}
                textColor={themeColors.text}
                mutedColor={themeColors.muted}
                borderColor={themeColors.border}
              />
              <DetailLine
                label={translate('date', language)}
                value={formattedDate}
                textColor={themeColors.text}
                mutedColor={themeColors.muted}
                borderColor={themeColors.border}
              />
              <DetailLine
                label={translate('source', language)}
                value={
                  item.source === 'sms'
                    ? translate('bankSms', language)
                    : translate('manual', language)
                }
                textColor={themeColors.text}
                mutedColor={themeColors.muted}
                borderColor="transparent"
              />
            </View>

            <Text style={[styles.sectionLabel, { color: themeColors.muted }]}>
              {translate('note', language)}
            </Text>
            <View
              style={[
                styles.noteBox,
                {
                  backgroundColor: themeColors.inputBg,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.noteText,
                  { color: themeColors.text, fontSize: scaleFont(14, fontScale) },
                ]}
              >
                {item.note}
              </Text>
            </View>

            {Boolean(item.attachments?.length) && (
              <>
                <Text style={[styles.sectionLabel, { color: themeColors.muted }]}>
                  {translate('photosScreenshots', language)} (
                  {item.attachments!.length})
                </Text>
                <View style={styles.thumbGrid}>
                  {item.attachments!.map((uri, index) => (
                    <Pressable
                      key={`${uri}-${index}`}
                      style={[
                        styles.thumbWrap,
                        {
                          backgroundColor: themeColors.inputBg,
                          borderColor: themeColors.border,
                        },
                      ]}
                      onPress={() => setPreviewUri(uri)}
                    >
                      <Image source={{ uri }} style={styles.thumbImage} />
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </ScrollView>

          <View
            style={[
              styles.stickyFooter,
              {
                borderTopColor: themeColors.border,
                paddingBottom: Math.max(20, 12 + insets.bottom),
              },
            ]}
          >
            <Pressable
              style={[
                styles.closeFooterBtn,
                { backgroundColor: themeColors.surfaceElevated },
              ]}
              onPress={handleClose}
            >
              <Text
                style={[styles.closeFooterText, { color: themeColors.text }]}
              >
                {translate('close', language)}
              </Text>
            </Pressable>
          </View>
        </View>

        {previewUri !== null && (
          <View style={styles.previewOverlay}>
            <View
              style={[
                styles.previewHeader,
                { paddingTop: Math.max(insets.top + 8, 24) },
              ]}
            >
              <Text style={styles.previewTitle}>
                {translate('photosScreenshots', language)}
              </Text>
              <Pressable
                style={styles.previewCloseBtn}
                onPress={() => setPreviewUri(null)}
              >
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </Pressable>
            </View>
            <Image
              source={{ uri: previewUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

function DetailLine({
  label,
  value,
  textColor,
  mutedColor,
  borderColor,
}: {
  label: string;
  value: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
}) {
  return (
    <View style={[styles.detailLine, { borderBottomColor: borderColor }]}>
      <Text style={[styles.detailLabel, { color: mutedColor }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: textColor }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000088',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    flexShrink: 1,
    overflow: 'hidden',
  },
  stickyHeader: {
    flexShrink: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    height: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800' },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: { flexShrink: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  heroCard: {
    alignItems: 'center',
    marginBottom: 18,
  },
  heroIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  typeBadge: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '900',
    marginTop: 10,
  },
  detailCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  detailLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  detailLabel: { fontSize: 13, fontWeight: '600' },
  detailValue: { fontSize: 13, fontWeight: '800' },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 6,
  },
  noteBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  noteText: {
    fontSize: 14,
    lineHeight: 20,
  },
  thumbGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  thumbWrap: {
    width: 82,
    height: 82,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  stickyFooter: {
    flexShrink: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  closeFooterBtn: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeFooterText: { fontSize: 15, fontWeight: '800' },
  previewOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000EE',
    zIndex: 50,
    justifyContent: 'space-between',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  previewTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  previewCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: { flex: 1, width: '100%' },
});
