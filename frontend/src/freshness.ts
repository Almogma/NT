import { t } from "./i18n";

/** The monitoring runs every half an hour. After this long its last pass says nothing about now. */
export const tooOld = (at: string, now = Date.now()): boolean => now - Date.parse(at) > 3 * 3_600_000;

/** Narrows a list by when its records were last read. */
export const checkedOptions = (): [string, string][] => [["", t("filter.all")], ...(["1", "7", "old"] as const).map((k): [string, string] => [k, t(`filter.checked.${k}`)])];
export function passesChecked(at: string | null, wanted: string): boolean {
  const days = at === null ? Infinity : (Date.now() - Date.parse(at)) / 86_400_000;
  return wanted === "old" ? days > 7 : days <= Number(wanted);
}
