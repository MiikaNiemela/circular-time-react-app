import { expect, fn, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MultiCircle, type MultiCircleProps, type RingConfig } from ".";
import { slicesForViewOuterRing } from "../../lib/timeSlices";
import {
  streamRings,
  type CalendarEvent,
  type CalendarEventData,
} from "../../lib/calendarTimeline";
import { EVENT_COLORS } from "../../data/eventSlices";
import type { Stream } from "../../data/streams";
import { useState } from "react";
import { EventDetail } from "../EventDetail";
import { dayClock } from "../../lib/dayClock";
import { vars } from "../../styles/theme.css";

/** Event map used by the interactive demo story — keys match the eventId format. */
const CLICK_DEMO_EVENTS = new Map<string, CalendarEvent>([
  [
    "google:g1",
    {
      id: "g1",
      calendarId: "google",
      title: "Focus",
      start: "2026-06-19T09:00:00Z",
      end: "2026-06-19T11:00:00Z",
      color: "#4285f4",
    },
  ],
  [
    "google:g2",
    {
      id: "g2",
      calendarId: "google",
      title: "Lunch",
      start: "2026-06-19T12:00:00Z",
      end: "2026-06-19T13:00:00Z",
      color: "#34a853",
    },
  ],
  [
    "outlook:o1",
    {
      id: "o1",
      calendarId: "outlook",
      title: "Standup",
      start: "2026-06-19T09:30:00Z",
      end: "2026-06-19T10:00:00Z",
      color: "#0078d4",
    },
  ],
  [
    "outlook:o2",
    {
      id: "o2",
      calendarId: "outlook",
      title: "Review",
      start: "2026-06-19T15:00:00Z",
      end: "2026-06-19T16:30:00Z",
      color: "#0078d4",
    },
  ],
]);

/**
 * Two rings with explicit eventId values so the play function can locate and
 * click them by known ring/segment index without depending on computed geometry.
 */
const CLICK_DEMO_RINGS: RingConfig[] = [
  {
    slices: [
      { color: "#4285f4", degrees: 90, eventId: "google:g1" },
      { color: "#e5e7eb", degrees: 270 },
    ],
    lineWidth: 20,
    size: 240,
  },
  {
    slices: [
      { color: "#0078d4", degrees: 45, eventId: "outlook:o1" },
      { color: "#e5e7eb", degrees: 315 },
    ],
    lineWidth: 16,
    size: 160,
  },
];

const meta: Meta<typeof MultiCircle> = {
  title: "Timeline/MultiCircle",
  component: MultiCircle,
  parameters: {
    layout: "centered",
  },
  args: {
    onSliceClick: fn(),
  },
};
export default meta;

type Story = StoryObj<typeof MultiCircle>;

/** Two concentric rings: a day schedule inside a week overview. */
export const DayAndWeek: Story = {
  args: {
    rings: [
      {
        slices: [
          { color: "#6366f1", degrees: 120, visible: true }, // 8 h sleep
          { color: "#f59e0b", degrees: 30, visible: true }, // 2 h morning
          { color: "#2563eb", degrees: 135, visible: true }, // 9 h work
          { color: "#10b981", degrees: 75, visible: true }, // 5 h free
        ],
        lineWidth: 24,
        size: 240,
      },
      {
        slices: [
          { color: "#2563eb", degrees: 180, visible: true }, // Mon–Wed worked
          { color: "#10b981", degrees: 90, visible: true }, // Thu–Fri partial
          { color: "#e5e7eb", degrees: 90, visible: true }, // weekend
        ],
        lineWidth: 16,
        size: 160,
      },
    ],
  },
};

