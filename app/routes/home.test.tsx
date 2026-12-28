import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { createRoutesStub } from "react-router";
import Home, { loader, serverReadWindow } from "./home";
import { eventWindow } from "../lib/serverRefreshPolicy";
import type { CalendarEventData } from "../lib/calendarTimeline";
import type { FailedCalendar } from "../lib/blankState";
import type { Stream } from "../data/streams";
import { vars } from "../styles/theme.css";
import { EXPECTED_DAY_LONG, EXPECTED_TIMED, eventKindCalendars } from "../lib/eventKindFixture";

// buildConfig is mocked so tests can toggle isProduction without patching
// import.meta.env (vitest compiles PROD to a constant that can't be reassigned).
vi.mock("../lib/buildConfig", () => ({ isProduction: vi.fn(() => false) }));

const mocks = vi.hoisted(() => ({
  useShowTimeLapse: vi.fn(),
  getDevFixtureCalendars: vi.fn(),
  getDevFixtureStreams: vi.fn(),
}));

vi.mock("../lib/persistentState", () => ({
  useShowTimeLapse: mocks.useShowTimeLapse,
}));
vi.mock("../lib/devFixture", () => ({
  getDevFixtureCalendars: mocks.getDevFixtureCalendars,
  getDevFixtureStreams: mocks.getDevFixtureStreams,
}));

// Server-only modules the loader imports dynamically. Mocking them keeps the
// real .server.ts files (which read process.env) out of the test bundle.
const serverMocks = vi.hoisted(() => ({
  getUserId: vi.fn(),
  getCalendarConnections: vi.fn(),
  readCalendarEvents: vi.fn(),
  ensureDefaultStreams: vi.fn(),
}));

vi.mock("../lib/session.server", () => ({ getUserId: serverMocks.getUserId }));
vi.mock("../lib/userRepository.server", () => ({
  userRepository: { getCalendarConnections: serverMocks.getCalendarConnections },
}));
vi.mock("../lib/streamRepository.server", () => ({
  streamRepository: { ensureDefaultStreams: serverMocks.ensureDefaultStreams },
}));
vi.mock("../lib/calendarReader.server", () => ({
  readCalendarEvents: serverMocks.readCalendarEvents,
}));

import { isProduction } from "../lib/buildConfig";

interface LoaderData {
  serverCalendars: CalendarEventData[];
  failedCalendars: FailedCalendar[];
  streams: Stream[];
  devFixture?: boolean;
  view: string;
  ref: string;
}

const DEFAULT_LOADER_DATA: LoaderData = {
  serverCalendars: [],
  failedCalendars: [],
  streams: [],
  devFixture: false,
  view: "day",
  ref: "2026-06-20",
};

const GOOGLE_STREAM: Stream = {
  id: "s-google",
  name: "Google Calendar",
  color: "blue",
  visible: true,
  calendarConnectionIds: ["google"],
};

const OUTLOOK_STREAM: Stream = {
  id: "s-outlook",
  name: "Outlook",
  color: "teal",
  visible: true,
  calendarConnectionIds: ["outlook"],
};

function SignInStub() {
  return <div data-testid="sign-in-page">Sign in</div>;
}

function makeStub(loaderData: LoaderData = DEFAULT_LOADER_DATA) {
  return createRoutesStub([
    { path: "/", Component: Home, loader: () => loaderData },
    { path: "/sign-in", Component: SignInStub },
    { path: "/settings", Component: () => <div>Settings</div> },
  ]);
}

const STREAMS = [
  {
    id: "s1",
    name: "Google Calendar",
    color: "blue",
    visible: true,
    calendarConnectionIds: ["connection-1"],
  },
];

const GOOGLE_EVENT = {
  id: "e1",
  calendarId: "google",
  title: "Standup",
  start: "2026-06-20T09:00:00.000Z",
  end: "2026-06-20T09:15:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useShowTimeLapse.mockReturnValue([false, vi.fn()]);
  mocks.getDevFixtureCalendars.mockReturnValue([]);
  mocks.getDevFixtureStreams.mockReturnValue([]);
  vi.mocked(isProduction).mockReturnValue(false); // dev mode by default
  serverMocks.ensureDefaultStreams.mockResolvedValue(STREAMS);
});

