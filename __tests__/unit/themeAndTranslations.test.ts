import {
  getThemeColors,
  isDarkTheme,
  scaleFont,
  THEME_OPTIONS,
} from '../../src/theme/colors';
import { languages } from '../../src/providers/AppPreferencesProvider';
import { translate, translateCategory } from '../../src/utils/translations';

describe('themes and multi-language translations', () => {
  test('provides system automatic + 5 distinct palettes', () => {
    expect(THEME_OPTIONS).toHaveLength(6);
    expect(THEME_OPTIONS.map(t => t.id)).toEqual([
      'system',
      'dark',
      'light',
      'midnight',
      'royal',
      'sunset',
    ]);

    expect(isDarkTheme('dark')).toBe(true);
    expect(isDarkTheme('midnight')).toBe(true);
    expect(isDarkTheme('royal')).toBe(true);
    expect(isDarkTheme('light')).toBe(false);
    expect(isDarkTheme('sunset')).toBe(false);

    expect(getThemeColors('midnight').accent).toBe('#38BDF8');
    expect(getThemeColors('royal').accent).toBe('#A855F7');
    expect(getThemeColors('sunset').accent).toBe('#EA580C');
    expect(scaleFont(14, 1.12)).toBe(16);
  });

  test('translates core keys, greetings, and app lock strings across languages', () => {
    expect(languages.length).toBeGreaterThanOrEqual(20);
    expect(translate('goodMorning', 'en')).toBe('Good Morning');
    expect(translate('goodMorning', 'hi')).toBe('सुप्रभात');
    expect(translate('appLock', 'en')).toBe('App Lock');
    expect(translate('appLock', 'hi')).toBe('ऐप लॉक');
    expect(translate('fontSize', 'en')).toBe('Font Size');
    expect(translateCategory('Food', 'hi')).toBe('भोजन');

    for (const lang of languages) {
      expect(translate('settings', lang.code).length).toBeGreaterThan(0);
    }
  });
});
