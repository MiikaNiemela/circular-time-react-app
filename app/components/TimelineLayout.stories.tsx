import { useMemo, useState } from "react";
import { expect } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { TimelineLayout } from "./TimelineLayout";
import { StreamLegend } from "./StreamLegend";
import { SegmentedControl } from "./SegmentedControl";
import { PeriodNavigator } from "./PeriodNavigator";
import { MultiCircle } from "./timeline";
import { CircleWithArch } from "./AllDayArch";
import { AllDayList } from "./AllDayList";
import { DayAgenda } from "./DayAgenda";
import { EventDetail } from "./EventDetail";
import { slicesForViewOuterRing } from "../lib/timeSlices";
import {
  calendarSourceId,
  streamRings,
  type CalendarEvent,
  type CalendarEventData,
} from "../lib/calendarTimeline";
import { allDayForDay } from "../lib/allDay";
import { dayAgenda } from "../lib/dayAgenda";
import { dayClock } from "../lib/dayClock";
import { calendarLabel } from "../lib/calendarLabel";
import { eventWindow } from "../data/eventSlices";
import type { Stream } from "../data/streams";
import { circleFrame, timeline } from "../routes/home.css";
import { vars } from "../styles/theme.css";

const DAY = new Date(2026, 5, 23);
const NOW = new Date(2026, 5, 23, 14, 20);
const DAY_WINDOW = eventWindow("day", DAY);
const at = (h: number, m = 0) => new Date(2026, 5, 23, h, m).toISOString();

const SAMPLE_STREAMS: Stream[] = [
  {
    id: "work",
    name: "Work",
    color: "blue",
    visible: true,
    calendarConnectionIds: ["google"],
  },
  {
    id: "personal",
    name: "Personal",
    color: "teal",
    visible: true,
    calendarConnectionIds: ["outlook"],
  },
];

const SAMPLE_CALENDARS: CalendarEventData[] = [
  {
    calendarId: "google",
    fetchedRange: DAY_WINDOW,
    events: [
      {
        id: "ad-holiday",
        calendarId: "google",
        title: "Midsummer Eve",
        start: "2026-06-23T00:00:00.000Z",
        end: "2026-06-24T00:00:00.000Z",
        allDay: true,
        kind: "other",
      },
      { id: "w1", calendarId: "google", title: "Standup", start: at(8, 30), end: at(9) },
      { id: "w2", calendarId: "google", title: "Deep work", start: at(9), end: at(12) },
      { id: "w3", calendarId: "google", title: "Architecture sync", start: at(10), end: at(11) },
      { id: "w4", calendarId: "google", title: "1:1 · Mara", start: at(13), end: at(13, 30) },
      { id: "w5", calendarId: "google", title: "Design review", start: at(14, 30), end: at(16) },
      { id: "w6", calendarId: "google", title: "Focus block", start: at(16, 15), end: at(17, 30) },
    ],
  },
  {
    calendarId: "outlook",
    fetchedRange: DAY_WINDOW,
    events: [
      {
        id: "ad-bday",
        calendarId: "outlook",
        title: "Mara's birthday",
        start: "2026-06-23T00:00:00.000Z",
        end: "2026-06-24T00:00:00.000Z",
        allDay: true,
        kind: "birthday",
      },
      {
        id: "ad-leave",
        calendarId: "outlook",
        title: "Annual leave",
        start: "2026-06-23T00:00:00.000Z",
        end: "2026-06-24T00:00:00.000Z",
        allDay: true,
        kind: "time-off",
      },
      { id: "p1", calendarId: "outlook", title: "Lunch", start: at(12), end: at(13) },
      { id: "p2", calendarId: "outlook", title: "Gym", start: at(18, 15), end: at(19) },
      { id: "p3", calendarId: "outlook", title: "Dinner", start: at(19, 30), end: at(20, 30) },
    ],
  },
];

/** The full layout inside a box of the given width, populated with sample calendar events. */
function LayoutAt({ width }: { width: number }) {
  const [streams, setStreams] = useState(SAMPLE_STREAMS);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const { visibleEvents, eventById, colorByEventKey } = useMemo(() => {
    const byId = new Map(SAMPLE_CALENDARS.map((c) => [calendarSourceId(c), c]));
    const events: CalendarEvent[] = [];
    const lookup = new Map<string, CalendarEvent>();
    const colors = new Map<string, string>();

    for (const stream of streams) {
      if (!stream.visible) continue;
      const color = vars.streamColor[stream.color];
      for (const sourceId of stream.calendarConnectionIds) {
        const cal = byId.get(sourceId);
        if (!cal) continue;
        for (const evt of cal.events) {
          const key = `${evt.calendarId}:${evt.id}`;
          const coloured = { ...evt, color };
          events.push(coloured);
          lookup.set(key, coloured);
          colors.set(key, color);
        }
      }
    }
    return { visibleEvents: events, eventById: lookup, colorByEventKey: colors };
  }, [streams]);

  const clock = dayClock("day", DAY, NOW, "en-GB")!;
  const allDay = useMemo(() => allDayForDay(visibleEvents, DAY_WINDOW), [visibleEvents]);
  const agendaItems = useMemo(
    () =>
      dayAgenda(visibleEvents, DAY_WINDOW, NOW, "en-GB", (evt) =>
        colorByEventKey.get(`${evt.calendarId}:${evt.id}`)
      ),
    [visibleEvents, colorByEventKey]
  );
  const rings = useMemo(
    () => [
      ...slicesForViewOuterRing("day", DAY),
      ...streamRings(streams, SAMPLE_CALENDARS, "day", DAY),
    ],
    [streams]
  );

  return (
    <div data-testid="frame" style={{ width, outline: "1px dashed #999" }}>
      <TimelineLayout
        brand={<span>Circular Time</span>}
        actions={<button type="button">⚙</button>}
        controls={
          <>
            <SegmentedControl value="day" onChange={() => {}} />
            <PeriodNavigator view="day" value={DAY} onChange={() => {}} now={NOW} />
          </>
        }
        circle={
          <div className={circleFrame}>
            <CircleWithArch items={allDay}>
              <MultiCircle
                rings={rings}
                onSliceClick={(slice) => {
                  if (!slice.eventId) return;
                  const evt = eventById.get(slice.eventId);
                  if (evt) setSelectedEvent(evt);
                }}
                labelFontFamily={vars.font.mono}
                className={timeline}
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
        }
        sections={[
          {
            id: "all-day",
            title: "All day",
            content: <AllDayList items={allDay} onSelect={setSelectedEvent} />,
          },
          {
            id: "streams",
            title: "Streams",
            content: (
              <StreamLegend
                items={streams}
                onToggle={(id, visible) =>
                  setStreams((prev) => prev.map((s) => (s.id === id ? { ...s, visible } : s)))
                }
              />
            ),
          },
          {
            id: "agenda",
            title: "Tuesday, June 23",
            content: (
              <DayAgenda
                items={agendaItems}
                calendarName={calendarLabel}
                onSelect={setSelectedEvent}
              />
            ),
          },
        ]}
      />
      {selectedEvent && (
        <EventDetail event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      )}
    </div>
  );
}

