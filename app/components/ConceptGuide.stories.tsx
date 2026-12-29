import { useState } from "react";
import { expect, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MultiCircle } from "./timeline";
import { CircleWithArch } from "./AllDayArch";
import { AllDayList } from "./AllDayList";
import { StreamLegend } from "./StreamLegend";
import { DayAgenda } from "./DayAgenda";
import { slicesForViewOuterRing } from "../lib/timeSlices";
import { streamRings, type CalendarEvent, type CalendarEventData } from "../lib/calendarTimeline";
import { allDayForDay } from "../lib/allDay";
import { dayAgenda } from "../lib/dayAgenda";
import { dayClock } from "../lib/dayClock";
import { calendarLabel } from "../lib/calendarLabel";
import { eventWindow } from "../data/eventSlices";
import { STREAM_COLORS, type Stream } from "../data/streams";
import { vars } from "../styles/theme.css";
import {
  page,
  heading,
  subheading,
  lead,
  grid,
  card,
  cardTitle,
  cardText,
  diagramRow,
  figure,
  caption,
  monoMeta,
  anatomyStage,
  circleBox,
  panelStack,
} from "./ConceptGuide.css";

const DAY = new Date(2026, 5, 23);
const NOW = new Date(2026, 5, 23, 14, 20);
const DAY_WINDOW = eventWindow("day", DAY);
const at = (h: number, m = 0) => new Date(2026, 5, 23, h, m).toISOString();

const ANATOMY_STREAMS: Stream[] = [
  { id: "work", name: "Work", color: "blue", visible: true, calendarConnectionIds: ["google"] },
  {
    id: "personal",
    name: "Personal",
    color: "teal",
    visible: true,
    calendarConnectionIds: ["outlook"],
  },
];

const ANATOMY_CALENDARS: CalendarEventData[] = [
  {
    calendarId: "google",
    fetchedRange: DAY_WINDOW,
    events: [
      {
        id: "ad1",
        calendarId: "google",
        title: "Midsummer Eve",
        start: "2026-06-23T00:00:00.000Z",
        end: "2026-06-24T00:00:00.000Z",
        allDay: true,
        kind: "other",
      },
      { id: "w1", calendarId: "google", title: "Deep work", start: at(9), end: at(12) },
      { id: "w2", calendarId: "google", title: "Design sync", start: at(10), end: at(11) },
      { id: "w3", calendarId: "google", title: "Review", start: at(14, 30), end: at(16) },
    ],
  },
  {
    calendarId: "outlook",
    fetchedRange: DAY_WINDOW,
    events: [
      {
        id: "ad2",
        calendarId: "outlook",
        title: "Mara's birthday",
        start: "2026-06-23T00:00:00.000Z",
        end: "2026-06-24T00:00:00.000Z",
        allDay: true,
        kind: "birthday",
      },
      { id: "p1", calendarId: "outlook", title: "Lunch", start: at(12), end: at(13) },
      { id: "p2", calendarId: "outlook", title: "Gym", start: at(18), end: at(19) },
    ],
  },
];