describe("Home route — rendering", () => {
  it("renders timeline controls when loader data is available", async () => {
    const HomeStub = makeStub();
    render(<HomeStub initialEntries={["/"]} />);
    await screen.findByRole("group", { name: /time view/i });
    expect(screen.getByRole("group", { name: /time view/i })).toBeTruthy();
  });

  it("lays out the panel sections in reading order", async () => {
    const HomeStub = makeStub();
    render(<HomeStub initialEntries={["/"]} />);
    await screen.findByRole("group", { name: /time view/i });
    // The agenda's dated title appears once the client has mounted.
    await vi.waitFor(() => {
      const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
      expect(headings).toEqual(["All day", "Streams", expect.stringMatching(/\d/)]);
    });
  });

  it("offers to connect a source when no calendars are linked", async () => {
    const HomeStub = makeStub();
    render(<HomeStub initialEntries={["/?ref=2026-06-20"]} />);
    expect(await screen.findByText("No calendars are connected yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Connect a source" }).getAttribute("href")).toBe(
      "/settings"
    );
  });

  it("offers to reconnect a calendar whose credentials were rejected", async () => {
    const HomeStub = makeStub({
      ...DEFAULT_LOADER_DATA,
      serverCalendars: [{ calendarId: "google", events: [], fetchedRange: null }],
      failedCalendars: [{ calendarId: "google", reason: "reconnect-required" }],
      streams: [GOOGLE_STREAM],
    });
    render(<HomeStub initialEntries={["/"]} />);
    expect(await screen.findByText(/Google Calendar needs to be connected again/)).toBeTruthy();
    const button = screen.getByRole("button", { name: "Reconnect Google Calendar" });
    const form = button.closest("form")!;
    expect(form.getAttribute("action")).toBe("/auth/google/start");
    expect((form.elements.namedItem("intent") as HTMLInputElement).value).toBe("connect-calendar");
  });

  it("offers to try again when a provider was unavailable and nothing is cached", async () => {
    const HomeStub = makeStub({
      ...DEFAULT_LOADER_DATA,
      serverCalendars: [{ calendarId: "outlook", events: [], fetchedRange: null }],
      failedCalendars: [{ calendarId: "outlook", reason: "unavailable" }],
      streams: [OUTLOOK_STREAM],
    });
    render(<HomeStub initialEntries={["/"]} />);
    expect(await screen.findByText(/Outlook could not be reached/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("says when every connected calendar is hidden", async () => {
    const HomeStub = makeStub({
      ...DEFAULT_LOADER_DATA,
      serverCalendars: [{ calendarId: "google", events: [GOOGLE_EVENT], fetchedRange: null }],
      streams: [{ ...GOOGLE_STREAM, visible: false }],
    });
    render(<HomeStub initialEntries={["/"]} />);
    expect(await screen.findByText(/All your streams are hidden/)).toBeTruthy();
    // The hidden stream stays listed in the legend so it can be turned back on.
    expect(
      (screen.getByRole("switch", { name: "Show Google Calendar" }) as HTMLInputElement).checked
    ).toBe(false);
  });

  it("says when the period simply has no events", async () => {
    const HomeStub = makeStub({
      ...DEFAULT_LOADER_DATA,
      serverCalendars: [
        {
          calendarId: "google",
          events: [],
          fetchedRange: { start: "2026-01-01", end: "2027-01-01" },
        },
      ],
      streams: [GOOGLE_STREAM],
    });
    render(<HomeStub initialEntries={["/?ref=2026-06-20"]} />);
    expect(await screen.findByText("No events in this period.")).toBeTruthy();
  });

  it("toggles stream visibility through POST /streams without reloading calendars, and rolls back failed toggles to the confirmed state", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ error: "Failed" }, { status: 503 }));
    const loaderSpy = vi.fn(() => ({
      ...DEFAULT_LOADER_DATA,
      serverCalendars: [
        {
          calendarId: "google",
          connectionId: "connection-1",
          events: [GOOGLE_EVENT],
          fetchedRange: { start: "2026-06-20T00:00:00.000Z", end: "2026-06-21T00:00:00.000Z" },
        },
      ],
      streams: [
        { ...GOOGLE_STREAM, color: "teal" as const, calendarConnectionIds: ["connection-1"] },
      ],
    }));
    const HomeStub = createRoutesStub([
      { path: "/", Component: Home, loader: loaderSpy },
      { path: "/sign-in", Component: SignInStub },
      { path: "/settings", Component: () => <div>Settings</div> },
    ]);
    try {
      render(<HomeStub initialEntries={["/?ref=2026-06-20"]} />);

      const toggle = (await screen.findByRole("switch", {
        name: "Show Google Calendar",
      })) as HTMLInputElement;
      expect(toggle.checked).toBe(true);
      expect(loaderSpy).toHaveBeenCalledTimes(1);
      // Viewport stays fixed at 280 even with time-lapse hidden.
      const slice = screen.getByRole("button", { name: "Ring 1 segment 2" });
      expect(slice.closest("svg")?.getAttribute("viewBox")).toBe("0 0 280 280");
      expect(slice.getAttribute("stroke")).toBe(vars.streamColor.teal);

      // 1st toggle succeeds: hides the stream without triggering a full calendar reload.
      await act(async () => {
        fireEvent.click(toggle);
      });
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
      expect(fetchSpy).toHaveBeenCalledWith(
        "/streams",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent: "set-visible", streamId: "s-google", visible: false }),
        })
      );
      expect(toggle.checked).toBe(false);
      expect(screen.queryByRole("button", { name: /^Ring \d+ segment/ })).toBeNull();
      expect(loaderSpy).toHaveBeenCalledTimes(1);

      // 2nd toggle fails: reverts to the confirmed `false` state (NOT the stale initial `true`).
      await act(async () => {
        fireEvent.click(toggle);
      });
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
      await vi.waitFor(() => expect(toggle.checked).toBe(false));
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("preserves an in-flight visibility toggle when a period/view change reloads pre-save loader data", async () => {
    let persistedVisible = true;
    let resolveToggle!: (response: Response) => void;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveToggle = (response) => {
            if (response.ok) persistedVisible = false;
            resolve(response);
          };
        })
    );
    const loaderSpy = vi.fn(() => ({
      ...DEFAULT_LOADER_DATA,
      serverCalendars: [
        {
          calendarId: "google",
          connectionId: "connection-1",
          events: [GOOGLE_EVENT],
          fetchedRange: { start: "2026-06-20T00:00:00.000Z", end: "2026-06-21T00:00:00.000Z" },
        },
      ],
      streams: [
        { ...GOOGLE_STREAM, visible: persistedVisible, calendarConnectionIds: ["connection-1"] },
      ],
    }));
    const HomeStub = createRoutesStub([
      { path: "/", Component: Home, loader: loaderSpy },
      { path: "/sign-in", Component: SignInStub },
      { path: "/settings", Component: () => <div>Settings</div> },
    ]);
    try {
      render(<HomeStub initialEntries={["/?ref=2026-06-20"]} />);

      const toggle = (await screen.findByRole("switch", {
        name: "Show Google Calendar",
      })) as HTMLInputElement;
      expect(toggle.checked).toBe(true);
      expect(loaderSpy).toHaveBeenCalledTimes(1);

      // Start hiding the stream; POST /streams stays pending.
      fireEvent.click(toggle);
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
      expect(toggle.checked).toBe(false);
      expect(toggle.getAttribute("aria-disabled")).toBe("true");

      // Change view while the POST is still in flight; loader returns stale `visible: true`.
      const weekButton = screen.getByRole("button", { name: "Week" });
      await act(async () => {
        fireEvent.click(weekButton);
      });
      await vi.waitFor(() => expect(weekButton.getAttribute("aria-pressed")).toBe("true"));
      expect(loaderSpy).toHaveBeenCalledTimes(2);

      // The optimistic `false` value must survive the stale loader refresh.
      expect(toggle.checked).toBe(false);
      expect(screen.queryByRole("button", { name: /^Ring \d+ segment/ })).toBeNull();

      // POST succeeds: switch stays `false` and clears its pending state without another reload.
      await act(async () => {
        resolveToggle(Response.json({ ok: true }));
      });
      await vi.waitFor(() => expect(toggle.getAttribute("aria-disabled")).toBeNull());
      expect(toggle.checked).toBe(false);
      expect(screen.queryByRole("button", { name: /^Ring \d+ segment/ })).toBeNull();
      expect(loaderSpy).toHaveBeenCalledTimes(2);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("revalidates if a navigation started before a visibility save committed is still loading", async () => {
    let persistedVisible = true;
    let resolveToggle!: (response: Response) => void;
    let resolveNavLoader: (() => void) | null = null;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveToggle = (response) => {
            if (response.ok) persistedVisible = false;
            resolve(response);
          };
        })
    );
    let callCount = 0;
    const loaderSpy = vi.fn(async () => {
      callCount += 1;
      const snapshotVisible = persistedVisible;
      if (callCount === 2) {
        await new Promise<void>((resolve) => {
          resolveNavLoader = resolve;
        });
      }
      return {
        ...DEFAULT_LOADER_DATA,
        serverCalendars: [
          {
            calendarId: "google",
            connectionId: "connection-1",
            events: [GOOGLE_EVENT],
            fetchedRange: { start: "2026-06-20T00:00:00.000Z", end: "2026-06-21T00:00:00.000Z" },
          },
        ],
        streams: [
          { ...GOOGLE_STREAM, visible: snapshotVisible, calendarConnectionIds: ["connection-1"] },
        ],
      };
    });
    const HomeStub = createRoutesStub([
      { path: "/", Component: Home, loader: loaderSpy },
      { path: "/sign-in", Component: SignInStub },
      { path: "/settings", Component: () => <div>Settings</div> },
    ]);
    try {
      render(<HomeStub initialEntries={["/?ref=2026-06-20"]} />);

      const toggle = (await screen.findByRole("switch", {
        name: "Show Google Calendar",
      })) as HTMLInputElement;
      expect(toggle.checked).toBe(true);

      // Start hiding the stream; POST /streams stays pending.
      fireEvent.click(toggle);
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

      // Start a navigation whose loader reads the pre-commit `visible: true` and stays in flight.
      fireEvent.click(screen.getByRole("button", { name: "Week" }));
      await vi.waitFor(() => expect(resolveNavLoader).not.toBeNull());

      // POST commits and resolves while the stale navigation loader is still in flight.
      await act(async () => {
        resolveToggle(Response.json({ ok: true }));
      });
      // Now let the pre-commit loader finish; the triggered revalidation keeps `false`.
      await act(async () => {
        resolveNavLoader!();
      });

      await vi.waitFor(() => expect(toggle.getAttribute("aria-disabled")).toBeNull());
      await vi.waitFor(() => expect(toggle.checked).toBe(false));
      expect(screen.queryByRole("button", { name: /^Ring \d+ segment/ })).toBeNull();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("revalidates if a background revalidation started before a visibility save committed is still loading", async () => {
    let persistedVisible = true;
    let resolveToggle!: (response: Response) => void;
    let resolveRevalLoader: (() => void) | null = null;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveToggle = (response) => {
            if (response.ok) persistedVisible = false;
            resolve(response);
          };
        })
    );
    let callCount = 0;
    const loaderSpy = vi.fn(async () => {
      callCount += 1;
      const snapshotVisible = persistedVisible;
      if (callCount === 2) {
        await new Promise<void>((resolve) => {
          resolveRevalLoader = resolve;
        });
      }
      return {
        ...DEFAULT_LOADER_DATA,
        // Surface the "Try again" button so the test can trigger background revalidation.
        serverCalendars: [
          {
            calendarId: "google",
            connectionId: "connection-1",
            events: [],
            fetchedRange: { start: "2026-06-20T00:00:00.000Z", end: "2026-06-21T00:00:00.000Z" },
          },
        ],
        failedCalendars: [{ calendarId: "google", reason: "unavailable" as const }],
        streams: [
          { ...GOOGLE_STREAM, visible: snapshotVisible, calendarConnectionIds: ["connection-1"] },
        ],
      };
    });
    const HomeStub = createRoutesStub([
      { path: "/", Component: Home, loader: loaderSpy },
      { path: "/sign-in", Component: SignInStub },
      { path: "/settings", Component: () => <div>Settings</div> },
    ]);
    try {
      render(<HomeStub initialEntries={["/?ref=2026-06-20"]} />);

      const toggle = (await screen.findByRole("switch", {
        name: "Show Google Calendar",
      })) as HTMLInputElement;
      expect(toggle.checked).toBe(true);

      // Trigger background revalidation ("Try again") first; its loader reads stale `visible: true`.
      const tryAgain = await screen.findByRole("button", { name: "Try again" });
      await act(async () => {
        fireEvent.click(tryAgain);
      });
      await vi.waitFor(() => expect(resolveRevalLoader).not.toBeNull());

      // While that background revalidation is in flight, hide the stream and let POST commit first.
      fireEvent.click(toggle);
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
      await act(async () => {
        resolveToggle(Response.json({ ok: true }));
      });
      // Let the pre-commit revalidation resolve; follow-up revalidation keeps `false`.
      await act(async () => {
        resolveRevalLoader!();
      });

      await vi.waitFor(() => expect(toggle.getAttribute("aria-disabled")).toBeNull());
      await vi.waitFor(() => expect(loaderSpy).toHaveBeenCalledTimes(3));
      expect(toggle.checked).toBe(false);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("Home route — local day and current time", () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTz;
  });

  /** Freezes the clock (timers keep running) in the given time zone. */
  function at(tz: string, instant: string) {
    process.env.TZ = tz;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(instant));
  }

  /** Loader data with one empty calendar, so the circle has a ring to draw. */
  const withRing = (ref = "2026-06-23") => ({
    ...DEFAULT_LOADER_DATA,
    ref,
    serverCalendars: [{ calendarId: "google", events: [], fetchedRange: null }],
    streams: [GOOGLE_STREAM],
  });

  /** The centre label's lines once the client has mounted. */
  async function centreLabel() {
    await screen.findByRole("group", { name: /time view/i });
    await vi.waitFor(() => {
      expect(document.querySelector("[data-center-label]")).not.toBeNull();
    });
    return [...document.querySelectorAll("[data-center-label] text")].map((t) => t.textContent);
  }

  it("shows today's hand west of UTC, where the date key is not UTC midnight", async () => {
    // 14:20 PDT on 23 June is 21:20 UTC the same day.
    at("America/Los_Angeles", "2026-06-23T21:20:00Z");
    const HomeStub = makeStub(withRing());
    render(<HomeStub initialEntries={["/?ref=2026-06-23"]} />);

    expect((await centreLabel())[0]).toBe("14:20");
    expect(document.querySelector("[data-hand]")).not.toBeNull();
  });

  it("defaults to the local today after a positive-offset midnight", async () => {
    // 00:30 on 24 June in Helsinki is still 23 June in UTC, where the loader runs.
    at("Europe/Helsinki", "2026-06-23T21:30:00Z");
    const HomeStub = makeStub(withRing());
    render(<HomeStub initialEntries={["/"]} />);

    expect((await centreLabel())[0]).toBe("00:30");
    expect(document.querySelector("[data-hand]")).not.toBeNull();
  });

  it("shows another day's date without a hand", async () => {
    at("America/Los_Angeles", "2026-06-23T21:20:00Z");
    const HomeStub = makeStub(withRing());
    render(<HomeStub initialEntries={["/?ref=2026-06-25"]} />);

    expect((await centreLabel())[0]).toBe("25");
    expect(document.querySelector("[data-hand]")).toBeNull();
  });

  it("opens the same event detail from an agenda row and from its slice", async () => {
    at("Europe/Helsinki", "2026-06-23T11:20:00Z");
    const review = {
      id: "r1",
      calendarId: "google",
      title: "Design review",
      color: "#ff0000",
      start: new Date(2026, 5, 23, 15).toISOString(),
      end: new Date(2026, 5, 23, 16, 30).toISOString(),
    };
    const HomeStub = makeStub({
      ...withRing(),
      serverCalendars: [{ calendarId: "google", events: [review], fetchedRange: null }],
      streams: [{ ...GOOGLE_STREAM, color: "violet" }],
    });
    render(<HomeStub initialEntries={["/?ref=2026-06-23"]} />);

    const row = await screen.findByRole("button", { name: /Design review/ });
    expect(row.textContent).toContain("Up next");
    // Agenda dot uses the stream's colour, ignoring the event's own colour.
    expect(row.querySelector<HTMLElement>("[aria-hidden='true']")?.style.background).toBe(
      vars.streamColor.violet
    );
    fireEvent.click(row);
    const fromRow = screen.getByRole("dialog", { name: "Design review" });
    expect(within(fromRow).getByTestId("event-swatch").style.background).toBe(
      vars.streamColor.violet
    );
    fireEvent.click(within(fromRow).getByRole("button", { name: /close/i }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Ring 1 segment 2/ }));
    const fromSlice = screen.getByRole("dialog", { name: "Design review" });
    expect(within(fromSlice).getByTestId("event-swatch").style.background).toBe(
      vars.streamColor.violet
    );
  });

  it("shows the day's all-day events on the arch and as chips, not on the ring", async () => {
    at("Europe/Helsinki", "2026-06-23T11:20:00Z");
    const birthday = {
      id: "b1",
      calendarId: "google",
      title: "Mara's birthday",
      start: "2026-06-23T00:00:00.000Z",
      end: "2026-06-24T00:00:00.000Z",
      allDay: true,
      kind: "birthday" as const,
    };
    const HomeStub = makeStub({
      ...withRing(),
      serverCalendars: [{ calendarId: "google", events: [birthday], fetchedRange: null }],
    });
    render(<HomeStub initialEntries={["/?ref=2026-06-23"]} />);

    const arch = await screen.findByRole("img", { name: /All day: Mara's birthday \(birthday\)/ });
    expect(arch).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ring 1 segment/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mara's birthday (birthday)" }));
    expect(screen.getByRole("dialog", { name: "Mara's birthday" })).toBeTruthy();
  });

  it("draws the icon each provider event should get, from raw calendar data", async () => {
    at("Europe/Helsinki", "2026-06-23T05:00:00Z");
    const day = new Date(2026, 5, 23);
    const HomeStub = makeStub({
      ...withRing(),
      serverCalendars: await eventKindCalendars(day),
      streams: [GOOGLE_STREAM, OUTLOOK_STREAM],
    });
    render(<HomeStub initialEntries={["/?ref=2026-06-23"]} />);

    const kindLabel = { birthday: "birthday", "time-off": "time off", other: "all-day event" };
    const listed = EXPECTED_DAY_LONG.map((e) => `${e.title} (${kindLabel[e.kind]})`);
    // The arch names every day-long event with its kind, in order.
    expect(await screen.findByRole("img", { name: `All day: ${listed.join(", ")}` })).toBeTruthy();
    // Its drawn icons carry those kinds (the rest are behind "+N").
    const drawn = [...document.querySelectorAll("[data-all-day-arch] [data-kind]")].map((g) =>
      g.getAttribute("data-kind")
    );
    expect(drawn).toEqual(EXPECTED_DAY_LONG.slice(0, drawn.length).map((e) => e.kind));
    // Every one is a chip.
    for (const name of listed) expect(screen.getByRole("button", { name })).toBeTruthy();
    // Timed events, partial-day time off included, stay on the ring and in the agenda;
    // day-long ones are on neither.
    for (const title of EXPECTED_TIMED) {
      expect(screen.getByRole("button", { name: (name) => name.includes(title) })).toBeTruthy();
    }
    const archLabel = document.querySelector("[data-all-day-arch]")!.getAttribute("aria-label")!;
    for (const title of EXPECTED_TIMED) expect(archLabel).not.toContain(title);
    expect(screen.queryAllByRole("button", { name: /^Ring \d+ segment/ })).toHaveLength(
      EXPECTED_TIMED.length
    );
    expect(screen.queryByRole("button", { name: /^\d\d:\d\d.*Out of office$/ })).toBeNull();
  });

  it("steps to the next local day", async () => {
    at("Pacific/Auckland", "2026-06-23T11:00:00Z");
    const HomeStub = makeStub(withRing());
    render(<HomeStub initialEntries={["/?ref=2026-06-23"]} />);
    await centreLabel();

    fireEvent.click(screen.getByRole("button", { name: /next period/i }));

    await vi.waitFor(async () => expect((await centreLabel())[0]).toBe("24"));
  });
});

