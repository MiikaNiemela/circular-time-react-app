# Concepts and visual guide

This guide defines the core domain concepts in **Circular Time** and shows how data flows from external calendar sources onto the circular timeline and its companion UI components.

For live interactive diagrams rendered with the real components (including a side-by-side ring-width scaling check), open **Guide → Concepts & Anatomy** in Storybook (`npm run storybook`).

---

## Core concepts

### Source

A **source** is a connected feed of time data belonging to an account. Today every source is a calendar connection (`kind: "calendar"` — Google Calendar or Outlook / Microsoft 365); the schema keeps `kind` generic so time trackers or health feeds can be added later without changing streams.

- A source belongs to **at most one stream** (`StreamSource.calendarConnectionId` is unique), so no event is drawn twice.
- Each source tracks its own fetch/cache coverage (`fetchedRange` and `cachedRanges`).

### Event

An **event** (`CalendarEvent`) is a single time interval `[start, end)` coming from a source. Events split into two visual roles in the Day view:

- **Timed event:** has a start and end within (or crossing) the day. It renders as a clickable arc on its stream's ring band and as a row in `DayAgenda`. Events crossing a period boundary are clamped to the shown window (`startedEarlier` / `endsLater`).
- **Day-long event:** an all-day event (`allDay: true`) or whole-day time off (`00:00`–`24:00`). In the Day view it leaves the ring so it does not consume a full 360° lane, and appears instead as a classified icon (`birthday`, `time-off`, or `other`) on `AllDayArch` above the circle and as a selectable chip in `AllDayList`. In Week, Month, and Year views it stays on the ring.

### Stream

A **stream** (`Stream`) is an ordered, named, palette-coloured, toggleable ring band on the circle, fed by one or more sources:

- **Identity & order:** each stream has a name, a `position` (`0` = outermost ring band), and a `visible` flag persisted per account (`POST /streams`).
- **Colour:** stored as a theme palette key (`blue`, `teal`, `violet`, `amber`, `rose`, `green`) and resolved through `vars.streamColor` in light and dark themes. A stream's colour sets its ring arcs, its `StreamLegend` swatch, and its `DayAgenda` dots (provider event colours are ignored).
- **Coverage:** a stream's gaps count as `free` only when **every** source feeding it covers the shown window; otherwise gaps are `unknown`.
- **Empty streams:** disconnecting a calendar removes its source; an empty stream keeps its name and position in Settings but is not drawn on the circle.

### Sub-lane

When two or more timed events inside the **same stream** overlap in time, `assignLanes` (`app/lib/calendarTimeline.ts`) partitions them greedily into concentric **sub-lanes**:

- Intervals are sorted by start time, then longer end first, then key; each takes the first free lane.
- The number of sub-lanes equals the maximum number of simultaneous events, and **no event is dropped**.
- Sub-lanes within a stream sit flush edge-to-edge (no margin between them) while separate streams keep a breathing gap between their bands.
- Lane 0 carries the stream's `free` / `unknown` gap metadata; inner sub-lanes draw only events.

### Dynamic ring width

Ring thickness is not fixed:

- A single circle starts at the maximum radial width (`24` SVG units in the 280-unit coordinate system).
- As the total number of concentric circles (streams + sub-lanes) grows, each individual circle narrows smoothly while the combined band widens both outward toward the outer time ring and inward toward the centre clock, scaling proportionally so rings never collide with either.

### Slice and RingConfig (presentational core)

`Circle` and `MultiCircle` (`app/components/timeline/`) know nothing about calendars, events, or streams. They consume flat `RingConfig[]` arrays of `Slice` values (`{ color, degrees, eventId?, label?, visible? }`):

- Slices with an `eventId` render opaque and become interactive buttons when `onSliceClick` is passed.
- Slices without an `eventId` stay transparent (`strokeOpacity: 0`) to preserve 360° arc positioning, unless they opt in with `visible: true` (used for the outer clock ring and decorative stories).

---

## Visual addendum

### Data pipeline: Source → Event → Stream → Sub-lane → Slice

```mermaid
flowchart LR
    S1["Source\n(Google Calendar)"] --> E["Events\n(timed + day-long)"]
    S2["Source\n(Outlook)"] --> E
    E -->|"day-long\n(Day view)"| AD["AllDayArch +\nAllDayList"]
    E -->|"timed events"| ST["Stream\n(name, colour, order, visible)"]
    ST -->|"assignLanes()"| SL["Concentric Sub-lanes\n(flush within stream)"]
    SL -->|"streamRings()"| RC["RingConfig[] / Slice[]\n(dynamic width in annulus)"]
    RC --> MC["MultiCircle\n(SVG rings + hand + clock)"]
    ST --> LG["StreamLegend\n(colour swatch + switch)"]
    E -->|"timed + stream colour"| AG["DayAgenda\n(ordered list + Up next)"]
    MC & AD & AG -->|"click / select"| ED["EventDetail\n(modal dialog)"]
```

### Timeline screen anatomy (`TimelineLayout`)

```mermaid
flowchart TB
    subgraph Shell["TimelineLayout (container-query responsive)"]
        HDR["Header: Brand · SegmentedControl (Day/Week/Month/Year) · PeriodNavigator · DarkModeToggle · Settings"]
        subgraph Body["Main body (1 column < 1024 px, 2 columns ≥ 1024 px)"]
            subgraph Left["Circle column (max 560 px)"]
                ARCH["AllDayArch — day-long icons arched above 12 o'clock"]
                RING["MultiCircle — outer clock ring + stream bands + sub-lanes + now hand + centre clock"]
                BLANK["BlankStateMessage — shown when no sources / all hidden / reconnect / unavailable / empty"]
            end
            subgraph Right["Panel sections (reading order)"]
                SEC1["All day — AllDayList (selectable chips)"]
                SEC2["Streams — StreamLegend (palette swatches + visibility switches) + time-lapse toggle"]
                SEC3["Day agenda — DayAgenda (24 h times, stream-coloured dots, Up next)"]
            end
        end
    end
```

---

## Component and module map

| Concept | Code | Storybook |
|---|---|---|
| Stream model & validation | `app/data/streams.ts`, `app/routes/streams.ts` | — |
| Lane partitioning & ring sizing | `assignLanes`, `streamRings` in `app/lib/calendarTimeline.ts` | `Timeline / MultiCircle / Stream Sub Lanes`, `Guide / Concepts & Anatomy` |
| Single & multi-ring SVG core | `app/components/timeline/Circle.tsx`, `MultiCircle.tsx` | `Timeline / Circle`, `Timeline / MultiCircle` |
| Day-long icons & chips | `app/components/AllDayArch.tsx`, `AllDayList.tsx` | `Timeline / AllDayArch` |
| Stream legend & toggles | `app/components/StreamLegend.tsx` | `Components / StreamLegend` |
| Stream management in Settings | `app/components/StreamSettings.tsx`, `app/routes/settings.tsx` | `Components / StreamSettings`, `Routes / Settings` |
| Day agenda | `app/lib/dayAgenda.ts`, `app/components/DayAgenda.tsx` | `Timeline / DayAgenda` |
| Responsive page shell | `app/components/TimelineLayout.tsx`, `app/routes/home.tsx` | `Layout / TimelineLayout`, `Routes / Home` |
