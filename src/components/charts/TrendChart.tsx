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

const TOP_PADDING = 14;
const BOTTOM_PADDING = 10;

function TrendChart({
  buckets,
  colors,
  selectedIndex,
  onSelectIndex,
  chartHeight = 176,
}: Props) {
  const [containerWidth, setContainerWidth] = useState(0);
  const usableHeight = Math.max(80, chartHeight - TOP_PADDING - BOTTOM_PADDING);

  const minColWidth = buckets.length > 7 ? 44 : 46;
  const contentWidth =
    containerWidth > 0
      ? Math.max(containerWidth, buckets.length * minColWidth)
      : 0;
  const isScrollable =
    containerWidth > 0 && contentWidth > containerWidth + 2;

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

  const points = useMemo(() => {
    if (contentWidth <= 0 || buckets.length === 0) return [];
    const colWidth = contentWidth / buckets.length;
    return buckets.map((bucket, idx) => {
      const x = colWidth * idx + colWidth / 2;
      const incomeY =
        TOP_PADDING + usableHeight - (bucket.income / maxValue) * usableHeight;
      const expenseY =
        TOP_PADDING + usableHeight - (bucket.expense / maxValue) * usableHeight;
      return {
        x,
        incomeY,
        expenseY,
        colWidth,
        bucket,
      };
    });
  }, [buckets, contentWidth, maxValue, usableHeight]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - containerWidth) > 1) {
      setContainerWidth(width);
    }
  };

  const yLabels = [
    formatCompactMoney(maxValue),
    formatCompactMoney((maxValue * 2) / 3),
    formatCompactMoney(maxValue / 3),
    '₹0',
  ];

  const renderLineSegment = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    key: string,
  ) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;

    return (
      <View
        key={key}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: midX - length / 2,
          top: midY - 1.25,
          width: length,
          height: 2.5,
          backgroundColor: color,
          borderRadius: 2,
          transform: [{ rotate: `${angle}deg` }],
        }}
      />
    );
  };

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendGroup}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.income }]} />
            <Text style={[styles.legendText, { color: colors.muted }]}>Income</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.expense }]} />
            <Text style={[styles.legendText, { color: colors.muted }]}>Expense</Text>
          </View>
        </View>
        <Text style={[styles.tapHint, { color: colors.muted }]}>
          {isScrollable ? 'Swipe ↔ · Tap to inspect' : 'Tap point to inspect'}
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
                            : TOP_PADDING + (usableHeight / 3) * idx,
                        backgroundColor: colors.border,
                      },
                    ]}
                  />
                ))}

                {points.map((pt, idx) => {
                  const isSelected = idx === safeIndex;
                  const barWidth = Math.max(5, Math.min(10, pt.colWidth * 0.22));
                  const incomeBarH = Math.max(
                    0,
                    TOP_PADDING + usableHeight - pt.incomeY,
                  );
                  const expenseBarH = Math.max(
                    0,
                    TOP_PADDING + usableHeight - pt.expenseY,
                  );
                  return (
                    <React.Fragment key={`bars-${pt.bucket.key}`}>
                      {isSelected && (
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            left: pt.x - pt.colWidth * 0.36,
                            top: 0,
                            width: pt.colWidth * 0.72,
                            height: chartHeight,
                            backgroundColor: colors.surfaceElevated,
                            opacity: 0.45,
                            borderRadius: 8,
                          }}
                        />
                      )}
                      {incomeBarH > 0 && (
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            left: pt.x - barWidth - 1.5,
                            top: pt.incomeY,
                            width: barWidth,
                            height: incomeBarH,
                            backgroundColor: colors.income,
                            opacity: isSelected ? 0.38 : 0.18,
                            borderTopLeftRadius: 3,
                            borderTopRightRadius: 3,
                          }}
                        />
                      )}
                      {expenseBarH > 0 && (
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            left: pt.x + 1.5,
                            top: pt.expenseY,
                            width: barWidth,
                            height: expenseBarH,
                            backgroundColor: colors.expense,
                            opacity: isSelected ? 0.38 : 0.18,
                            borderTopLeftRadius: 3,
                            borderTopRightRadius: 3,
                          }}
                        />
                      )}
                    </React.Fragment>
                  );
                })}

                {points.map((pt, idx) => {
                  if (idx === points.length - 1) return null;
                  const next = points[idx + 1];
                  return (
                    <React.Fragment key={`lines-${pt.bucket.key}`}>
                      {renderLineSegment(
                        pt.x,
                        pt.incomeY,
                        next.x,
                        next.incomeY,
                        colors.income,
                        `inc-${idx}`,
                      )}
                      {renderLineSegment(
                        pt.x,
                        pt.expenseY,
                        next.x,
                        next.expenseY,
                        colors.expense,
                        `exp-${idx}`,
                      )}
                    </React.Fragment>
                  );
                })}

                {points.map((pt, idx) => {
                  const isSelected = idx === safeIndex;
                  const dotSize = isSelected ? 11 : 7;
                  return (
                    <React.Fragment key={`dots-${pt.bucket.key}`}>
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: pt.x - dotSize / 2,
                          top: pt.incomeY - dotSize / 2,
                          width: dotSize,
                          height: dotSize,
                          borderRadius: dotSize / 2,
                          backgroundColor: colors.income,
                          borderWidth: isSelected ? 2 : 0,
                          borderColor: colors.surface,
                        }}
                      />
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: pt.x - dotSize / 2,
                          top: pt.expenseY - dotSize / 2,
                          width: dotSize,
                          height: dotSize,
                          borderRadius: dotSize / 2,
                          backgroundColor: colors.expense,
                          borderWidth: isSelected ? 2 : 0,
                          borderColor: colors.surface,
                        }}
                      />
                      <Pressable
                        onPress={() => onSelectIndex(idx)}
                        accessibilityLabel={`Inspect ${pt.bucket.fullLabel}`}
                        style={{
                          position: 'absolute',
                          left: idx * pt.colWidth,
                          top: 0,
                          width: pt.colWidth,
                          height: chartHeight,
                        }}
                      />
                    </React.Fragment>
                  );
                })}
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

export default React.memo(TrendChart);

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  legendGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tapHint: {
    fontSize: 11,
    fontWeight: '600',
  },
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
  calloutDate: {
    fontSize: 13,
    fontWeight: '800',
  },
  calloutCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  calloutMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calloutValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  yAxis: {
    width: 48,
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingRight: 6,
  },
  yLabel: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'right',
  },
  scrollViewport: {
    flex: 1,
  },
  plotArea: {
    width: '100%',
    position: 'relative',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.6,
  },
  xAxisRow: {
    flexDirection: 'row',
    marginTop: 8,
  },
  xLabelWrap: {
    flex: 1,
    alignItems: 'center',
  },
  xLabel: {
    fontSize: 11,
  },
});
