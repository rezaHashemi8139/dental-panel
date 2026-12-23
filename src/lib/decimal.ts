/**
 * Exact decimal amounts. The AI gateway computes money with decimals and sends it as
 * text ("1234567.125000", fields ending in `_dec`), because a call can cost a fraction
 * of a rial. These helpers only round and compare for display; every amount that is
 * charged is computed by the server.
 */

const DECIMAL_PATTERN = /^(-?)([0-9]+)(?:\.([0-9]+))?$/;
/** Fraction digits kept while comparing two amounts; the server sends at most 12. */
const SCALE = 12;

/** The amount times 10^SCALE; null when empty (not known) or not a number. */
function toScaled(text: string): bigint | null {
  const match = DECIMAL_PATTERN.exec(text);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const scaled = BigInt(whole + fraction.slice(0, SCALE).padEnd(SCALE, "0"));
  return sign ? -scaled : scaled;
}

/** Rounded to a whole number, halves away from zero; null when it is not known. */
export function roundDecimal(text: string): bigint | null {
  const scaled = toScaled(text);
  if (scaled === null) return null;
  const unit = 10n ** BigInt(SCALE);
  const half = scaled < 0n ? -unit / 2n : unit / 2n;
  return (scaled + half) / unit;
}

/** Whether the amount is known and not zero. */
export function isNonZero(text: string): boolean {
  const scaled = toScaled(text);
  return scaled !== null && scaled !== 0n;
}

/** `part` as a percentage of `whole`, to one decimal; null when it cannot be said (nothing to compare with). */
export function percentOf(part: string, whole: string): number | null {
  const [a, b] = [toScaled(part), toScaled(whole)];
  if (a === null || b === null || b === 0n) return null;
  return Math.round(Number((a * 100_000n) / b) / 100) / 10;
}