describe("Home route — hydration across a UTC-day boundary", () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTz;
  });

  it("hydrates a UTC server render in a browser that is already on the next day", async () => {
    // 22:30 UTC on 3 October is 01:30 on 4 October in Helsinki.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-03T22:30:00Z"));
    const data = {
      ...DEFAULT_LOADER_DATA,
      ref: "2026-10-03",
      serverCalendars: [{ calendarId: "google", events: [], fetchedRange: null }],
      streams: [GOOGLE_STREAM],
    };
    const Stub = createRoutesStub([{ id: "home", path: "/", Component: Home, loader: () => data }]);
    const app = <Stub initialEntries={["/"]} hydrationData={{ loaderData: { home: data } }} />;

    process.env.TZ = "UTC";
    const html = renderToString(app);

    process.env.TZ = "Europe/Helsinki";
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const recoverable = vi.fn();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await act(async () => {
        hydrateRoot(container, app, { onRecoverableError: recoverable });
      });

      expect(recoverable).not.toHaveBeenCalled();
      expect(consoleError.mock.calls.flat().join(" ")).not.toMatch(/hydrat/i);
      // After mounting, the browser's own day is shown.
      await vi.waitFor(() =>
        expect(container.querySelector("[data-center-label] text")?.textContent).toBe("01:30")
      );
    } finally {
      consoleError.mockRestore();
      container.remove();
    }
  });
});

