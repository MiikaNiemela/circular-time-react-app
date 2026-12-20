import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StreamLegend } from "./StreamLegend";
import { vars } from "../styles/theme.css";

describe("StreamLegend", () => {
  const ITEMS = [
    { id: "s1", name: "Work", color: "blue" as const, visible: true },
    { id: "s2", name: "Personal", color: "teal" as const, visible: false },
    { id: "s3", name: "Health", color: "rose" as const, visible: true },
  ];

  it("lists streams in order with colour swatches, non-colour band labels, and switch states", () => {
    render(<StreamLegend items={ITEMS} onToggle={vi.fn()} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows.map((li) => li.textContent)).toEqual([
      "WorkOuter ring",
      "PersonalHidden",
      "HealthInner ring",
    ]);
    expect(rows[0].querySelector<HTMLElement>("[data-stream-color]")?.style.background).toBe(
      vars.streamColor.blue
    );
    expect(rows[1].querySelector<HTMLElement>("[data-stream-color]")?.style.background).toBe(
      vars.streamColor.teal
    );

    const work = screen.getByRole("switch", { name: "Show Work" }) as HTMLInputElement;
    const personal = screen.getByRole("switch", { name: "Show Personal" }) as HTMLInputElement;
    expect(work.checked).toBe(true);
    expect(personal.checked).toBe(false);
  });

  it("labels a single visible stream as Ring and middle streams by ring number", () => {
    const { rerender } = render(
      <StreamLegend
        items={[{ id: "s1", name: "Work", color: "blue", visible: true }]}
        onToggle={vi.fn()}
      />
    );
    expect(screen.getByRole("listitem").textContent).toBe("WorkRing");

    rerender(
      <StreamLegend
        items={[
          { id: "s1", name: "Work", color: "blue", visible: true },
          { id: "s2", name: "Personal", color: "teal", visible: true },
          { id: "s3", name: "Health", color: "rose", visible: true },
        ]}
        onToggle={vi.fn()}
      />
    );
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "WorkOuter ring",
      "PersonalRing 2",
      "HealthInner ring",
    ]);
  });

  it("calls onToggle with the stream id and next visibility", () => {
    const onToggle = vi.fn();
    render(<StreamLegend items={ITEMS} onToggle={onToggle} />);

    fireEvent.click(screen.getByRole("switch", { name: "Show Work" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show Personal" }));

    expect(onToggle).toHaveBeenNthCalledWith(1, "s1", false);
    expect(onToggle).toHaveBeenNthCalledWith(2, "s2", true);
  });

  it("keeps pending switches focusable via aria-disabled while ignoring clicks", () => {
    const onToggle = vi.fn();
    render(<StreamLegend items={ITEMS} onToggle={onToggle} pendingIds={new Set(["s1"])} />);

    const work = screen.getByRole("switch", { name: "Show Work" }) as HTMLInputElement;
    const personal = screen.getByRole("switch", { name: "Show Personal" }) as HTMLInputElement;
    expect(work.disabled).toBe(false);
    expect(work.getAttribute("aria-disabled")).toBe("true");
    expect(personal.getAttribute("aria-disabled")).toBeNull();

    fireEvent.click(work);
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.click(personal);
    expect(onToggle).toHaveBeenCalledWith("s2", true);
  });
});
