import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '../../utils/format';
import { Transaction } from '../../types/transaction';
import { LanguageCode } from '../../providers/AppPreferencesProvider';
import { scaleFont, ThemeColors } from '../../theme/colors';
import { translateCategory } from '../../utils/translations';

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

function formatRowDate(dateKey: string): string {
  const day = dateKey.slice(8, 10);
  const monthIdx = Number(dateKey.slice(5, 7)) - 1;
  const month = SHORT_MONTHS[monthIdx];
  return month ? `${day} ${month}` : dateKey;
}

type Props = {
  item: Transaction;
  themeColors: ThemeColors;
  language: LanguageCode;
  fontScale?: number;
  canEdit?: boolean;
  canDelete?: boolean;
  onView: (item: Transaction) => void;
  onEdit: (item: Transaction) => void;
  onDelete: (item: Transaction) => void;
};

function TransactionRow({
  item,
  themeColors,
  language,
  fontScale = 1,
  canEdit = true,
  canDelete = true,
  onView,
  onEdit,
  onDelete,
}: Props) {

  const translatedCategory = translateCategory(item.category, language);
  const displayTitle = item.title || translatedCategory;
  const showCategoryInMeta =
    Boolean(item.title) &&
    item.title!.toLowerCase() !== item.category.toLowerCase();
  const metaPrefix = showCategoryInMeta
    ? `${translatedCategory} · ${item.wallet}`
    : item.wallet;

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: themeColors.surface,
          borderColor: themeColors.border,
        },
      ]}
    >
      <Pressable
        style={styles.transaction}
        onPress={() => onView(item)}
        accessibilityLabel={`View ${displayTitle} transaction`}
      >
        <View style={[styles.icon, { backgroundColor: `${item.color}20` }]}>
          <Ionicons name={item.icon} size={21} color={item.color} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text
              style={[
                styles.category,
                {
                  color: themeColors.text,
                  fontSize: scaleFont(14, fontScale),
                },
              ]}
              numberOfLines={1}
            >
              {displayTitle}
            </Text>
            {item.source === 'sms' && (
              <Text
                style={[
                  styles.smsBadge,
                  {
                    color: themeColors.accent,
                    backgroundColor: themeColors.accentSoft,
                  },
                ]}
              >
                SMS
              </Text>
            )}
            {Boolean(item.attachments?.length) && (
              <View
                style={[
                  styles.attachBadge,
                  { backgroundColor: themeColors.surfaceElevated },
                ]}
              >
                <Ionicons
                  name="image-outline"
                  size={10}
                  color={themeColors.muted}
                />
                <Text
                  style={[styles.attachBadgeText, { color: themeColors.muted }]}
                >
                  {item.attachments!.length}
                </Text>
              </View>
            )}
          </View>
          <Text
            style={[
              styles.meta,
              {
                color: themeColors.muted,
                fontSize: scaleFont(11, fontScale),
              },
            ]}
            numberOfLines={1}
          >
            {metaPrefix} · {item.note}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text
            style={[
              styles.amount,
              {
                fontSize: scaleFont(13, fontScale),
                color:
                  item.type === 'income'
                    ? themeColors.income
                    : themeColors.expense,
              },
            ]}
          >
            {item.type === 'income' ? '+' : '-'}
            {formatMoney(item.amount)}
          </Text>
          <Text
            style={[
              styles.date,
              { color: themeColors.muted, fontSize: scaleFont(10, fontScale) },
            ]}
          >
            {formatRowDate(item.date)}
          </Text>
        </View>
      </Pressable>
      <Pressable
        style={[styles.action, !canEdit && styles.actionDisabled]}
        onPress={() => onEdit(item)}
        accessibilityLabel="Edit transaction"
        accessibilityHint={canEdit ? undefined : 'Editing disabled in permissions'}
      >
        <Ionicons name="create-outline" size={18} color={themeColors.muted} />
      </Pressable>
      <Pressable
        style={[styles.action, !canDelete && styles.actionDisabled]}
        onPress={() => onDelete(item)}
        accessibilityLabel="Delete transaction"
        accessibilityHint={
          canDelete ? undefined : 'Deleting disabled in permissions'
        }
      >
        <Ionicons name="trash-outline" size={18} color={themeColors.expense} />
      </Pressable>
    </View>
  );
}

export default React.memo(TransactionRow);

const styles = StyleSheet.create({
  row: {
    height: 80,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    marginBottom: 8,
    borderWidth: 1,
  },
  transaction: {
    flex: 1,
    height: 78,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
    paddingRight: 4,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  category: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  meta: { fontSize: 11, marginTop: 3 },
  smsBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    fontSize: 9,
    fontWeight: '800',
    overflow: 'hidden',
  },
  attachBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  attachBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  amount: { fontSize: 13, fontWeight: '800' },
  date: { fontSize: 10, marginTop: 4 },
  action: {
    width: 30,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDisabled: {
    opacity: 0.32,
  },
});
