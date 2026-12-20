import { describe, it, expect } from "vitest";
import { calendarLabel } from "./calendarLabel";

describe("calendarLabel", () => {
  it.each([
    ["google", "Google Calendar"],
    ["outlook", "Outlook"],
    ["dev-google", "Google Calendar (sample)"],
    ["something", "something"],
  ])("labels %s as %s", (id, label) => {
    expect(calendarLabel(id)).toBe(label);
  });
});
