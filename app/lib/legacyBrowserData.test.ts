import { describe, it, expect } from "vitest";
import { removeLegacyBrowserCalendarData } from "./legacyBrowserData";

describe("removeLegacyBrowserCalendarData", () => {
  it("removes legacy server-migrated keys, keeping unrelated browser preferences", () => {
    localStorage.setItem("circular-time-google-tokens", "{}");
    localStorage.setItem("circular-time-outlook-tokens", "{}");
    localStorage.setItem("circular-time-cache", "{}");
    localStorage.setItem("circular-time-calendar-visibility", '{"google":false}');
    localStorage.setItem("circular-time-theme", "dark");

    removeLegacyBrowserCalendarData();

    expect(localStorage.getItem("circular-time-google-tokens")).toBeNull();
    expect(localStorage.getItem("circular-time-outlook-tokens")).toBeNull();
    expect(localStorage.getItem("circular-time-cache")).toBeNull();
    expect(localStorage.getItem("circular-time-calendar-visibility")).toBeNull();
    expect(localStorage.getItem("circular-time-theme")).toBe("dark");
  });
});