/** Three rings: day / week / month. */
export const ThreeRings: Story = {
  args: {
    rings: [
      {
        slices: [
          { color: "#6366f1", degrees: 120, visible: true },
          { color: "#2563eb", degrees: 135, visible: true },
          { color: "#10b981", degrees: 75, visible: true },
          { color: "#f59e0b", degrees: 30, visible: true },
        ],
        lineWidth: 25,
        size: 280,
      },
      {
        slices: [
          { color: "#2563eb", degrees: 200, visible: true },
          { color: "#e5e7eb", degrees: 160, visible: true },
        ],
        lineWidth: 26,
        size: 220,
      },
      {
        slices: [{ color: "#10b981", degrees: 360, visible: true }],
        lineWidth: 2,
        size: 155,
      },
    ],
  },
};

/** A single full-ring — MultiCircle with one ring should behave like Circle. */
export const SingleRing: Story = {
  args: {
    rings: [
      {
        slices: [{ color: "#2563eb", degrees: 360, visible: true }],
        lineWidth: 20,
        size: 200,
      },
    ],
  },
};

/**
 * The composed app timeline (Milestone 3.6): background time-grid rings plus one
 * event ring per enabled, authenticated calendar. Here two calendars (Google +
 * Outlook) each contribute a ring of "today" events, nested inside the grid.
 * Clicking an event arc opens the EventDetail overlay; background grid slices
 * have no eventId and log to the Actions panel only.
 */
export const TwoCalendars: Story = {
  decorators: [
    (Story) => (
      <div style={{ position: "relative", minHeight: "280px" }}>
        <Story />
      </div>
    ),
  ],
  render: (args) => <EventDetailPreview {...args} />,
  args: {
    rings: (() => {
      const now = new Date(2026, 5, 19, 10, 30); // Fri 19 Jun 2026, 10:30 local
      // Week window spans Mon 15 Jun – Mon 22 Jun (Mon-anchored).
      const fetchedRange = {
        start: new Date(2026, 5, 15).toISOString(),
        end: new Date(2026, 5, 22).toISOString(),
      };
      const eventRings = streamRings(
        [
          {
            id: "s-google",
            name: "Google Calendar",
            color: "blue",
            visible: true,
            calendarConnectionIds: ["google"],
          },
          {
            id: "s-outlook",
            name: "Outlook",
            color: "teal",
            visible: true,
            calendarConnectionIds: ["outlook"],
          },
        ],
        [
          {
            calendarId: "google",
            fetchedRange,
            events: [
              {
                id: "g1",
                calendarId: "google",
                title: "Focus",
                start: "2026-06-19T09:00:00Z",
                end: "2026-06-19T11:00:00Z",
              },
              {
                id: "g2",
                calendarId: "google",
                title: "Lunch",
                start: "2026-06-19T12:00:00Z",
                end: "2026-06-19T13:00:00Z",
              },
            ],
          },
          {
            calendarId: "outlook",
            fetchedRange,
            events: [
              {
                id: "o1",
                calendarId: "outlook",
                title: "Standup",
                start: "2026-06-19T09:30:00Z",
                end: "2026-06-19T10:00:00Z",
              },
              {
                id: "o2",
                calendarId: "outlook",
                title: "Review",
                start: "2026-06-19T15:00:00Z",
                end: "2026-06-19T16:30:00Z",
              },
            ],
          },
        ],
        "week",
        now
      );
      return [...slicesForViewOuterRing("week", now), ...eventRings];
    })(),
  },
};

/** An event from Fri 22:00 to Sat 02:00 as it appears on each of the two days. */
const OVERNIGHT_EVENT: CalendarEvent = {
  id: "overnight",
  calendarId: "google",
  title: "Overnight deploy",
  start: new Date(2026, 5, 19, 22).toISOString(),
  end: new Date(2026, 5, 20, 2).toISOString(),
  color: "#4285f4",
};

function overnightRings(now: Date): RingConfig[] {
  const fetchedRange = {
    start: new Date(2026, 5, 19).toISOString(),
    end: new Date(2026, 5, 21).toISOString(),
  };
  return [
    ...slicesForViewOuterRing("day", now),
    ...streamRings(
      [
        {
          id: "s-google",
          name: "Google Calendar",
          color: "blue",
          visible: true,
          calendarConnectionIds: ["google"],
        },
      ],
      [{ calendarId: "google", fetchedRange, events: [OVERNIGHT_EVENT] }],
      "day",
      now
    ),
  ];
}

