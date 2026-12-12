import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LanguageCode } from '../../providers/AppPreferencesProvider';
import { ThemeColors } from '../../theme/colors';
import { CategorySlice } from '../../utils/analytics';
import { formatMoney } from '../../utils/format';
import { translateCategory } from '../../utils/translations';

type Props = {
  items: CategorySlice[];
  colors: ThemeColors;
  language: LanguageCode;
};

function HorizontalBarChart({ items, colors, language }: Props) {
  const maxVal = items.length > 0 ? Math.max(...items.map(item => item.total), 1) : 1;

  return (
    <View style={styles.list}>
      {items.map(item => {
        const widthPct = Math.min(100, Math.max(4, (item.total / maxVal) * 100));
        return (
          <View key={item.name} style={styles.row}>
            <View style={styles.rowHeader}>
              <View style={styles.left}>
                <View
                  style={[styles.iconWrap, { backgroundColor: `${item.color}20` }]}
                >
                  <Ionicons name={item.icon} size={16} color={item.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.name, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {translateCategory(item.name, language)}
                  </Text>
                  <Text style={[styles.count, { color: colors.muted }]}>
                    {item.count} txn{item.count === 1 ? '' : 's'}
                  </Text>
                </View>
              </View>
              <View style={styles.right}>
                <Text style={[styles.amount, { color: colors.text }]}>
                  {formatMoney(item.total)}
                </Text>
                <View
                  style={[
                    styles.pctBadge,
                    { backgroundColor: colors.surfaceElevated },
                  ]}
                >
                  <Text style={[styles.pctText, { color: colors.muted }]}>
                    {item.percentage}%
                  </Text>
                </View>
              </View>
            </View>
            <View
              style={[
                styles.track,
                { backgroundColor: colors.surfaceElevated },
              ]}
            >
              <View
                style={[
                  styles.fill,
                  { width: `${widthPct}%`, backgroundColor: item.color },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

export default React.memo(HorizontalBarChart);

const styles = StyleSheet.create({
  list: { gap: 14 },
  row: { gap: 7 },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 13, fontWeight: '800' },
  count: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  right: { alignItems: 'flex-end', gap: 3 },
  amount: { fontSize: 14, fontWeight: '900' },
  pctBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  pctText: { fontSize: 10, fontWeight: '700' },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});
