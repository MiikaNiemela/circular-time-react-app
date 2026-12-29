import { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StreamSettings } from "./StreamSettings";
import { moveItem, type Stream } from "../data/streams";
import { vars } from "../styles/theme.css";

const STREAMS: Stream[] = [
  { id: "s1", name: "Work", color: "blue", visible: true, calendarConnectionIds: ["c1"] },
  { id: "s2", name: "Personal", color: "teal", visible: false, calendarConnectionIds: ["c2"] },
  { id: "s3", name: "Archive", color: "violet", visible: true, calendarConnectionIds: [] },
];

const LABELS: Record<string, string> = { c1: "Google Calendar", c2: "Outlook" };

function renderList(streams: Stream[] = STREAMS) {
  const callbacks = {
    onRename: vi.fn(),
    onMove: vi.fn(),
    onToggleVisible: vi.fn(),
    onDelete: vi.fn(),
  };
  const view = render(
    <StreamSettings streams={streams} calendarName={(id) => LABELS[id] ?? id} {...callbacks} />
  );
  return { ...view, ...callbacks };
}

describe("StreamSettings", () => {
  it("lists streams in ring order with swatches, assigned calendars, and switches", () => {
    renderList();

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector<HTMLElement>("[data-stream-color]")?.style.background).toBe(
      vars.streamColor.blue
    );
    expect(rows[0].textContent).toContain("Google Calendar");
    expect(rows[1].textContent).toContain("Outlook");
    expect(rows[2].textContent).toContain("No calendars");

    expect((screen.getByRole("switch", { name: "Show Work" }) as HTMLInputElement).checked).toBe(
      true
    );
    expect(
      (screen.getByRole("switch", { name: "Show Personal" }) as HTMLInputElement).checked
    ).toBe(false);
  });

  it("renames a stream only when the draft is non-empty and changed", () => {
    const { onRename } = renderList();
    const input = screen.getByRole("textbox", { name: "Name for Work" });
    const saveButtons = screen.getAllByRole("button", { name: "Save" }) as HTMLButtonElement[];
    expect(saveButtons[0].disabled).toBe(true);

    fireEvent.change(input, { target: { value: "   " } });
    expect(saveButtons[0].disabled).toBe(true);

    fireEvent.change(input, { target: { value: "  Client work  " } });
    expect(saveButtons[0].disabled).toBe(false);

    fireEvent.submit(input.closest("form")!);
    expect(onRename).toHaveBeenCalledWith("s1", "Client work");
  });

  it("keeps the rename input focusable via readOnly while busy and blocks duplicate submits", () => {
    const onRename = vi.fn();
    function RenameHarness() {
      const [busy, setBusy] = useState(false);
      return (
        <StreamSettings
          streams={STREAMS}
          calendarName={(id) => LABELS[id] ?? id}
          onRename={(id, name) => {
            onRename(id, name);
            setBusy(true);
          }}
          onMove={vi.fn()}
          onToggleVisible={vi.fn()}
          onDelete={vi.fn()}
          busy={busy}
        />
      );
    }

    render(<RenameHarness />);
    const input = screen.getByRole("textbox", { name: "Name for Work" }) as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: "Client work" } });
    fireEvent.submit(input.closest("form")!);

    expect(onRename).toHaveBeenCalledTimes(1);
    expect(input.disabled).toBe(false);
    expect(input.readOnly).toBe(true);
    expect(document.activeElement).toBe(input);

    // Edits and duplicate Enter submits are ignored while saving.
    fireEvent.change(input, { target: { value: "Other" } });
    expect(input.value).toBe("Client work");
    fireEvent.submit(input.closest("form")!);
    expect(onRename).toHaveBeenCalledTimes(1);
  });

  it("disables Move up on the first stream and Move down on the last stream", () => {
    const { onMove } = renderList();
    expect(
      (screen.getByRole("button", { name: "Move up: Work" }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Move down: Archive" }) as HTMLButtonElement).disabled
    ).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Move up: Personal" }));
    fireEvent.click(screen.getByRole("button", { name: "Move down: Work" }));
    expect(onMove).toHaveBeenNthCalledWith(1, "s2", "up");
    expect(onMove).toHaveBeenNthCalledWith(2, "s1", "down");
  });

  it("offers Delete only for empty streams", () => {
    const { onDelete } = renderList();
    expect(screen.queryByRole("button", { name: "Delete Work" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Personal" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Delete Archive" }));
    expect(onDelete).toHaveBeenCalledWith("s3");
  });

  it("toggles stream visibility through the switch", () => {
    const { onToggleVisible } = renderList();
    fireEvent.click(screen.getByRole("switch", { name: "Show Work" }));
    expect(onToggleVisible).toHaveBeenCalledWith("s1", false);
  });

  it("keeps the visibility switch focusable via aria-disabled while busy", () => {
    const onToggleVisible = vi.fn();
    render(
      <StreamSettings
        streams={STREAMS}
        calendarName={(id) => LABELS[id] ?? id}
        onRename={vi.fn()}
        onMove={vi.fn()}
        onToggleVisible={onToggleVisible}
        onDelete={vi.fn()}
        busy
      />
    );
    const sw = screen.getByRole("switch", { name: "Show Work" }) as HTMLInputElement;
    expect(sw.disabled).toBe(false);
    expect(sw.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(sw);
    expect(onToggleVisible).not.toHaveBeenCalled();
  });

  it("keeps non-boundary Move buttons focusable via aria-disabled while busy", () => {
    const onMove = vi.fn();
    render(
      <StreamSettings
        streams={STREAMS}
        calendarName={(id) => LABELS[id] ?? id}
        onRename={vi.fn()}
        onMove={onMove}
        onToggleVisible={vi.fn()}
        onDelete={vi.fn()}
        busy
      />
    );
    const topUp = screen.getByRole("button", { name: "Move up: Work" }) as HTMLButtonElement;
    const midUp = screen.getByRole("button", { name: "Move up: Personal" }) as HTMLButtonElement;
    const midDown = screen.getByRole("button", {
      name: "Move down: Personal",
    }) as HTMLButtonElement;
    const bottomDown = screen.getByRole("button", {
      name: "Move down: Archive",
    }) as HTMLButtonElement;

    expect(topUp.disabled).toBe(true);
    expect(topUp.getAttribute("aria-disabled")).toBeNull();
    expect(bottomDown.disabled).toBe(true);
    expect(bottomDown.getAttribute("aria-disabled")).toBeNull();

    expect(midUp.disabled).toBe(false);
    expect(midUp.getAttribute("aria-disabled")).toBe("true");
    expect(midDown.disabled).toBe(false);
    expect(midDown.getAttribute("aria-disabled")).toBe("true");

    midUp.focus();
    expect(document.activeElement).toBe(midUp);
    fireEvent.click(midUp);
    fireEvent.click(midDown);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("preserves focus across mid-list reorders and shifts to the opposite Move button at boundaries", () => {
    function StatefulList() {
      const [streams, setStreams] = useState(STREAMS);
      return (
        <StreamSettings
          streams={streams}
          calendarName={(id) => LABELS[id] ?? id}
          onRename={vi.fn()}
          onMove={(id, direction) =>
            setStreams((prev) => {
              const idx = prev.findIndex((s) => s.id === id);
              return idx === -1 ? prev : moveItem(prev, idx, direction);
            })
          }
          onToggleVisible={vi.fn()}
          onDelete={vi.fn()}
        />
      );
    }

    render(<StatefulList />);

    // Move Archive (index 2 -> 1): stays focused on Move up: Archive.
    const archiveUp = screen.getByRole("button", { name: "Move up: Archive" });
    archiveUp.focus();
    fireEvent.click(archiveUp);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move up: Archive" }));

    // Move Archive (index 1 -> 0, top boundary): Move up is disabled, focus shifts to Move down.
    fireEvent.click(screen.getByRole("button", { name: "Move up: Archive" }));
    expect(
      (screen.getByRole("button", { name: "Move up: Archive" }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move down: Archive" }));

    // Move Work (now at index 1 -> 2, bottom boundary): focus shifts to Move up.
    const workDown = screen.getByRole("button", { name: "Move down: Work" });
    workDown.focus();
    fireEvent.click(workDown);
    expect(
      (screen.getByRole("button", { name: "Move down: Work" }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move up: Work" }));
  });

  it("does not steal focus when the user tabs away during an in-flight reorder", () => {
    let finishMove!: () => void;
    function AsyncList() {
      const [streams, setStreams] = useState(STREAMS);
      const [busy, setBusy] = useState(false);
      return (
        <StreamSettings
          streams={streams}
          calendarName={(id) => LABELS[id] ?? id}
          onRename={vi.fn()}
          onMove={(id, direction) => {
            setBusy(true);
            finishMove = () => {
              setStreams((prev) => {
                const idx = prev.findIndex((s) => s.id === id);
                return idx === -1 ? prev : moveItem(prev, idx, direction);
              });
              setBusy(false);
            };
          }}
          onToggleVisible={vi.fn()}
          onDelete={vi.fn()}
          busy={busy}
        />
      );
    }

    render(<AsyncList />);
    const personalUp = screen.getByRole("button", { name: "Move up: Personal" });
    const personalSwitch = screen.getByRole("switch", { name: "Show Personal" });

    personalUp.focus();
    fireEvent.click(personalUp);
    expect(personalUp.getAttribute("aria-disabled")).toBe("true");

    // User tabs away to the visibility switch before the reorder completes.
    fireEvent.blur(personalUp, { relatedTarget: personalSwitch });
    personalSwitch.focus();

    fireEvent.click(personalUp); // still busy, ignored
    finishMove();
    expect(document.activeElement).toBe(personalSwitch);
  });

  it("explains how to get a first stream when the list is empty", () => {
    renderList([]);
    expect(screen.getByText(/Connect a calendar below/i)).toBeTruthy();
  });
});
