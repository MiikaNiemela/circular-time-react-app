/**
 * Earlier builds kept provider OAuth tokens, fetched events, and calendar
 * visibility in localStorage. Credentials and per-account stream visibility
 * now live on the server, so any copies left in the browser are removed.
 */
const LEGACY_KEYS = [
  "circular-time-google-tokens",
  "circular-time-outlook-tokens",
  "circular-time-cache",
  "circular-time-calendar-visibility",
] as const;

/** Removes browser-held data written by earlier builds that now lives on the server. */
export function removeLegacyBrowserCalendarData(
  storage: Pick<Storage, "removeItem"> = localStorage
) {
  for (const key of LEGACY_KEYS) storage.removeItem(key);
}
