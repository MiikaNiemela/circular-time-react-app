import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { StreamLegend } from "./StreamLegend";
import { vars } from "../styles/theme.css";

describe("StreamLegend", () => {
  const ITEMS = [
    { id: "s1", name: "Work", color: "blue" as const, visible: true },
    { id: "s2", name: "Personal", color: "teal" as const, visible: false },
  ];

  it("lists streams in order with colour swatches and switch states", () => {
    render(<StreamLegend items={ITEMS} onToggle={vi.fn()} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows.map((li) => li.textContent)).toEqual(["Work", "Personal"]);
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

  it("calls onToggle with the stream id and next visibility", () => {
    const onToggle = vi.fn();
    render(<StreamLegend items={ITEMS} onToggle={onToggle} />);

    fireEvent.click(screen.getByRole("switch", { name: "Show Work" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show Personal" }));

    expect(onToggle).toHaveBeenNthCalledWith(1, "s1", false);
    expect(onToggle).toHaveBeenNthCalledWith(2, "s2", true);
  });

  it("disables switches whose changes are in flight", () => {
    render(<StreamLegend items={ITEMS} onToggle={vi.fn()} pendingIds={new Set(["s1"])} />);

    expect((screen.getByRole("switch", { name: "Show Work" }) as HTMLInputElement).disabled).toBe(
      true
    );
    expect(
      (screen.getByRole("switch", { name: "Show Personal" }) as HTMLInputElement).disabled
    ).toBe(false);
  });
});
