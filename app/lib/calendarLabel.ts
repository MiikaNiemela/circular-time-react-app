/** Display name for a calendar id. */
export function calendarLabel(calendarId: string): string {
  switch (calendarId) {
    case "google":
      return "Google Calendar";
    case "outlook":
      return "Outlook";
    default:
      // The development fixture's calendars are "dev-google" and "dev-outlook".
      return calendarId.startsWith("dev-")
        ? `${calendarLabel(calendarId.slice(4))} (sample)`
        : calendarId;
  }
}
