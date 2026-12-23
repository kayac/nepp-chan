export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const clamp01 = (value) => clamp(value, 0, 1);

export const smooth = (value) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

export const bump = (t, center, width) =>
  Math.exp(-(((t - center) / width) ** 2));
