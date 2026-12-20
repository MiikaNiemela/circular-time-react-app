/**
 * Composes the timeline's event rings from streams and per-calendar event data.
 *
 * Each visible stream with at least one source produces a concentric ring band
 * nested inside the background time-grid rings, ordered outermost first.
 * Overlapping events within a stream are split across concentric sub-lanes
 * inside that stream's band so no event is dropped.
 *
 * This module is pure: it takes streams and already-fetched events and produces
 * `RingConfig`s for `MultiCircle`.
 */

import type { RingConfig, Slice } from "../components/timeline";
import type { CalendarEvent, TimeRange } from "../data";
import { EVENT_COLORS, eventInterval, eventWindow } from "../data/eventSlices";
import type { Stream } from "../data/streams";
import { vars } from "../styles/theme.css";
import { isDayLong } from "./allDay";
import type { TimeView } from "../components/SegmentedControl";

export type { CalendarEvent };

/** Per-calendar events plus the range fetched for them. */
export interface CalendarEventData {
  calendarId: string;
  /** Database id of the CalendarConnection, when served from an account. */
  connectionId?: string;
  events: CalendarEvent[];
  /** Range fetched for this calendar, or null if never fetched. */
  fetchedRange: TimeRange | null;
  /**
   * When the read fell back to the cache: the cached months it found. Lets the
   * page tell whether the period it shows is cached even when `fetchedRange`
   * (the whole read) is not.
   */
  cachedRanges?: TimeRange[];
}

/** An interval to place into a non-overlapping sub-lane. */
export interface LaneInterval {
  key: string;
  start: number;
  end: number;
}

/**
 * Annular bounds (in the 280-unit SVG coordinate system) available for stream
 * rings inside the outer time-grid ring (`size = 280`, `lineWidth = 20`, inner
 * radius `120`) and outside the centre clock (`radius ≈ 54`).
 */
const OUTER_LIMIT_RADIUS = 116;
const INNER_LIMIT_RADIUS = 54;
const MAX_RADIAL_SPAN = OUTER_LIMIT_RADIUS - INNER_LIMIT_RADIUS;
/** Widest radial width for a single circle (1.5× the 16-unit baseline). */
const MAX_LANE_WIDTH = 24;
/** Narrowing step per additional concentric circle before hitting annulus fit. */
const LANE_TAPER_STEP = 0.25;
/** Radial breathing room between separate streams (sub-lanes sit flush at 0). */
const STREAM_GAP = 5;
/** Maximum inter-stream gap as a fraction of lane width when many streams stack. */
const STREAM_GAP_RATIO = 0.3;
/** Share of unused radial slack placed outside the outermost stream ring. */
const OUTER_SLACK_RATIO = 0.15;

/**
 * Key matching a calendar to `Stream.calendarConnectionIds`: the database
 * connection id when present, or `calendarId` in fixtures and tests.
 */
export function calendarSourceId(
  calendar: Pick<CalendarEventData, "calendarId" | "connectionId">
): string {
  return calendar.connectionId ?? calendar.calendarId;
}

/** True when a calendar's fetched or cached ranges cover `[start, end)` without a gap. */
export function calendarCoversWindow(
  calendar: Pick<CalendarEventData, "fetchedRange" | "cachedRanges">,
  start: number,
  end: number
): boolean {
  const ranges = [
    ...(calendar.fetchedRange ? [calendar.fetchedRange] : []),
    ...(calendar.cachedRanges ?? []),
  ]
    .map((r) => ({ start: new Date(r.start).getTime(), end: new Date(r.end).getTime() }))
    .sort((a, b) => a.start - b.start);
  let reached = start;
  for (const r of ranges) {
    if (r.start > reached) break;
    reached = Math.max(reached, r.end);
    if (reached >= end) return true;
  }
  return reached >= end;
}

/**
 * Greedy interval partitioning for overlapping events within one stream.
 *
 * Intervals are ordered by start, then longer end first, then key, and each
 * takes the first lane whose previous interval has ended (`laneEnd <= start`).
 * The number of lanes equals the maximum number of simultaneous intervals, and
 * no valid interval (`end > start`) is dropped.
 */
export function assignLanes<T extends LaneInterval>(intervals: readonly T[]): T[][] {
  const sorted = intervals
    .filter((item) => item.end > item.start)
    .sort(
      (a, b) => a.start - b.start || b.end - a.end || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
    );

  const lanes: T[][] = [];
  const laneEnds: number[] = [];

  for (const item of sorted) {
    const target = laneEnds.findIndex((end) => end <= item.start);
    if (target === -1) {
      lanes.push([item]);
      laneEnds.push(item.end);
    } else {
      lanes[target].push(item);
      laneEnds[target] = item.end;
    }
  }

  return lanes;
}

/** Converts one non-overlapping lane of clamped intervals into 360° of slices. */
function laneToSlices(
  lane: readonly LaneInterval[],
  windowStart: number,
  windowEnd: number,
  eventColor: string,
  gapColor: string
): Slice[] {
  const windowMs = windowEnd - windowStart;
  if (windowMs <= 0) return [];

  const slices: Slice[] = [];
  let cursor = windowStart;

  for (const item of lane) {
    if (item.start > cursor) {
      slices.push({ color: gapColor, degrees: ((item.start - cursor) / windowMs) * 360 });
    }
    slices.push({
      color: eventColor,
      degrees: ((item.end - item.start) / windowMs) * 360,
      eventId: item.key,
    });
    cursor = item.end;
  }

  if (cursor < windowEnd) {
    slices.push({ color: gapColor, degrees: ((windowEnd - cursor) / windowMs) * 360 });
  }

  return slices;
}