/**
 * Cross-boundary events: an event that continues past midnight renders on both
 * days. Friday's ring shows its first two hours ending at the top (midnight);
 * Saturday's shows the remaining two hours starting there. The same clamping
 * applies at week, month, and year boundaries.
 */
export const CrossBoundaryEvent: Story = {
  args: { onSliceClick: fn() },
  render: ({ onSliceClick }) => (
    <div style={{ display: "flex", gap: "2rem" }}>
      <figure data-testid="friday">
        <MultiCircle
          rings={overnightRings(new Date(2026, 5, 19, 12))}
          onSliceClick={onSliceClick}
        />
        <figcaption>Friday</figcaption>
      </figure>
      <figure data-testid="saturday">
        <MultiCircle
          rings={overnightRings(new Date(2026, 5, 20, 12))}
          onSliceClick={onSliceClick}
        />
        <figcaption>Saturday</figcaption>
      </figure>
    </div>
  ),
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    // Each day has exactly one event arc: the overnight event's part in that day.
    for (const day of ["friday", "saturday"]) {
      const arcs = within(canvas.getByTestId(day)).getAllByRole("button");
      await expect(arcs).toHaveLength(1);
      await userEvent.click(arcs[0]);
    }
    const clicked = (args.onSliceClick as ReturnType<typeof fn>).mock.calls.map(
      ([slice]) => slice as { eventId?: string; degrees: number }
    );
    await expect(clicked.map((slice) => slice.eventId)).toEqual([
      "google:overnight",
      "google:overnight",
    ]);
    // Two hours of a 24-hour day on each side of midnight.
    for (const slice of clicked) await expect(slice.degrees).toBeCloseTo(30, 6);
  },
};

/**
 * Responsive sizing: with a `className` that sets a fluid width, the square
 * viewBox lets the timeline scale to its container instead of a fixed pixel
 * size. Resize the preview to watch it grow and shrink while staying circular.
 */
export const Responsive: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: "min(70vw, 480px)", resize: "horizontal", overflow: "auto" }}>
        {/* The className wires the svg to fill its container; the route uses a
            clamp()-based width to the same effect. */}
        <style>{".responsive-timeline { width: 100%; height: auto; aspect-ratio: 1 / 1; }"}</style>
        <Story />
      </div>
    ),
  ],
  args: {
    className: "responsive-timeline",
    rings: [
      {
        slices: [
          { color: "#6366f1", degrees: 120, visible: true },
          { color: "#2563eb", degrees: 135, visible: true },
          { color: "#10b981", degrees: 105, visible: true },
        ],
        lineWidth: 24,
        size: 280,
      },
      {
        slices: [
          { color: "#2563eb", degrees: 200, visible: true },
          { color: "#e5e7eb", degrees: 160, visible: true },
        ],
        lineWidth: 16,
        size: 200,
      },
    ],
  },
};

/** Rings of different thicknesses to verify lineWidth is per-ring. */
export const MixedLineWidths: Story = {
  args: {
    rings: [
      {
        slices: [
          { color: "#2563eb", degrees: 270, visible: true },
          { color: "#e5e7eb", degrees: 90, visible: true },
        ],
        lineWidth: 32,
        size: 280,
      },
      {
        slices: [
          { color: "#dc2626", degrees: 180, visible: true },
          { color: "#f59e0b", degrees: 180, visible: true },
        ],
        lineWidth: 8,
        size: 180,
      },
    ],
  },
};

/** Stateful wrapper for the interactive demo — named so React Hook rules are satisfied. */
function EventDetailPreview(props: MultiCircleProps) {
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  return (
    <>
      <MultiCircle
        {...props}
        onSliceClick={(slice, sliceIndex, ringIndex) => {
          props.onSliceClick?.(slice, sliceIndex, ringIndex);
          if (slice.eventId) {
            const evt = CLICK_DEMO_EVENTS.get(slice.eventId);
            if (evt) setSelectedEvent(evt);
          }
        }}
      />
      {selectedEvent && (
        <EventDetail event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      )}
    </>
  );
}