function ConceptsOverview() {
  const [streams, setStreams] = useState(ANATOMY_STREAMS);
  const clock = dayClock("day", DAY, NOW, "en-GB")!;
  const visibleIds = new Set(
    streams.filter((s) => s.visible).flatMap((s) => s.calendarConnectionIds)
  );
  const visibleEvents: CalendarEvent[] = ANATOMY_CALENDARS.filter((c) =>
    visibleIds.has(c.calendarId)
  ).flatMap((c) => c.events);
  const colorByCal = new Map<string, string>();
  for (const s of streams) {
    if (!s.visible) continue;
    for (const id of s.calendarConnectionIds) colorByCal.set(id, vars.streamColor[s.color]);
  }
  const allDay = allDayForDay(visibleEvents, DAY_WINDOW);
  const agenda = dayAgenda(visibleEvents, DAY_WINDOW, NOW, "en-GB", (e) =>
    colorByCal.get(e.calendarId)
  );
  const rings = [
    ...slicesForViewOuterRing("day", DAY),
    ...streamRings(streams, ANATOMY_CALENDARS, "day", DAY),
  ];

  return (
    <div className={page}>
      <header>
        <h1 className={heading}>Circular Time — Concepts &amp; Component Anatomy</h1>
        <p className={lead}>
          Visual addendum to <code>docs/concepts.md</code>. Every example below is rendered with the
          live components — toggle a stream to see how the circle, arch, and agenda stay in sync.
        </p>
      </header>

      <section className={grid}>
        <article className={card}>
          <h2 className={cardTitle}>1. Source</h2>
          <p className={cardText}>
            A connected calendar (Google or Outlook) that supplies events and fetch/cache coverage.
            Each source feeds at most one stream so events are never drawn twice.
          </p>
        </article>
        <article className={card}>
          <h2 className={cardTitle}>2. Event</h2>
          <p className={cardText}>
            A scheduled interval from a source. Timed events become interactive arcs on the circle
            and rows in <code>DayAgenda</code>; day-long events move to <code>AllDayArch</code> and{" "}
            <code>AllDayList</code> in Day view.
          </p>
        </article>
        <article className={card}>
          <h2 className={cardTitle}>3. Stream</h2>
          <p className={cardText}>
            An ordered, named, toggleable ring band coloured by a theme palette key (
            <code>vars.streamColor</code>). Its colour styles the ring arcs,{" "}
            <code>StreamLegend</code> swatch, and <code>DayAgenda</code> dots.
          </p>
        </article>
        <article className={card}>
          <h2 className={cardTitle}>4. Sub-lane &amp; Slice</h2>
          <p className={cardText}>
            Overlapping timed events inside one stream partition into flush concentric sub-lanes via{" "}
            <code>assignLanes</code> so no event is dropped. <code>MultiCircle</code> draws flat{" "}
            <code>Slice</code> arcs without knowing about calendars or streams.
          </p>
        </article>
      </section>

      <section>
        <h2 className={subheading}>Live anatomy</h2>
        <div className={anatomyStage}>
          <div className={card}>
            <h3 className={cardTitle}>AllDayArch + MultiCircle</h3>
            <p className={cardText}>
              Outer clock ring (<code>0–23</code>), <strong>Work</strong> (blue, 2 flush sub-lanes
              where Deep work and Design sync overlap), <strong>Personal</strong> (teal), current
              time hand, and centre clock.
            </p>
            <div className={circleBox}>
              <CircleWithArch items={allDay}>
                <MultiCircle
                  rings={rings}
                  labelFontFamily={vars.font.mono}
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
                    fontFamily: vars.font.mono,
                  }}
                />
              </CircleWithArch>
            </div>
          </div>

          <div className={panelStack}>
            <div className={card}>
              <h3 className={cardTitle}>AllDayList</h3>
              <p className={cardText}>Selectable chips matching the icons on the arch.</p>
              <AllDayList items={allDay} onSelect={() => {}} />
            </div>

            <div className={card}>
              <h3 className={cardTitle}>StreamLegend</h3>
              <p className={cardText}>
                Toggle streams on or off — switches update the rings, arch, and agenda live.
              </p>
              <StreamLegend
                items={streams}
                onToggle={(id, visible) =>
                  setStreams((prev) => prev.map((s) => (s.id === id ? { ...s, visible } : s)))
                }
              />
            </div>

            <div className={card}>
              <h3 className={cardTitle}>DayAgenda</h3>
              <p className={cardText}>
                Timed events in chronological order with stream-coloured dots and Up next.
              </p>
              <DayAgenda items={agenda} calendarName={calendarLabel} onSelect={() => {}} />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Builds `count` distinct single-lane streams (strictly non-overlapping events per stream). */
function distinctStreamsCase(count: number) {
  const streams: Stream[] = Array.from({ length: count }, (_, i) => ({
    id: `s${i}`,
    name: `Stream ${i + 1}`,
    color: STREAM_COLORS[i % STREAM_COLORS.length],
    visible: true,
    calendarConnectionIds: [`c${i}`],
  }));
  const calendars: CalendarEventData[] = Array.from({ length: count }, (_, i) => {
    const morningStart = 7 + (i % 4);
    const afternoonStart = 15 + (i % 3);
    return {
      calendarId: `c${i}`,
      fetchedRange: DAY_WINDOW,
      events: [
        {
          id: `e${i}a`,
          calendarId: `c${i}`,
          title: "Morning",
          start: at(morningStart),
          end: at(morningStart + 2),
        },
        {
          id: `e${i}b`,
          calendarId: `c${i}`,
          title: "Afternoon",
          start: at(afternoonStart),
          end: at(afternoonStart + 2),
        },
      ],
    };
  });
  const eventRings = streamRings(streams, calendars, "day", DAY);
  return {
    rings: [...slicesForViewOuterRing("day", DAY), ...eventRings],
    lineWidth: eventRings[0]?.lineWidth ?? 0,
  };
}

