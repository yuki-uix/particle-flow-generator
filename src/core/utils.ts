/** Random float in [min, max). */
export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Random integer in [min, max] (inclusive on both ends). */
export function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

/**
 * Shallow-deep merge: primitive and array values in `override` replace base
 * values entirely; plain-object values are recursively merged.
 *
 * **Array policy**: arrays are replaced in full — callers must supply the
 * complete `walls`, `entries`, or `exits` array. Element-level merging is
 * intentionally unsupported to avoid partial-portal surprises.
 */
export function deepMerge<T extends object>(base: T, override: Partial<T>): T {
  const result = { ...base } as Record<string, unknown>;

  for (const key of Object.keys(override) as (keyof T)[]) {
    const val = override[key];
    if (val === undefined) continue;

    const baseVal = base[key];
    const valIsPlainObject =
      typeof val === 'object' &&
      val !== null &&
      !Array.isArray(val) &&
      Object.getPrototypeOf(val) === Object.prototype;
    const baseIsPlainObject =
      typeof baseVal === 'object' &&
      baseVal !== null &&
      !Array.isArray(baseVal) &&
      Object.getPrototypeOf(baseVal) === Object.prototype;

    if (valIsPlainObject && baseIsPlainObject) {
      result[key as string] = deepMerge(
        baseVal as object,
        val as Partial<object>,
      );
    } else {
      result[key as string] = val;
    }
  }

  return result as T;
}
