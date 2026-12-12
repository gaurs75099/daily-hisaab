import React, { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import {
  LanguageCode,
  ResolvedThemeName,
  useThemeAndLanguage,
} from '../../providers/AppPreferencesProvider';
import { ThemeColors } from '../../theme/colors';
import TabSkeleton, { TabSkeletonVariant } from './TabSkeleton';

export type FocusedThemeProps = {
  isDark: boolean;
  resolvedTheme: ResolvedThemeName;
  themeColors: ThemeColors;
  language: LanguageCode;
  fontScale: number;
};

export function withFocusedTheme(
  Screen: React.ComponentType<FocusedThemeProps>,
  variant: TabSkeletonVariant = 'home',
): React.ComponentType {
  function FocusedTabScreen() {
    const isFocused = useIsFocused();
    const { isDark, resolvedTheme, themeColors, language, fontScale } =
      useThemeAndLanguage();
    const [committed, setCommitted] = useState({
      isDark,
      resolvedTheme,
      themeColors,
      language,
      fontScale,
    });
    const [ready, setReady] = useState(variant === 'home');

    const [fadeAnim] = useState(() => new Animated.Value(variant === 'home' ? 1 : 0));
    const [slideAnim] = useState(() => new Animated.Value(variant === 'home' ? 0 : 8));
    const hasAnimatedMountRef = useRef(variant === 'home');

    if (
      isFocused &&
      (committed.isDark !== isDark ||
        committed.resolvedTheme !== resolvedTheme ||
        committed.language !== language ||
        committed.fontScale !== fontScale)
    ) {
      setCommitted({
        isDark,
        resolvedTheme,
        themeColors,
        language,
        fontScale,
      });
    }

    useEffect(() => {
      if (!isFocused || ready) return;
      const frame = requestAnimationFrame(() => {
        setReady(true);
      });
      return () => {
        cancelAnimationFrame(frame);
      };
    }, [isFocused, ready]);

    useEffect(() => {
      if (!ready || !isFocused) return;
      let anim: Animated.CompositeAnimation;
      if (!hasAnimatedMountRef.current) {
        hasAnimatedMountRef.current = true;
        anim = Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 210,
            useNativeDriver: true,
          }),
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 210,
            useNativeDriver: true,
          }),
        ]);
        anim.start();
      } else {
        fadeAnim.setValue(0.9);
        anim = Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        });
        anim.start();
      }
      return () => {
        anim.stop();
      };
    }, [ready, isFocused, fadeAnim, slideAnim]);

    if (!ready) {
      return (
        <View style={{ flex: 1, backgroundColor: committed.themeColors.bg }}>
          <TabSkeleton
            variant={variant}
            themeColors={committed.themeColors}
          />
        </View>
      );
    }

    return (
      <Animated.View
        style={{
          flex: 1,
          backgroundColor: committed.themeColors.bg,
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        }}
      >
        <Screen
          isDark={committed.isDark}
          resolvedTheme={committed.resolvedTheme}
          themeColors={committed.themeColors}
          language={committed.language}
          fontScale={committed.fontScale}
        />
      </Animated.View>
    );
  }

  return FocusedTabScreen;
}