/**
 * Builds concentric ring bands for every visible stream with at least one
 * source, ordered outermost first.
 *
 * - A stream counts as fetched only when every one of its sources covers the
 *   shown window (via `fetchedRange` or `cachedRanges`). Otherwise lane 0's
 *   gaps carry `EVENT_COLORS.unknown`.
 * - Every event slice uses the stream's palette token (`vars.streamColor`),
 *   ignoring any provider-supplied event colour.
 * - In the day view, day-long events are removed before lane assignment so they
 *   stay on the arch and do not split the ring into extra lanes.
 * - Ring widths are dynamic: each lane takes `BASE_LANE_WIDTH` until the total
 *   span exceeds the annulus between the centre clock and outer time ring, at
 *   which point all lanes scale proportionally to fit. Adding overlapping
 *   sub-lanes widens the stream band both outward towards the outer time ring
 *   and inward towards the centre. Lane 0 carries free/unknown gaps; inner
 *   lanes draw only events.
 */
export function streamRings(
  streams: readonly Stream[],
  calendars: readonly CalendarEventData[],
  view: TimeView,
  now: Date
): RingConfig[] {
  const window = eventWindow(view, now);
  const windowStart = new Date(window.start).getTime();
  const windowEnd = new Date(window.end).getTime();
  const dayWindow = view === "day" ? window : null;

  const calendarById = new Map<string, CalendarEventData>();
  for (const cal of calendars) {
    calendarById.set(calendarSourceId(cal), cal);
  }

  const drawn = streams.filter((s) => s.visible && s.calendarConnectionIds.length > 0);
  if (drawn.length === 0) return [];

  // Partition every drawn stream first so we know the total lane count and can
  // size and centre all bands dynamically within [INNER_LIMIT_RADIUS, OUTER_LIMIT_RADIUS].
  const prepared = drawn.map((stream) => {
    const resolved = stream.calendarConnectionIds.map((id) => calendarById.get(id));
    const isFetched = resolved.every(
      (cal) => cal !== undefined && calendarCoversWindow(cal, windowStart, windowEnd)
    );
    const gapColor = isFetched ? EVENT_COLORS.free : EVENT_COLORS.unknown;

    const rawEvents = resolved.flatMap((cal) => (cal ? cal.events : []));
    const eligible = dayWindow ? rawEvents.filter((e) => !isDayLong(e, dayWindow)) : rawEvents;

    const intervals: LaneInterval[] = eligible
      .map((event) => {
        const interval = eventInterval(event);
        return {
          key: `${event.calendarId}:${event.id}`,
          start: Math.max(windowStart, Math.min(windowEnd, interval.start)),
          end: Math.max(windowStart, Math.min(windowEnd, interval.end)),
        };
      })
      .filter((item) => item.end > item.start);

    const lanes = assignLanes(intervals);
    return {
      stream,
      gapColor,
      lanes,
      laneCount: Math.max(1, lanes.length),
    };
  });

  const totalLanes = prepared.reduce((sum, p) => sum + p.laneCount, 0);
  const gapCount = prepared.length - 1;

  // Each added circle narrows individual lane width smoothly from MAX_LANE_WIDTH,
  // while still widening the combined band until all lanes fill the annulus.
  // Inter-stream gaps stay proportional to lane width (at most STREAM_GAP) so
  // crowded multi-stream layouts keep legible rings; single-stream sub-lanes
  // have no gaps at all and therefore stay wider.
  const taperedWidth = MAX_LANE_WIDTH / (1 + LANE_TAPER_STEP * (totalLanes - 1));
  let laneWidth: number;
  let streamGap: number;
  if (gapCount === 0) {
    streamGap = 0;
    laneWidth = Math.min(taperedWidth, MAX_RADIAL_SPAN / totalLanes);
  } else {
    const fixedGapWidth = Math.min(
      taperedWidth,
      (MAX_RADIAL_SPAN - gapCount * STREAM_GAP) / totalLanes
    );
    if (STREAM_GAP <= fixedGapWidth * STREAM_GAP_RATIO) {
      laneWidth = fixedGapWidth;
      streamGap = STREAM_GAP;
    } else {
      laneWidth = Math.min(
        taperedWidth,
        MAX_RADIAL_SPAN / (totalLanes + gapCount * STREAM_GAP_RATIO)
      );
      streamGap = Math.min(STREAM_GAP, laneWidth * STREAM_GAP_RATIO);
    }
  }
  const totalThickness = totalLanes * laneWidth + gapCount * streamGap;
  const slack = Math.max(0, MAX_RADIAL_SPAN - totalThickness);

  // Place most of the slack around the centre clock, and a small share outside,
  // so adding sub-lanes widens the rings both outward and inward.
  let outerRadius = OUTER_LIMIT_RADIUS - slack * OUTER_SLACK_RATIO;
  const rings: RingConfig[] = [];

  for (const [bandIndex, { stream, gapColor, lanes }] of prepared.entries()) {
    if (bandIndex > 0) outerRadius -= streamGap;

    if (lanes.length === 0) {
      rings.push({
        slices: [{ color: gapColor, degrees: 360 }],
        lineWidth: laneWidth,
        size: outerRadius * 2,
      });
      outerRadius -= laneWidth;
      continue;
    }

    const eventColor = vars.streamColor[stream.color];
    for (const [laneIndex, lane] of lanes.entries()) {
      const slices = laneToSlices(
        lane,
        windowStart,
        windowEnd,
        eventColor,
        laneIndex === 0 ? gapColor : "transparent"
      );
      rings.push({ slices, lineWidth: laneWidth, size: outerRadius * 2 });
      outerRadius -= laneWidth;
    }
  }

  return rings;
}
