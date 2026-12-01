export const TEXT_SCALE_OPTIONS = [100, 110, 120, 130] as const;
export type TextScale = (typeof TEXT_SCALE_OPTIONS)[number];
export const DEFAULT_TEXT_SCALE: TextScale = 120;
export const TEXT_SCALE_STORAGE_KEY = "antojitos-text-scale";

export function parseTextScale(value: string | null): TextScale {
  const parsed = Number(value);
  return TEXT_SCALE_OPTIONS.includes(parsed as TextScale)
    ? (parsed as TextScale)
    : DEFAULT_TEXT_SCALE;
}

export function nextTextScale(current: TextScale): TextScale {
  const index = TEXT_SCALE_OPTIONS.indexOf(current);
  return TEXT_SCALE_OPTIONS[(index + 1) % TEXT_SCALE_OPTIONS.length];
}