/** Builds 1 stream with `count` simultaneous overlapping events (flush sub-lanes, zero gaps). */
function overlappingSubLanesCase(count: number) {
  const streams: Stream[] = [
    { id: "work", name: "Work", color: "blue", visible: true, calendarConnectionIds: ["google"] },
  ];
  const events: CalendarEvent[] = Array.from({ length: count }, (_, i) => ({
    id: `o${i}`,
    calendarId: "google",
    title: `Event ${i + 1}`,
    // Staggered start/end around 9–15 so every lane steps clearly across the overlap.
    start: at(8 + Math.floor(i / 2), (i % 2) * 30),
    end: at(15 - Math.floor(i / 3), 0),
  }));
  const calendars: CalendarEventData[] = [
    { calendarId: "google", fetchedRange: DAY_WINDOW, events },
  ];
  const eventRings = streamRings(streams, calendars, "day", DAY);
  return {
    rings: [...slicesForViewOuterRing("day", DAY), ...eventRings],
    lineWidth: eventRings[0]?.lineWidth ?? 0,
  };
}

function RingWidthScalingPreview() {
  const counts = [1, 2, 3, 4, 6, 8] as const;
  const centerLabel = {
    primary: "14:20",
    secondary: "Tue 23 Jun",
    color: vars.color.text,
    secondaryColor: vars.color.textMuted,
    haloColor: vars.color.background,
    fontFamily: vars.font.mono,
  };

  return (
    <div className={page}>
      <header>
        <h1 className={heading}>Circle width scaling across 1–8 rings</h1>
        <p className={lead}>
          Each circle starts at <code>24</code> SVG units (1.5× the 16-unit baseline) and narrows as
          more concentric circles are added. Separate streams keep a proportional gap between their
          bands, while overlapping sub-lanes within one stream sit flush with no margin — so
          overlapping events stay noticeably wider.
        </p>
      </header>

      <section>
        <h2 className={subheading}>Distinct streams (with inter-stream gaps)</h2>
        <div className={diagramRow}>
          {counts.map((count) => {
            const { rings, lineWidth } = distinctStreamsCase(count);
            return (
              <figure key={count} className={figure} data-testid={`streams-${count}`}>
                <MultiCircle
                  rings={rings}
                  labelFontFamily={vars.font.mono}
                  centerLabel={centerLabel}
                />
                <figcaption className={caption}>
                  {count === 1 ? "1 stream" : `${count} streams`}
                </figcaption>
                <span className={monoMeta}>lineWidth = {lineWidth.toFixed(1)}</span>
              </figure>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className={subheading}>Overlapping sub-lanes in 1 stream (flush, no margins)</h2>
        <div className={diagramRow}>
          {counts.map((count) => {
            const { rings, lineWidth } = overlappingSubLanesCase(count);
            return (
              <figure key={count} className={figure} data-testid={`sublanes-${count}`}>
                <MultiCircle
                  rings={rings}
                  labelFontFamily={vars.font.mono}
                  centerLabel={centerLabel}
                />
                <figcaption className={caption}>
                  {count === 1 ? "1 event" : `${count} overlapping`}
                </figcaption>
                <span className={monoMeta}>lineWidth = {lineWidth.toFixed(1)}</span>
              </figure>
            );
          })}
        </div>
      </section>
    </div>
  );
}

const meta: Meta = {
  title: "Guide/Concepts & Anatomy",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

/** Visual overview of Sources, Events, Streams, Sub-lanes, and how they map to UI components. */
export const Overview: Story = {
  render: () => <ConceptsOverview />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("heading", { name: /Concepts & Component Anatomy/i })
    ).toBeVisible();
    await expect(canvas.getByRole("switch", { name: "Show Work" })).toBeChecked();
    await expect(canvas.getByRole("switch", { name: "Show Personal" })).toBeChecked();
  },
};

/** Visual evaluation of ring width narrowing for 1–8 distinct streams vs 1–8 flush sub-lanes. */
export const RingWidthScaling: Story = {
  render: () => <RingWidthScalingPreview />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const count of [1, 2, 3, 4, 6, 8]) {
      await expect(canvas.getByTestId(`streams-${count}`)).toBeVisible();
      await expect(canvas.getByTestId(`sublanes-${count}`)).toBeVisible();
    }
  },
};
