import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatCompactMoney } from '../../utils/analytics';
import { formatMoney } from '../../utils/format';

export type DonutDatum = {
  name: string;
  value: number;
  color: string;
};

type Props = {
  data: DonutDatum[];
  total: number;
  centerLabel?: string;
  size?: number;
  thickness?: number;
  centerTextColor: string;
  centerSubColor: string;
  emptyColor: string;
};

const SEGMENTS = 60;

function DonutChart({
  data,
  total,
  centerLabel = 'TOTAL',
  size = 148,
  thickness = 16,
  centerTextColor,
  centerSubColor,
  emptyColor,
}: Props) {
  const segmentColors = useMemo(() => {
    const valid = data.filter(item => item.value > 0);
    const sum = valid.reduce((acc, item) => acc + item.value, 0);
    if (sum <= 0 || valid.length === 0) {
      return Array.from({ length: SEGMENTS }, () => emptyColor);
    }

    const allocations = valid.map(item =>
      Math.max(1, Math.round((item.value / sum) * SEGMENTS)),
    );
    let allocatedTotal = allocations.reduce((acc, n) => acc + n, 0);

    while (allocatedTotal > SEGMENTS) {
      let maxIdx = 0;
      for (let i = 1; i < allocations.length; i += 1) {
        if (allocations[i] > allocations[maxIdx]) maxIdx = i;
      }
      if (allocations[maxIdx] <= 1) break;
      allocations[maxIdx] -= 1;
      allocatedTotal -= 1;
    }

    while (allocatedTotal < SEGMENTS) {
      allocations[0] += 1;
      allocatedTotal += 1;
    }

    const result: string[] = [];
    valid.forEach((item, idx) => {
      for (let count = 0; count < allocations[idx]; count += 1) {
        result.push(item.color);
      }
    });
    return result.slice(0, SEGMENTS);
  }, [data, emptyColor]);

  const innerSize = size - thickness * 2 - 8;

  const segmentGeometry = useMemo(() => {
    const r = (size - thickness) / 2;
    const c = size / 2;
    const w = Math.ceil((2 * Math.PI * r) / SEGMENTS) + 2;
    return Array.from({ length: SEGMENTS }, (_, index) => {
      const deg = index * (360 / SEGMENTS);
      const rad = ((-90 + deg) * Math.PI) / 180;
      const cx = c + r * Math.cos(rad);
      const cy = c + r * Math.sin(rad);
      return {
        left: cx - w / 2,
        top: cy - thickness / 2,
        width: w,
        height: thickness,
        transform: [{ rotate: `${deg}deg` }] as const,
      };
    });
  }, [size, thickness]);

  const formattedTotal =
    total >= 1_000_000 ? formatCompactMoney(total) : formatMoney(total);

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {segmentColors.map((color, index) => (
        <View
          key={index}
          style={[
            styles.segment,
            segmentGeometry[index],
            { backgroundColor: color },
          ]}
        />
      ))}
      <View
        style={[
          styles.centerContent,
          { width: innerSize, height: innerSize, borderRadius: innerSize / 2 },
        ]}
      >
        <Text
          style={[
            styles.totalText,
            { color: centerTextColor, fontSize: size >= 170 ? 20 : 15 },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formattedTotal}
        </Text>
        <Text
          style={[
            styles.labelText,
            { color: centerSubColor, fontSize: size >= 170 ? 11 : 9 },
          ]}
          numberOfLines={1}
        >
          {centerLabel}
        </Text>
      </View>
    </View>
  );
}

export default React.memo(DonutChart);

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    position: 'absolute',
    borderRadius: 2,
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  totalText: {
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  labelText: {
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },
});
