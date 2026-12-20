import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StreamSettings } from "./StreamSettings";
import type { Stream } from "../data/streams";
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

  it("explains how to get a first stream when the list is empty", () => {
    renderList([]);
    expect(screen.getByText(/Connect a calendar below/i)).toBeTruthy();
  });
});
