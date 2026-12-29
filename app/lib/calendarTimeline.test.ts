import { describe, it, expect } from "vitest";
import {
  assignLanes,
  calendarCoversWindow,
  streamRings,
  type CalendarEventData,
  type LaneInterval,
} from "./calendarTimeline";
import { EVENT_COLORS } from "../data/eventSlices";
import type { Stream, StreamColor } from "../data/streams";
import { vars } from "../styles/theme.css";

const DAY = new Date(2026, 5, 19, 10, 30);
const at = (h: number, m = 0) => new Date(2026, 5, 19, h, m).toISOString();
const DAY_RANGE = {
  start: new Date(2026, 5, 19).toISOString(),
  end: new Date(2026, 5, 20).toISOString(),
};

function calendar(
  id: string,
  events: CalendarEventData["events"],
  extra: Partial<CalendarEventData> = {}
): CalendarEventData {
  return {
    calendarId: id,
    events,
    fetchedRange: DAY_RANGE,
    ...extra,
  };
}

function stream(
  id: string,
  calendarConnectionIds: string[],
  overrides: Partial<Stream> = {}
): Stream {
  return {
    id,
    name: id,
    color: "blue",
    visible: true,
    calendarConnectionIds,
    ...overrides,
  };
}

function event(
  calendarId: string,
  id: string,
  startH: number,
  endH: number,
  extra: Partial<CalendarEventData["events"][number]> = {}
) {
  return {
    id,
    calendarId,
    title: id,
    start: at(startH),
    end: at(endH),
    ...extra,
  };
}

describe("assignLanes", () => {
  it("returns no lanes for an empty list and drops degenerate intervals", () => {
    expect(assignLanes([])).toEqual([]);
    expect(
      assignLanes([
        { key: "zero", start: 10, end: 10 },
        { key: "backwards", start: 20, end: 10 },
      ])
    ).toEqual([]);
  });

  it("places non-overlapping and back-to-back intervals into one lane", () => {
    const lanes = assignLanes([
      { key: "b", start: 10, end: 11 },
      { key: "a", start: 9, end: 10 },
      { key: "c", start: 12, end: 13 },
    ]);
    expect(lanes).toHaveLength(1);
    expect(lanes[0].map((i) => i.key)).toEqual(["a", "b", "c"]);
  });

  it("assigns overlapping intervals greedily by start, longer end first, then key", () => {
    const items: LaneInterval[] = [
      { key: "short", start: 9, end: 10 },
      { key: "long", start: 9, end: 12 },
      { key: "mid", start: 10, end: 11 },
      { key: "third", start: 10, end: 13 },
    ];
    const lanes = assignLanes(items);
    // Max simultaneous at [10, 11): long, mid, third => 3 lanes, none dropped.
    expect(lanes).toHaveLength(3);
    expect(lanes[0].map((i) => i.key)).toEqual(["long"]);
    // `short` ends at 10, so `third` (longer end 13 > mid's 11) reuses lane 1!
    expect(lanes[1].map((i) => i.key)).toEqual(["short", "third"]);
    expect(lanes[2].map((i) => i.key)).toEqual(["mid"]);
    expect(lanes.flat()).toHaveLength(items.length);
  });

  it("breaks identical-interval ties deterministically by key regardless of input order", () => {
    const a = { key: "g:a", start: 9, end: 10 };
    const b = { key: "g:b", start: 9, end: 10 };
    const c = { key: "o:c", start: 9, end: 10 };
    expect(assignLanes([c, a, b])).toEqual(assignLanes([b, c, a]));
    expect(assignLanes([c, a, b]).map((l) => l[0].key)).toEqual(["g:a", "g:b", "o:c"]);
  });
});

describe("calendarCoversWindow", () => {
  const start = Date.parse("2026-06-19T00:00:00.000Z");
  const end = Date.parse("2026-06-20T00:00:00.000Z");

  it("accepts a covering fetchedRange or stitched cachedRanges", () => {
    expect(
      calendarCoversWindow(
        {
          fetchedRange: { start: "2026-06-19T00:00:00.000Z", end: "2026-06-20T00:00:00.000Z" },
        },
        start,
        end
      )
    ).toBe(true);
    expect(
      calendarCoversWindow(
        {
          fetchedRange: null,
          cachedRanges: [
            { start: "2026-06-19T12:00:00.000Z", end: "2026-06-20T00:00:00.000Z" },
            { start: "2026-06-19T00:00:00.000Z", end: "2026-06-19T12:00:00.000Z" },
          ],
        },
        start,
        end
      )
    ).toBe(true);
  });

  it("rejects when there is a gap or nothing cached", () => {
    expect(calendarCoversWindow({ fetchedRange: null, cachedRanges: [] }, start, end)).toBe(false);
    expect(
      calendarCoversWindow(
        {
          fetchedRange: null,
          cachedRanges: [
            { start: "2026-06-19T00:00:00.000Z", end: "2026-06-19T10:00:00.000Z" },
            { start: "2026-06-19T12:00:00.000Z", end: "2026-06-20T00:00:00.000Z" },
          ],
        },
        start,
        end
      )
    ).toBe(false);
  });
});

