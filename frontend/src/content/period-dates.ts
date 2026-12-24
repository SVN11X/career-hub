// LinkedIn exports some periods with the year only, so a year alone is valid here.
const PERIOD_DATE_PATTERN = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

export const PERIOD_DATE_ERROR = "Usa el formato AAAA-MM, por ejemplo 2024-07.";

export function isValidPeriodDate(value: string): boolean {
  const text = value.trim();
  return text === "" || PERIOD_DATE_PATTERN.test(text);
}
