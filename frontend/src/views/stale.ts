/** One line at the top of every page when what stands below it may no longer be true. */
import { formatStamp } from "../dates";
import { tooOld } from "../freshness";
import { t } from "../i18n";
import { live } from "../live";

/** `filesFailed`: some of what the agents publish could not be read. */
export function dataNotice(filesFailed: boolean): string | null {
  if (live.failed) return t("live.unread");
  if (live.from === "cloud" && live.ranAt && tooOld(live.ranAt)) return t("live.old", { when: formatStamp(live.ranAt) });
  return filesFailed ? t("live.part") : null;
}
