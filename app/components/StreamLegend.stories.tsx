import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { StreamLegend, type StreamLegendItem } from "./StreamLegend";

const SAMPLE_STREAMS: StreamLegendItem[] = [
  { id: "work", name: "Work", color: "blue", visible: true },
  { id: "personal", name: "Personal", color: "teal", visible: true },
  { id: "side-projects", name: "Side projects", color: "violet", visible: false },
  { id: "family", name: "Family", color: "amber", visible: true },
  { id: "health", name: "Health", color: "rose", visible: true },
  { id: "outdoors", name: "Outdoors", color: "green", visible: false },
];

function InteractiveLegend({ initial }: { initial: StreamLegendItem[] }) {
  const [items, setItems] = useState(initial);
  return (
    <div style={{ width: 320 }}>
      <StreamLegend
        items={items}
        onToggle={(id, visible) =>
          setItems((prev) => prev.map((it) => (it.id === id ? { ...it, visible } : it)))
        }
      />
    </div>
  );
}

const meta: Meta<typeof StreamLegend> = {
  title: "Components/StreamLegend",
  component: StreamLegend,
  parameters: { layout: "centered" },
};
export default meta;

type Story = StoryObj<typeof StreamLegend>;

/** All six stream palette colours with working on/off toggles. */
export const Interactive: Story = {
  render: () => <InteractiveLegend initial={SAMPLE_STREAMS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const work = canvas.getByRole("switch", { name: "Show Work" });
    await expect(work).toBeChecked();
    await userEvent.click(work);
    await expect(work).not.toBeChecked();
    await userEvent.click(work);
    await expect(work).toBeChecked();
  },
};

/** Every stream toggled off — switches stay available so any stream can be turned back on. */
export const AllHidden: Story = {
  render: () => (
    <InteractiveLegend
      initial={SAMPLE_STREAMS.slice(0, 3).map((s) => ({ ...s, visible: false }))}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const toggle of canvas.getAllByRole("switch")) {
      await expect(toggle).not.toBeChecked();
    }
  },
};
