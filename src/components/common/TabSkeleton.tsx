import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { ThemeColors } from '../../theme/colors';
import SafeAreaScreen from '../SafeAreaScreen';

export type TabSkeletonVariant = 'home' | 'history' | 'reports' | 'settings';

type Props = {
  variant: TabSkeletonVariant;
  themeColors: ThemeColors;
};

export default function TabSkeleton({ variant, themeColors }: Props) {
  const { contentPadding } = useResponsiveLayout();
  const [pulse] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse]);

  const cardStyle = [
    styles.block,
    {
      backgroundColor: themeColors.surface,
      borderColor: themeColors.border,
      borderWidth: 1,
      opacity: pulse,
    },
  ];
  const barStyle = [
    styles.bar,
    { backgroundColor: themeColors.surfaceElevated, opacity: pulse },
  ];

  return (
    <SafeAreaScreen style={{ backgroundColor: themeColors.bg }}>
      <View style={[styles.wrap, { paddingHorizontal: contentPadding }]}>
        {variant === 'home' && (
          <>
            <View style={styles.headerRow}>
              <View>
                <Animated.View style={[barStyle, { width: 130, height: 26 }]} />
                <Animated.View
                  style={[barStyle, { width: 170, height: 12, marginTop: 8 }]}
                />
              </View>
              <View style={styles.circleRow}>
                <Animated.View
                  style={[barStyle, { width: 40, height: 40, borderRadius: 20 }]}
                />
                <Animated.View
                  style={[barStyle, { width: 40, height: 40, borderRadius: 20 }]}
                />
              </View>
            </View>
            <Animated.View style={[cardStyle, { height: 176, marginTop: 6 }]} />
            <Animated.View style={[cardStyle, { height: 164, marginTop: 14 }]} />
            {[0, 1, 2, 3].map(idx => (
              <Animated.View
                key={idx}
                style={[cardStyle, { height: 76, marginTop: 10 }]}
              />
            ))}
          </>
        )}

        {variant === 'history' && (
          <>
            <Animated.View
              style={[barStyle, { width: 150, height: 26, marginTop: 10 }]}
            />
            <Animated.View
              style={[cardStyle, { height: 46, marginTop: 14, marginBottom: 14 }]}
            />
            {[0, 1, 2, 3, 4, 5, 6].map(idx => (
              <Animated.View
                key={idx}
                style={[cardStyle, { height: 76, marginBottom: 10 }]}
              />
            ))}
          </>
        )}

        {variant === 'reports' && (
          <>
            <Animated.View
              style={[barStyle, { width: 140, height: 26, marginTop: 10 }]}
            />
            <Animated.View style={[cardStyle, { height: 44, marginTop: 14 }]} />
            <Animated.View style={[cardStyle, { height: 44, marginTop: 10 }]} />
            <View style={styles.threeRow}>
              {[0, 1, 2].map(idx => (
                <Animated.View
                  key={idx}
                  style={[cardStyle, { flex: 1, height: 64 }]}
                />
              ))}
            </View>
            <Animated.View style={[cardStyle, { height: 240, marginTop: 14 }]} />
            <View style={styles.twoRow}>
              <Animated.View style={[cardStyle, { flex: 1, height: 112 }]} />
              <Animated.View style={[cardStyle, { flex: 1, height: 112 }]} />
            </View>
          </>
        )}

        {variant === 'settings' && (
          <>
            <Animated.View
              style={[barStyle, { width: 130, height: 26, marginVertical: 16 }]}
            />
            <Animated.View
              style={[cardStyle, { height: 42, marginBottom: 12 }]}
            />
            {[0, 1, 2, 3, 4, 5].map(idx => (
              <Animated.View
                key={idx}
                style={[cardStyle, { height: 72, marginBottom: 10 }]}
              />
            ))}
          </>
        )}
      </View>
    </SafeAreaScreen>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingTop: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  circleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  threeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  twoRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  block: {
    borderRadius: 18,
  },
  bar: {
    borderRadius: 10,
  },
});
