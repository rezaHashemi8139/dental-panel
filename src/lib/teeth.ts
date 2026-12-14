/** Separates the FDI codes of a treatment's teeth, e.g. "11,12,21" (Treatment.tooth). */
const TOOTH_SEPARATOR = ",";
const FDI_CODE = /^[1-4][1-8]$/;

/**
 * The FDI codes a treatment's tooth field names, such as ["36"] or ["11", "12", "21"],
 * [] when empty, or null for anything else (e.g. free text from older desktop versions).
 * Same rules as parseTeeth in ../dental-desktop/src/lib/teeth.ts.
 */
export function parseToothCodes(value: string): string[] | null {
  const text = value.trim();
  if (!text) return [];
  const codes = text.split(TOOTH_SEPARATOR).map((code) => code.trim());
  return codes.every((code) => FDI_CODE.test(code)) ? codes : null;
}