const meta: Meta<typeof LayoutAt> = {
  title: "Layout/TimelineLayout",
  component: LayoutAt,
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj<typeof LayoutAt>;

const box = (el: Element) => el.getBoundingClientRect();
const part = (root: HTMLElement, name: string) =>
  root.querySelector<HTMLElement>(`[data-layout="${name}"]`)!;

/** Checks the layout: column count, visual order, populated events, and no horizontal overflow. */
async function checkLayout(root: HTMLElement, columns: 1 | 2, sections: string[]) {
  const body = part(root, "body");
  const frame = root.querySelector<HTMLElement>('[data-testid="frame"]')!;
  const brand = box(part(root, "brand"));
  const controls = box(part(root, "controls"));
  const circle = box(part(root, "circle"));
  const panel = box(part(root, "panel"));

  await expect(getComputedStyle(body).gridTemplateColumns.split(" ")).toHaveLength(columns);
  if (columns === 1) {
    // Controls sit below the brand row, then the circle, then the panel.
    await expect(controls.top).toBeGreaterThanOrEqual(brand.bottom);
    await expect(circle.top).toBeGreaterThanOrEqual(controls.bottom);
    await expect(panel.top).toBeGreaterThanOrEqual(circle.bottom);
  } else {
    // Controls share the header row; the panel sits beside the circle.
    await expect(controls.top).toBeLessThan(brand.bottom);
    await expect(panel.left).toBeGreaterThanOrEqual(circle.right);
    await expect(Math.abs(panel.top - circle.top)).toBeLessThan(1);
  }
  // The sections that are shown, top to bottom.
  const shown = [...root.querySelectorAll<HTMLElement>("[data-section]")]
    .filter((el) => getComputedStyle(el).display !== "none")
    .sort((a, b) => box(a).top - box(b).top)
    .map((el) => el.dataset.section);
  await expect(shown).toEqual(sections);
  await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
  const circleSvg = part(root, "circle").querySelector("svg:not([data-all-day-arch])")!;
  await expect(box(circleSvg).width).toBeLessThanOrEqual(560);
  // Real calendar events render on the circle, arch, and agenda.
  await expect(circleSvg.querySelectorAll('[role="button"]').length).toBeGreaterThan(0);
  await expect(part(root, "circle").querySelector("[data-all-day-arch='true']")).not.toBeNull();
}

/** Phone (390 px): one column in reading order. */
export const Mobile390: Story = {
  args: { width: 390 },
  play: async ({ canvasElement }) =>
    checkLayout(canvasElement, 1, ["all-day", "streams", "agenda"]),
};

/** Tablet (768 px): still one column; the circle is capped at 560 px and centred. */
export const Tablet768: Story = {
  args: { width: 768 },
  play: async ({ canvasElement }) =>
    checkLayout(canvasElement, 1, ["all-day", "streams", "agenda"]),
};

/** Desktop (1280 px): header row, circle left, panel right. */
export const Desktop1280: Story = {
  args: { width: 1280 },
  play: async ({ canvasElement }) =>
    checkLayout(canvasElement, 2, ["all-day", "streams", "agenda"]),
};

/** Times and numerals use the mono face; prose uses the UI face. */
export const Typography: Story = {
  args: { width: 1280 },
  play: async ({ canvasElement }) => {
    const family = (el: Element) => getComputedStyle(el).fontFamily;
    const navigatorDate = canvasElement.querySelector('[aria-label="Navigate periods"] span')!;
    const hourLabel = canvasElement.querySelector("svg textPath")!.closest("text")!;
    const prose = canvasElement.querySelector('[data-section="streams"] li span:nth-of-type(2)')!;
    await expect(family(navigatorDate)).toMatch(/^"IBM Plex Mono"/);
    await expect(family(hourLabel)).toMatch(/^"IBM Plex Mono"/);
    await expect(family(prose)).toMatch(/^"Hanken Grotesk"/);
  },
};