describe("Home route — server auth gate", () => {
  it("redirects unauthenticated production requests before rendering the timeline", async () => {
    serverMocks.getUserId.mockResolvedValue(null);
    vi.mocked(isProduction).mockReturnValue(true);
    const request = new Request("http://localhost/");

    await expect(loader({ request } as Parameters<typeof loader>[0])).rejects.toMatchObject({
      status: 302,
      headers: expect.any(Headers),
    });
  });

  it("keeps the development fixture reachable without a session", async () => {
    serverMocks.getUserId.mockResolvedValue(null);
    vi.mocked(isProduction).mockReturnValue(false);
    const request = new Request("http://localhost/");

    await expect(loader({ request } as Parameters<typeof loader>[0])).resolves.toEqual(
      expect.objectContaining({
        serverCalendars: [],
        failedCalendars: [],
        streams: [],
        devFixture: true,
      })
    );
    expect(serverMocks.readCalendarEvents).not.toHaveBeenCalled();
    expect(serverMocks.ensureDefaultStreams).not.toHaveBeenCalled();
  });
});

describe("Home route — server data", () => {
  it("reads each connected calendar on the server for the view window", async () => {
    const connection = { id: "connection-1", provider: "google", providerUserId: "g" };
    serverMocks.getUserId.mockResolvedValue("user-1");
    serverMocks.getCalendarConnections.mockResolvedValue([connection]);
    serverMocks.readCalendarEvents.mockResolvedValue({
      calendar: { calendarId: "google", events: [GOOGLE_EVENT], fetchedRange: null },
      failed: false,
    });

    const result = await loader({
      request: new Request("http://localhost/?view=day&ref=2026-06-20"),
    } as Parameters<typeof loader>[0]);

    expect(serverMocks.readCalendarEvents).toHaveBeenCalledWith("user-1", connection, {
      start: expect.any(String),
      end: expect.any(String),
    });
    expect(result).toEqual(
      expect.objectContaining({
        serverCalendars: [{ calendarId: "google", events: [GOOGLE_EVENT], fetchedRange: null }],
        failedCalendars: [],
      })
    );
  });

  it("reports calendars whose server-side read failed", async () => {
    serverMocks.getUserId.mockResolvedValue("user-1");
    serverMocks.getCalendarConnections.mockResolvedValue([
      { id: "connection-1", provider: "google", providerUserId: "g" },
      { id: "connection-2", provider: "outlook", providerUserId: "o" },
    ]);
    serverMocks.readCalendarEvents
      .mockResolvedValueOnce({
        calendar: { calendarId: "google", events: [], fetchedRange: null },
        failure: null,
      })
      .mockResolvedValueOnce({
        calendar: { calendarId: "outlook", events: [], fetchedRange: null },
        failure: "reconnect-required",
      });

    const result = await loader({
      request: new Request("http://localhost/"),
    } as Parameters<typeof loader>[0]);

    expect(result).toEqual(
      expect.objectContaining({
        failedCalendars: [{ calendarId: "outlook", reason: "reconnect-required" }],
        streams: STREAMS,
        // A signed-in account never gets the sample calendars.
        devFixture: false,
      })
    );
    expect(serverMocks.ensureDefaultStreams).toHaveBeenCalledWith("user-1");
  });
});

describe("serverReadWindow", () => {
  it("covers the local view window in every time zone", () => {
    const reference = new Date("2026-10-01T12:00:00Z");
    const window = serverReadWindow("day", reference);
    const local = eventWindow("day", reference);

    // UTC+14 starts its day 14h before UTC midnight; UTC-12 ends it 12h after.
    expect(new Date(window.start).getTime()).toBeLessThanOrEqual(
      new Date(local.start).getTime() - 14 * 3_600_000
    );
    expect(new Date(window.end).getTime()).toBeGreaterThanOrEqual(
      new Date(local.end).getTime() + 12 * 3_600_000
    );
  });
});