/**
 * Demonstrates the end-to-end click interaction: clicking an event arc opens the
 * `EventDetail` overlay, identical to the behaviour in the home route. The
 * `play` function clicks the Focus arc and asserts the overlay appears, then
 * closes it and asserts it is gone.
 */
export const TwoCalendarsWithEventDetail: Story = {
  decorators: [
    (Story) => (
      <div style={{ position: "relative", minHeight: "280px" }}>
        <Story />
      </div>
    ),
  ],
  render: (args) => <EventDetailPreview {...args} />,
  args: {
    rings: CLICK_DEMO_RINGS,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Ring 1 segment 1 is the Focus event (google:g1); click it to open the overlay.
    await userEvent.click(canvas.getByRole("button", { name: "Ring 1 segment 1" }));
    const dialog = canvas.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Focus")).toBeInTheDocument();
    // Close and verify the overlay is gone.
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));
    expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
  },
};

/** A fixed local day with a few events, for the current-time stories. */
const CLOCK_DAY = new Date(2026, 5, 23);
const at = (h: number, m = 0) => new Date(2026, 5, 23, h, m).toISOString();
const CLOCK_CALENDARS = [
  {
    calendarId: "google",
    fetchedRange: {
      start: new Date(2026, 5, 23).toISOString(),
      end: new Date(2026, 5, 24).toISOString(),
    },
    events: [
      {
        id: "c1",
        calendarId: "google",
        title: "Standup",
        start: at(8, 30),
        end: at(9),
        color: "#2563eb",
      },
      {
        id: "c2",
        calendarId: "google",
        title: "Deep work",
        start: at(9),
        end: at(12),
        color: "#0d9488",
      },
      {
        id: "c3",
        calendarId: "google",
        title: "1:1",
        start: at(13),
        end: at(13, 30),
        color: "#2563eb",
      },
      {
        id: "c4",
        calendarId: "google",
        title: "Design review",
        start: at(15),
        end: at(16, 30),
        color: "#7c3aed",
      },
    ],
  },
];

function CurrentTimePreview({ now }: { now: Date }) {
  const clock = dayClock("day", CLOCK_DAY, now, "en-GB")!;
  return (
    <div style={{ background: vars.color.background, padding: 16, width: 360 }}>
      <MultiCircle
        rings={[
          ...slicesForViewOuterRing("day", CLOCK_DAY),
          ...streamRings(
            [
              {
                id: "s-google",
                name: "Google Calendar",
                color: "blue",
                visible: true,
                calendarConnectionIds: ["google"],
              },
            ],
            CLOCK_CALENDARS,
            "day",
            CLOCK_DAY
          ),
        ]}
        hand={
          clock.handDegrees !== undefined
            ? { degrees: clock.handDegrees, color: vars.color.now }
            : undefined
        }
        centerLabel={{
          primary: clock.primary,
          secondary: clock.secondary,
          color: vars.color.text,
          secondaryColor: vars.color.textMuted,
          haloColor: vars.color.background,
        }}
      />
    </div>
  );
}

/** Today: the hand points at 14:20 and the centre shows the time and date. */
export const CurrentTimeToday: Story = {
  render: () => <CurrentTimePreview now={new Date(2026, 5, 23, 14, 20)} />,
  play: async ({ canvasElement }) => {
    const label = within(canvasElement.querySelector<HTMLElement>("[data-center-label]")!);
    await expect(label.getByText("14:20")).toBeInTheDocument();
    await expect(canvasElement.querySelector("[data-hand]")).not.toBeNull();
  },
};

