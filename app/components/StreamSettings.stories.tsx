import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { StreamSettings } from "./StreamSettings";
import { moveItem, type Stream } from "../data/streams";

const LABELS: Record<string, string> = {
  "conn-g": "Google Calendar",
  "conn-o": "Outlook",
};

function InteractiveStreamSettings({ initial }: { initial: Stream[] }) {
  const [streams, setStreams] = useState(initial);
  return (
    <div style={{ maxWidth: 600, padding: 16 }}>
      <StreamSettings
        streams={streams}
        calendarName={(id) => LABELS[id] ?? id}
        onRename={(id, name) =>
          setStreams((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)))
        }
        onMove={(id, direction) =>
          setStreams((prev) => {
            const index = prev.findIndex((s) => s.id === id);
            return index === -1 ? prev : moveItem(prev, index, direction);
          })
        }
        onToggleVisible={(id, visible) =>
          setStreams((prev) => prev.map((s) => (s.id === id ? { ...s, visible } : s)))
        }
        onDelete={(id) => setStreams((prev) => prev.filter((s) => s.id !== id))}
      />
    </div>
  );
}

const meta: Meta<typeof StreamSettings> = {
  title: "Components/StreamSettings",
  component: StreamSettings,
  parameters: { layout: "padded" },
};
export default meta;

type Story = StoryObj<typeof StreamSettings>;

/** Rename, reorder via Move up / Move down, toggle visibility, and delete an empty stream. */
export const Interactive: Story = {
  render: () => (
    <InteractiveStreamSettings
      initial={[
        {
          id: "s1",
          name: "Google Calendar",
          color: "blue",
          visible: true,
          calendarConnectionIds: ["conn-g"],
        },
        {
          id: "s2",
          name: "Outlook",
          color: "teal",
          visible: true,
          calendarConnectionIds: ["conn-o"],
        },
        {
          id: "s3",
          name: "Old calendar",
          color: "violet",
          visible: false,
          calendarConnectionIds: [],
        },
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Rename Google Calendar -> Work.
    const nameInput = canvas.getByRole("textbox", { name: "Name for Google Calendar" });
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Work");
    await userEvent.click(within(nameInput.closest("form")!).getByRole("button", { name: "Save" }));
    await expect(canvas.getByRole("textbox", { name: "Name for Work" })).toBeInTheDocument();

    // Move Outlook up ahead of Work.
    await userEvent.click(canvas.getByRole("button", { name: "Move up: Outlook" }));
    const inputs = canvas.getAllByRole("textbox") as HTMLInputElement[];
    await expect(inputs.map((el) => el.value)).toEqual(["Outlook", "Work", "Old calendar"]);

    // Delete the empty stream.
    await userEvent.click(canvas.getByRole("button", { name: "Delete Old calendar" }));
    await expect(canvas.queryByRole("textbox", { name: "Name for Old calendar" })).toBeNull();
  },
};

/** No streams yet (before any calendar is connected). */
export const Empty: Story = {
  render: () => <InteractiveStreamSettings initial={[]} />,
};
