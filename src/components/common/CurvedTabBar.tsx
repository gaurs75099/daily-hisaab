import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useThemeAndLanguage } from '../../providers/AppPreferencesProvider';
import { scaleFont, ThemeColors } from '../../theme/colors';

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

const BAR_HEIGHT = 64;
const CIRCLE_SIZE = 58;
const NOTCH_HALF = 38;
const SHOULDER_RADIUS = 18;

function getRouteIcon(
  name: string,
  focused: boolean,
): keyof typeof Ionicons.glyphMap {
  switch (name) {
    case 'index':
      return focused ? 'home' : 'home-outline';
    case 'history':
      return focused ? 'receipt' : 'receipt-outline';
    case 'reports':
      return focused ? 'stats-chart' : 'stats-chart-outline';
    case 'settings':
      return focused ? 'settings' : 'settings-outline';
    default:
      return focused ? 'ellipse' : 'ellipse-outline';
  }
}

type TabButtonProps = {
  routeName: string;
  label: string;
  isFocused: boolean;
  themeColors: ThemeColors;
  fontScale: number;
  accessibilityLabel?: string;
  onPress: () => void;
  onLongPress: () => void;
};

function CurvedTabButton({
  routeName,
  label,
  isFocused,
  themeColors,
  fontScale,
  accessibilityLabel,
  onPress,
  onLongPress,
}: TabButtonProps) {
  const [focusAnim] = useState(() => new Animated.Value(isFocused ? 1 : 0));

  useEffect(() => {
    const anim = Animated.timing(focusAnim, {
      toValue: isFocused ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [focusAnim, isFocused]);

  const opacity = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const translateY = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 12],
  });
  const scale = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.8],
  });

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel || label}
      style={styles.tabPressable}
    >
      <Animated.View
        style={[
          styles.tabInner,
          {
            opacity,
            transform: [{ translateY }, { scale }],
          },
        ]}
      >
        <View
          style={[
            styles.inactiveIconRing,
            { borderColor: `${themeColors.muted}44` },
          ]}
        >
          <Ionicons
            name={getRouteIcon(routeName, false)}
            size={19}
            color={themeColors.muted}
          />
        </View>
        <Text
          style={[
            styles.tabLabel,
            {
              color: themeColors.muted,
              fontSize: scaleFont(11, fontScale),
            },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export default function CurvedTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: TabBarProps) {
  const { isDark, themeColors, fontScale } = useThemeAndLanguage();
  const { width: windowWidth } = useWindowDimensions();

  const [barWidth, setBarWidth] = useState(windowWidth);
  const effectiveWidth = barWidth > 0 ? barWidth : windowWidth;
  const tabCount = Math.max(1, state.routes.length);
  const tabWidth = effectiveWidth / tabCount;
  const targetCenterX = tabWidth * state.index + tabWidth / 2;

  const [slideAnim] = useState(() => new Animated.Value(targetCenterX));
  const [circleScale] = useState(() => new Animated.Value(1));
  const [iconLift] = useState(() => new Animated.Value(0));
  const lastIndexRef = useRef(state.index);
  const lastWidthRef = useRef(effectiveWidth);

  useEffect(() => {
    if (lastWidthRef.current !== effectiveWidth) {
      lastWidthRef.current = effectiveWidth;
      slideAnim.setValue(targetCenterX);
    }
    if (lastIndexRef.current === state.index) return;
    lastIndexRef.current = state.index;
    circleScale.setValue(0.82);
    iconLift.setValue(6);

    const anim = Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: targetCenterX,
        tension: 72,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.spring(circleScale, {
        toValue: 1,
        tension: 95,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.spring(iconLift, {
        toValue: 0,
        tension: 90,
        friction: 8,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [
    circleScale,
    effectiveWidth,
    iconLift,
    slideAnim,
    state.index,
    targetCenterX,
  ]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured > 0 && Math.abs(measured - barWidth) > 1) {
      setBarWidth(measured);
    }
  };

  const activeRoute = state.routes[state.index];
  const barBg = isDark ? themeColors.surfaceElevated : themeColors.surface;
  const shoulderSpan = effectiveWidth + 80;

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.outer,
        {
          height: BAR_HEIGHT + insets.bottom,
          backgroundColor: themeColors.bg,
        },
      ]}
    >
      {/* Clipped C1-Smooth Curved-Notch Background */}
      <View style={styles.clippedLayer} pointerEvents="none">
        <Animated.View
          style={[
            styles.slidingRig,
            { transform: [{ translateX: slideAnim }] },
          ]}
        >
          <View
            style={{
              position: 'absolute',
              left: -shoulderSpan,
              width: shoulderSpan * 2,
              top: SHOULDER_RADIUS,
              bottom: 0,
              backgroundColor: barBg,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: -shoulderSpan - NOTCH_HALF,
              width: shoulderSpan,
              top: 0,
              bottom: 0,
              backgroundColor: barBg,
              borderTopRightRadius: SHOULDER_RADIUS,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: NOTCH_HALF,
              width: shoulderSpan,
              top: 0,
              bottom: 0,
              backgroundColor: barBg,
              borderTopLeftRadius: SHOULDER_RADIUS,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: -NOTCH_HALF,
              top: -20,
              width: NOTCH_HALF * 2,
              height: 62,
              borderBottomLeftRadius: NOTCH_HALF,
              borderBottomRightRadius: NOTCH_HALF,
              backgroundColor: themeColors.bg,
            }}
          />
        </Animated.View>
      </View>

      {/* Floating Elevated Active Circle */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.floatingCircle,
          {
            backgroundColor: themeColors.accent,
            borderColor: themeColors.bg,
            transform: [{ translateX: slideAnim }, { scale: circleScale }],
          },
        ]}
      >
        <Animated.View style={{ transform: [{ translateY: iconLift }] }}>
          <Ionicons
            name={getRouteIcon(activeRoute?.name || 'index', true)}
            size={26}
            color={themeColors.accentText}
          />
        </Animated.View>
      </Animated.View>

      {/* Interactive Tab Buttons Row */}
      <View style={styles.tabsRow}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
                ? options.title
                : route.name;
          const isFocused = state.index === index;

          const handlePress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const handleLongPress = () => {
            emitter.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <CurvedTabButton
              key={route.key}
              routeName={route.name}
              label={label}
              isFocused={isFocused}
              themeColors={themeColors}
              fontScale={fontScale}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              onPress={handlePress}
              onLongPress={handleLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    overflow: 'visible',
  },
  clippedLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  slidingRig: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  floatingCircle: {
    position: 'absolute',
    left: -CIRCLE_SIZE / 2,
    top: -22,
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  tabsRow: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabPressable: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  inactiveIconRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontWeight: '700',
  },
});