/** Another day: no hand, and the centre shows the date only. */
export const CurrentTimeOtherDay: Story = {
  render: () => <CurrentTimePreview now={new Date(2026, 5, 24, 9)} />,
  play: async ({ canvasElement }) => {
    const label = within(canvasElement.querySelector<HTMLElement>("[data-center-label]")!);
    await expect(label.getByText("23")).toBeInTheDocument();
    await expect(canvasElement.querySelector("[data-hand]")).toBeNull();
  },
};

const STREAM_DAY_RANGE = {
  start: new Date(2026, 5, 23).toISOString(),
  end: new Date(2026, 5, 24).toISOString(),
};

const COMBINED_STREAM: Stream = {
  id: "combined",
  name: "Work",
  color: "blue",
  visible: true,
  calendarConnectionIds: ["google", "outlook"],
};

function overlapRings(count: 1 | 2 | 3): RingConfig[] {
  const googleEvents: CalendarEvent[] = [
    { id: "e1", calendarId: "google", title: "Deep work", start: at(9), end: at(12) },
  ];
  const outlookEvents: CalendarEvent[] = [];
  if (count >= 2) {
    outlookEvents.push({
      id: "e2",
      calendarId: "outlook",
      title: "Design review",
      start: at(10),
      end: at(11, 30),
    });
  }
  if (count >= 3) {
    googleEvents.push({
      id: "e3",
      calendarId: "google",
      title: "1:1",
      start: at(10, 30),
      end: at(11),
    });
  }
  const calendars: CalendarEventData[] = [
    { calendarId: "google", fetchedRange: STREAM_DAY_RANGE, events: googleEvents },
    { calendarId: "outlook", fetchedRange: STREAM_DAY_RANGE, events: outlookEvents },
  ];
  return [
    ...slicesForViewOuterRing("day", CLOCK_DAY),
    ...streamRings([COMBINED_STREAM], calendars, "day", CLOCK_DAY),
  ];
}

/**
 * Overlapping events within a single stream: 1, 2, and 3 simultaneous events
 * widen the stream's band dynamically with concentric sub-lanes — growing
 * closer to both the outer time ring and the centre — so no event is dropped.
 */
export const StreamSubLanes: Story = {
  args: { onSliceClick: fn() },
  render: ({ onSliceClick }) => (
    <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap" }}>
      {([1, 2, 3] as const).map((count) => (
        <figure key={count} data-testid={`overlap-${count}`}>
          <MultiCircle rings={overlapRings(count)} onSliceClick={onSliceClick} />
          <figcaption>{count === 1 ? "1 event" : `${count} overlapping`}</figcaption>
        </figure>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const count of [1, 2, 3] as const) {
      const box = canvas.getByTestId(`overlap-${count}`);
      // Outer clock ring is 1 ring; stream adds `count` sub-lane rings.
      await expect(box.querySelectorAll("[data-ghost]")).toHaveLength(1 + count);
      // Every overlapping event is rendered as a clickable arc; none is dropped.
      await expect(within(box).getAllByRole("button")).toHaveLength(count);
    }
  },
};

/**
 * Mixed coverage: one source in the stream fetched the day and holds an event,
 * while the second source failed with nothing cached. The fetched event still
 * draws, and lane 0's gaps stay unknown rather than free.
 */
const MIXED_COVERAGE_EVENT_RINGS = streamRings(
  [COMBINED_STREAM],
  [
    {
      calendarId: "google",
      fetchedRange: STREAM_DAY_RANGE,
      events: [{ id: "g1", calendarId: "google", title: "Standup", start: at(9), end: at(10) }],
    },
    { calendarId: "outlook", fetchedRange: null, cachedRanges: [], events: [] },
  ],
  "day",
  CLOCK_DAY
);

export const StreamMixedCoverage: Story = {
  args: {
    rings: [...slicesForViewOuterRing("day", CLOCK_DAY), ...MIXED_COVERAGE_EVENT_RINGS],
    onSliceClick: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("button")).toHaveLength(1);
    const gapPaths = [...canvasElement.querySelectorAll(`path[stroke="${EVENT_COLORS.unknown}"]`)];
    await expect(gapPaths.length).toBeGreaterThan(0);
  },
};
