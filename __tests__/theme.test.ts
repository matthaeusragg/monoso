import { describe, expect, it } from '@jest/globals';
import { CATEGORY_PRESETS, categoryCheckmarkColor, categoryDisplayColor, contrastRatio, findCategoryPreset } from '../constants/categoryColors';
import colors, { resolveThemeScheme } from '../constants/nativewindColors';
import { spendingComparison } from '../functions/spending-comparison';

describe('theme colors', () => {
  it('uses light before a system scheme is available', () => {
    expect(resolveThemeScheme()).toBe('light');
    expect(resolveThemeScheme(null)).toBe('light');
    expect(resolveThemeScheme('light')).toBe('light');
    expect(resolveThemeScheme('dark')).toBe('dark');
  });

  it.each(['light', 'dark'] as const)('meets contrast thresholds in %s mode', scheme => {
    const { content, surface, outline, average, uncategorized } = colors[scheme];
    for (const background of [surface.main, surface.elevated, surface.sunken, surface.selected]) {
      for (const ink of [content.primary, content.secondary, content.tertiary, content.disabled,
        content.accent, content.error, content.outflow, content.receivable]) {
        expect(contrastRatio(ink, background)).toBeGreaterThanOrEqual(4.5);
      }
      for (const mark of [outline.control, average, uncategorized]) {
        expect(contrastRatio(mark, background)).toBeGreaterThanOrEqual(3);
      }
    }
    expect(contrastRatio(content.onAccent, content.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(outline.control, scheme === 'light' ? surface.elevated : surface.main)).toBeGreaterThanOrEqual(3);
    for (const preset of CATEGORY_PRESETS) {
      expect(categoryDisplayColor(preset.stored.toLowerCase(), scheme)).toBe(preset[scheme]);
      for (const background of [surface.main, surface.elevated, surface.sunken, surface.selected]) {
        expect(contrastRatio(preset[scheme], background)).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(categoryCheckmarkColor(preset[scheme]), preset[scheme])).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the existing preset keys and adds Sand last', () => {
    expect(CATEGORY_PRESETS).toHaveLength(21);
    expect(CATEGORY_PRESETS.at(-1)).toMatchObject({ name: 'Sand', stored: '#D1B894' });
    expect(findCategoryPreset('#4a5d66')?.name).toBe('Charcoal');
  });

  it('composites a saved alpha color and preserves a passing RGB color', () => {
    expect(categoryDisplayColor('rgba(0, 0, 0, 0.8)', 'light')).toBe('#333230');
    expect(categoryDisplayColor('hsl(240, 100%, 20%)', 'light')).toBe('#000066');
  });

  it.each(['light', 'dark'] as const)('resolves low contrast and invalid saved colors in %s mode', scheme => {
    const theme = colors[scheme];
    const adjusted = categoryDisplayColor(theme.surface.elevated, scheme);
    expect(adjusted).not.toBe(theme.surface.elevated);
    for (const background of [theme.surface.main, theme.surface.elevated, theme.surface.sunken]) {
      expect(contrastRatio(adjusted, background)).toBeGreaterThanOrEqual(3);
    }
    expect(contrastRatio(adjusted, categoryCheckmarkColor(adjusted))).toBeGreaterThanOrEqual(3);
    expect(categoryDisplayColor('bogus', scheme)).toBe(theme.uncategorized);
    expect(categoryDisplayColor(undefined, scheme)).toBe(theme.uncategorized);
  });
});

describe('spending comparison', () => {
  it('labels direction at the displayed precision', () => {
    expect(spendingComparison(2.5, 1)).toEqual({ label: '↑ Above average', tone: 'outflow', signedDelta: '+2.50' });
    expect(spendingComparison(-2.5, 1)).toEqual({ label: '↓ Below average', tone: 'receivable', signedDelta: '-2.50' });
    for (const delta of [0, -0, -0.004, 0.004]) {
      expect(spendingComparison(delta, 1)).toEqual({ label: 'In line with average', tone: 'neutral' });
    }
  });

  it('reports the absence of a previous period', () => {
    expect(spendingComparison(100, 0)).toEqual({ label: 'No previous periods to compare', tone: 'neutral' });
  });
});
