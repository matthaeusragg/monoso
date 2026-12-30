import normalizeColor from '@react-native/normalize-colors';
import colors, { ThemeScheme } from './nativewindColors';
import palette from './themeColors.json';

export const CATEGORY_PRESETS = palette.categories;
const presetsByStoredColor = new Map(CATEGORY_PRESETS.map(preset => [preset.stored.toLowerCase(), preset]));
const presetsById = new Map(CATEGORY_PRESETS.map(preset => [preset.id, preset]));

export function findCategoryPreset(color?: string | null) {
  return color == null ? undefined : presetsByStoredColor.get(color.toLowerCase());
}

export function storedCategoryColor(presetId: string): string {
  const preset = presetsById.get(presetId);
  if (!preset) throw new Error(`Unknown default category color preset: ${presetId}`);
  return preset.stored;
}

type RGB = [number, number, number];

function rgb(color: string): RGB {
  const rgba = normalizeColor(color)!;
  return channels(rgba);
}

function channels(rgba: number): RGB {
  return [rgba >>> 24, (rgba >>> 16) & 255, (rgba >>> 8) & 255];
}

function mix(from: RGB, to: RGB, weight: number): RGB {
  return from.map((channel, index) => Math.round(channel + (to[index] - channel) * weight)) as RGB;
}

function luminance(color: RGB) {
  const linear = color.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function contrastRatio(first: string, second: string) {
  const a = luminance(rgb(first));
  const b = luminance(rgb(second));
  return contrast(a, b);
}

function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function hex(color: RGB) {
  return '#' + color.map(channel => channel.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function categoryDisplayColor(color: string | null | undefined, scheme: ThemeScheme): string {
  const preset = findCategoryPreset(color);
  if (preset) return preset[scheme];

  const theme = colors[scheme];
  const rgba = color ? normalizeColor(color.trim()) : null;
  if (rgba == null) return theme.uncategorized;

  const raised = rgb(theme.surface.elevated);
  const opaque = mix(raised, channels(rgba), (rgba & 255) / 255);
  const surfaces = [rgb(theme.surface.main), raised, rgb(theme.surface.sunken)].map(luminance);
  const passes = (sample: RGB) => {
    const ink = luminance(sample);
    return surfaces.every(surface => contrast(surface, ink) >= 3);
  };
  if (passes(opaque)) return hex(opaque);

  const ink = rgb(theme.content.primary);
  // Progress toward the theme ink in RGB steps so the returned, rounded hex also passes.
  for (let step = 1; step <= 255; step++) {
    const adjusted = mix(opaque, ink, step / 255);
    if (passes(adjusted)) return hex(adjusted);
  }
  return hex(ink);
}

export function categoryCheckmarkColor(fill: string) {
  const darkInk = colors.light.content.primary;
  const lightInk = colors.light.content.onAccent;
  return contrastRatio(fill, darkInk) >= contrastRatio(fill, lightInk) ? darkInk : lightInk;
}