describe("streamRings", () => {
  it("returns no rings when no streams are visible with sources", () => {
    const cal = calendar("google", []);
    expect(streamRings([], [cal], "day", DAY)).toEqual([]);
    expect(streamRings([stream("s1", ["google"], { visible: false })], [cal], "day", DAY)).toEqual(
      []
    );
    expect(streamRings([stream("s1", [])], [cal], "day", DAY)).toEqual([]);
  });

  it("produces one nested ring band per visible stream with sources, outermost first", () => {
    const rings = streamRings(
      [
        stream("s1", ["a"], { color: "blue" }),
        stream("empty", [], { color: "rose" }),
        stream("hidden", ["b"], { visible: false, color: "amber" }),
        stream("s2", ["c"], { color: "teal" }),
        stream("s3", ["d"], { color: "violet" }),
      ],
      [calendar("a", []), calendar("b", []), calendar("c", []), calendar("d", [])],
      "week",
      DAY
    );
    expect(rings).toHaveLength(3);
    expect(rings[0].size).toBeGreaterThan(rings[1].size);
    expect(rings[1].size).toBeGreaterThan(rings[2].size);
  });

  it("never shrinks a ring band below the minimum legible size", () => {
    const streams = Array.from({ length: 20 }, (_, i) => stream(`s${i}`, [`c${i}`]));
    const calendars = Array.from({ length: 20 }, (_, i) => calendar(`c${i}`, []));
    const rings = streamRings(streams, calendars, "month", DAY);
    expect(Math.min(...rings.map((r) => r.size))).toBeGreaterThanOrEqual(48);
  });

  it("colours every slice with the stream's palette token and ignores provider event colours", () => {
    const rings = streamRings(
      [
        stream("work", ["conn-g"], { color: "teal" as StreamColor }),
        stream("personal", ["conn-o"], { color: "violet" as StreamColor }),
      ],
      [
        calendar("google", [event("google", "1", 9, 10, { color: "#ff0000" })], {
          connectionId: "conn-g",
        }),
        calendar("outlook", [event("outlook", "2", 14, 15, { color: "#00ff00" })], {
          connectionId: "conn-o",
        }),
      ],
      "day",
      DAY
    );

    const workEvent = rings[0].slices.find((s) => s.eventId === "google:1");
    const personalEvent = rings[1].slices.find((s) => s.eventId === "outlook:2");
    expect(workEvent?.color).toBe(vars.streamColor.teal);
    expect(workEvent?.color).not.toBe("#ff0000");
    expect(personalEvent?.color).toBe(vars.streamColor.violet);
    expect(personalEvent?.color).not.toBe("#00ff00");
  });

  it("widens a stream band both outward and inward for 2 and 3 overlapping events without dropping any", () => {
    const oneEvent = streamRings(
      [stream("all", ["google", "outlook"], { color: "blue" })],
      [calendar("google", [event("google", "g1", 9, 11)]), calendar("outlook", [])],
      "day",
      DAY
    );
    const twoOverlap = streamRings(
      [stream("all", ["google", "outlook"], { color: "blue" })],
      [
        calendar("google", [event("google", "g1", 9, 11)]),
        calendar("outlook", [event("outlook", "o1", 10, 12)]),
      ],
      "day",
      DAY
    );
    const threeOverlap = streamRings(
      [stream("all", ["google", "outlook"], { color: "rose" })],
      [
        calendar("google", [event("google", "g1", 9, 12), event("google", "g2", 9, 11)]),
        calendar("outlook", [event("outlook", "o1", 10, 11)]),
      ],
      "day",
      DAY
    );

    const outerOf = (rings: typeof oneEvent) => rings[0].size / 2;
    const innerOf = (rings: typeof oneEvent) => {
      const last = rings.at(-1)!;
      return last.size / 2 - last.lineWidth;
    };

    expect(oneEvent).toHaveLength(1);
    expect(twoOverlap).toHaveLength(2);
    expect(threeOverlap).toHaveLength(3);

    // More overlapping lanes narrow each individual circle while expanding the
    // combined band outward toward the outer time ring and inward toward the centre.
    expect(oneEvent[0].lineWidth).toBe(24);
    expect(twoOverlap[0].lineWidth).toBeLessThan(oneEvent[0].lineWidth);
    expect(threeOverlap[0].lineWidth).toBeLessThan(twoOverlap[0].lineWidth);
    // Sub-lanes within one stream sit flush edge-to-edge with no margin.
    expect(twoOverlap[0].size / 2 - twoOverlap[0].lineWidth).toBeCloseTo(twoOverlap[1].size / 2, 6);
    expect(outerOf(twoOverlap)).toBeGreaterThan(outerOf(oneEvent));
    expect(outerOf(threeOverlap)).toBeGreaterThan(outerOf(twoOverlap));
    expect(outerOf(threeOverlap)).toBeLessThanOrEqual(116);
    expect(innerOf(twoOverlap)).toBeLessThan(innerOf(oneEvent));
    expect(innerOf(threeOverlap)).toBeLessThan(innerOf(twoOverlap));
    expect(innerOf(threeOverlap)).toBeGreaterThanOrEqual(54);

    // Lane 0 carries free gaps; inner lanes draw only events (transparent spacers).
    expect(
      twoOverlap[0].slices.filter((s) => !s.eventId).every((s) => s.color === EVENT_COLORS.free)
    ).toBe(true);
    expect(
      twoOverlap[1].slices.filter((s) => !s.eventId).every((s) => s.color === "transparent")
    ).toBe(true);
    for (const lane of [...twoOverlap, ...threeOverlap]) {
      expect(lane.slices.reduce((sum, s) => sum + s.degrees, 0)).toBeCloseTo(360, 6);
    }

    const drawnIds = threeOverlap.flatMap((r) =>
      r.slices.flatMap((s) => (s.eventId ? [s.eventId] : []))
    );
    expect(drawnIds).toEqual(["google:g1", "google:g2", "outlook:o1"]);
  });

  it("keeps overlapping sub-lanes on one stream wider than the same number of separate streams", () => {
    const eightOverlaps = streamRings(
      [stream("one", ["google"], { color: "blue" })],
      [
        calendar(
          "google",
          Array.from({ length: 8 }, (_, i) => event("google", `e${i}`, 9, 12))
        ),
      ],
      "day",
      DAY
    );
    const eightStreams = streamRings(
      Array.from({ length: 8 }, (_, i) => stream(`s${i}`, [`c${i}`])),
      Array.from({ length: 8 }, (_, i) => calendar(`c${i}`, [event(`c${i}`, "e", 9, 11)])),
      "day",
      DAY
    );

    expect(eightOverlaps).toHaveLength(8);
    expect(eightStreams).toHaveLength(8);
    // No inter-stream margins means 8 sub-lanes on one stream get wider rings than 8 streams.
    expect(eightOverlaps[0].lineWidth).toBeGreaterThan(eightStreams[0].lineWidth);
    expect(eightStreams[0].lineWidth).toBeGreaterThan(6);
  });

  it("removes day-long events before lane assignment in the day view only", () => {
    const birthday = {
      id: "b",
      calendarId: "google",
      title: "Birthday",
      start: "2026-06-19T00:00:00.000Z",
      end: "2026-06-20T00:00:00.000Z",
      allDay: true,
      kind: "birthday" as const,
    };
    const timed = event("google", "t", 9, 10);
    const cal = calendar("google", [birthday, timed], { fetchedRange: null });
    const s = [stream("s1", ["google"])];

    const dayRings = streamRings(s, [cal], "day", DAY);
    // Birthday is on the arch, so the ring stays 1 lane with only the timed event.
    expect(dayRings).toHaveLength(1);
    expect(dayRings[0].slices.flatMap((sl) => (sl.eventId ? [sl.eventId] : []))).toEqual([
      "google:t",
    ]);

    const weekRings = streamRings(s, [cal], "week", DAY);
    // In week view both events stay on the ring and overlap into 2 lanes.
    expect(weekRings).toHaveLength(2);
    expect(
      weekRings.flatMap((r) => r.slices.flatMap((sl) => (sl.eventId ? [sl.eventId] : [])))
    ).toEqual(["google:b", "google:t"]);
  });

  describe("mixed coverage across a stream's sources", () => {
    it("marks gaps free only when every source covers the window", () => {
      const rings = streamRings(
        [stream("combined", ["google", "outlook"])],
        [
          calendar("google", [event("google", "g1", 9, 10)], { fetchedRange: DAY_RANGE }),
          calendar("outlook", [], { fetchedRange: null, cachedRanges: [DAY_RANGE] }),
        ],
        "day",
        DAY
      );
      expect(
        rings[0].slices.filter((s) => !s.eventId).every((s) => s.color === EVENT_COLORS.free)
      ).toBe(true);
    });

    it("marks lane 0 gaps unknown when one source failed without cache coverage", () => {
      const rings = streamRings(
        [stream("combined", ["google", "outlook"])],
        [
          calendar("google", [event("google", "g1", 9, 10)], { fetchedRange: DAY_RANGE }),
          calendar("outlook", [], { fetchedRange: null, cachedRanges: [] }),
        ],
        "day",
        DAY
      );
      // The fetched source's event still renders, while gaps are unknown.
      expect(rings[0].slices.find((s) => s.eventId === "google:g1")).toBeDefined();
      expect(
        rings[0].slices.filter((s) => !s.eventId).every((s) => s.color === EVENT_COLORS.unknown)
      ).toBe(true);
    });

    it("marks gaps unknown when a source is missing from calendars", () => {
      const rings = streamRings(
        [stream("combined", ["google", "missing"])],
        [calendar("google", [], { fetchedRange: DAY_RANGE })],
        "day",
        DAY
      );
      expect(rings[0].slices).toEqual([{ color: EVENT_COLORS.unknown, degrees: 360 }]);
    });
  });
});
