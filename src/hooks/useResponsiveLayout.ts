import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

export type ResponsiveLayout = {
  width: number;
  height: number;
  isCompact: boolean;
  isTablet: boolean;
  isLargeTablet: boolean;
  isLandscape: boolean;
  contentPadding: number;
  maxContentWidth: number | undefined;
  modalMaxWidth: number | undefined;
  categoryColumns: 2 | 3 | 4;
  homeDonutSize: number;
  reportDonutSize: number;
  chartHeight: number;
};

export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const isCompact = width < 360;
    const isTablet = width >= 768;
    const isLargeTablet = width >= 1024;
    const isLandscape = width > height;

    return {
      width,
      height,
      isCompact,
      isTablet,
      isLargeTablet,
      isLandscape,
      contentPadding: isCompact ? 12 : isTablet ? 24 : 16,
      maxContentWidth: isLargeTablet ? 960 : isTablet ? 780 : undefined,
      modalMaxWidth: isTablet ? 580 : undefined,
      categoryColumns: isLargeTablet ? 4 : isTablet ? 3 : 2,
      homeDonutSize: isCompact ? 116 : isTablet ? 168 : 136,
      reportDonutSize: isCompact ? 160 : isTablet ? 220 : 190,
      chartHeight: isTablet ? 210 : isCompact ? 156 : 176,
    };
  }, [width, height]);
}
