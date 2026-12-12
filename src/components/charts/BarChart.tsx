import React, { useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { formatCompactMoney, TrendBucket } from '../../utils/analytics';
import { formatMoney } from '../../utils/format';

type Props = {
  buckets: TrendBucket[];
  colors: ThemeColors;
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  chartHeight?: number;
};

function BarChart({
  buckets,
  colors,
  selectedIndex,
  onSelectIndex,
  chartHeight = 176,
}: Props) {
  const [containerWidth, setContainerWidth] = useState(0);
  const barAreaHeight = Math.max(80, chartHeight - 20);

  const minColWidth = buckets.length > 7 ? 44 : 46;
  const contentWidth =
    containerWidth > 0
      ? Math.max(containerWidth, buckets.length * minColWidth)
      : 0;
  const isScrollable =
    containerWidth > 0 && contentWidth > containerWidth + 2;

  const barWidth =
    contentWidth > 0 && buckets.length > 0
      ? Math.max(
          6,
          Math.min(14, Math.floor((contentWidth / buckets.length) * 0.28)),
        )
      : 10;

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - containerWidth) > 1) {
      setContainerWidth(width);
    }
  };

  const safeIndex =
    buckets.length === 0
      ? 0
      : Math.max(0, Math.min(selectedIndex, buckets.length - 1));
  const selectedBucket = buckets[safeIndex];

  const maxValue = useMemo(() => {
    let max = 0;
    for (const bucket of buckets) {
      if (bucket.income > max) max = bucket.income;
      if (bucket.expense > max) max = bucket.expense;
    }
    return max > 0 ? max * 1.15 : 1000;
  }, [buckets]);

  const yLabels = [
    formatCompactMoney(maxValue),
    formatCompactMoney((maxValue * 2) / 3),
    formatCompactMoney(maxValue / 3),
    '₹0',
  ];

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendGroup}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.income }]} />
            <Text style={[styles.legendText, { color: colors.muted }]}>
              Income
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.expense }]} />
            <Text style={[styles.legendText, { color: colors.muted }]}>
              Expense
            </Text>
          </View>
        </View>
        <Text style={[styles.tapHint, { color: colors.muted }]}>
          {isScrollable ? 'Swipe ↔ · Tap to inspect' : 'Tap bar to inspect'}
        </Text>
      </View>

      {selectedBucket && (
        <View
          style={[
            styles.callout,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.calloutTop}>
            <Text style={[styles.calloutDate, { color: colors.text }]}>
              {selectedBucket.fullLabel}
            </Text>
            <Text style={[styles.calloutCount, { color: colors.muted }]}>
              {selectedBucket.count} txn{selectedBucket.count === 1 ? '' : 's'}
            </Text>
          </View>
          <View style={styles.calloutMetrics}>
            <Text style={[styles.calloutValue, { color: colors.income }]}>
              In: {formatMoney(selectedBucket.income)}
            </Text>
            <Text style={[styles.calloutValue, { color: colors.expense }]}>
              Out: {formatMoney(selectedBucket.expense)}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.chartRow}>
        <View style={[styles.yAxis, { height: chartHeight }]}>
          {yLabels.map((label, idx) => (
            <Text
              key={`${label}-${idx}`}
              style={[styles.yLabel, { color: colors.muted }]}
              numberOfLines={1}
            >
              {label}
            </Text>
          ))}
        </View>

        <View style={styles.scrollViewport} onLayout={handleLayout}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={isScrollable}
            bounces={false}
          >
            <View style={{ width: contentWidth || '100%' }}>
              <View style={[styles.plotArea, { height: chartHeight }]}>
                {[0, 1, 2, 3].map(idx => (
                  <View
                    key={idx}
                    pointerEvents="none"
                    style={[
                      styles.gridLine,
                      {
                        top:
                          idx === 3
                            ? chartHeight - 1
                            : 12 + (barAreaHeight / 3) * idx,
                        backgroundColor: colors.border,
                      },
                    ]}
                  />
                ))}

                <View style={styles.barsRow}>
                  {buckets.map((bucket, idx) => {
                    const isSelected = idx === safeIndex;
                    const incomeHeight =
                      bucket.income > 0
                        ? Math.max(6, (bucket.income / maxValue) * barAreaHeight)
                        : 2;
                    const expenseHeight =
                      bucket.expense > 0
                        ? Math.max(6, (bucket.expense / maxValue) * barAreaHeight)
                        : 2;

                    return (
                      <Pressable
                        key={bucket.key}
                        onPress={() => onSelectIndex(idx)}
                        style={[
                          styles.barGroupCol,
                          isSelected && {
                            backgroundColor: `${colors.surfaceElevated}88`,
                            borderRadius: 10,
                          },
                        ]}
                        accessibilityLabel={`Inspect ${bucket.fullLabel}`}
                      >
                        <View style={styles.barsPair}>
                          <View
                            style={[
                              styles.bar,
                              {
                                width: barWidth,
                                height: incomeHeight,
                                backgroundColor: colors.income,
                                opacity:
                                  bucket.income > 0 ? (isSelected ? 1 : 0.72) : 0.25,
                              },
                            ]}
                          />
                          <View
                            style={[
                              styles.bar,
                              {
                                width: barWidth,
                                height: expenseHeight,
                                backgroundColor: colors.expense,
                                opacity:
                                  bucket.expense > 0 ? (isSelected ? 1 : 0.72) : 0.25,
                              },
                            ]}
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.xAxisRow}>
                {buckets.map((bucket, idx) => {
                  const isSelected = idx === safeIndex;
                  return (
                    <Pressable
                      key={bucket.key}
                      style={styles.xLabelWrap}
                      onPress={() => onSelectIndex(idx)}
                    >
                      <Text
                        style={[
                          styles.xLabel,
                          {
                            color: isSelected ? colors.accent : colors.muted,
                            fontWeight: isSelected ? '800' : '600',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {bucket.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

export default React.memo(BarChart);

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  legendGroup: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, fontWeight: '700' },
  tapHint: { fontSize: 11, fontWeight: '600' },
  callout: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  calloutTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  calloutDate: { fontSize: 13, fontWeight: '800' },
  calloutCount: { fontSize: 11, fontWeight: '600' },
  calloutMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calloutValue: { fontSize: 12, fontWeight: '800' },
  chartRow: { flexDirection: 'row', alignItems: 'flex-start' },
  yAxis: {
    width: 48,
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingRight: 6,
  },
  yLabel: { fontSize: 10, fontWeight: '600', textAlign: 'right' },
  scrollViewport: { flex: 1 },
  plotArea: { width: '100%', position: 'relative' },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.6,
  },
  barsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: 1,
  },
  barGroupCol: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  barsPair: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  bar: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  xAxisRow: { flexDirection: 'row', marginTop: 8 },
  xLabelWrap: { flex: 1, alignItems: 'center' },
  xLabel: { fontSize: 11 },
});
