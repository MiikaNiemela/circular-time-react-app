import { expect, userEvent, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRoutesStub } from "react-router";
import Settings from "./settings";
import { moveItem, STREAM_COLORS, type Stream, type StreamChange } from "../data/streams";

function HomeStub() {
  return <div data-testid="home-stub" />;
}

/**
 * Wrap Settings in a React Router context so the Link component (← Back)
 * resolves correctly without triggering a real navigation.
 */
const SettingsStub = createRoutesStub([
  { path: "/", Component: HomeStub },
  { path: "/settings", Component: Settings, loader: () => null },
]);

/** Settings for a signed-in account whose Google identity can sign in. */
const SignedInSettingsStub = createRoutesStub([
  { path: "/", Component: HomeStub },
  {
    path: "/settings",
    Component: Settings as never,
    loader: () => ({
      signInProviders: ["google"],
      connectedProviders: [],
      calendarConnections: [],
      streams: [],
    }),
  },
]);

/** Stateful stub supporting identity removal + revalidation in Storybook. */
function makeTwoIdentitiesStub() {
  let signInProviders = ["google", "outlook"];

  const remove = (provider: string) => {
    signInProviders = signInProviders.filter((p) => p !== provider);
  };

  const Stub = createRoutesStub([
    { path: "/", Component: HomeStub },
    {
      path: "/settings",
      Component: Settings as never,
      loader: () => ({
        signInProviders,
        connectedProviders: [],
        calendarConnections: [],
        streams: [],
      }),
    },
  ]);

  return { Stub, remove };
}

/** Stateful stub supporting full POST /streams interactions in Storybook. */
function makeStreamManagementStub(
  initialStreams: Stream[],
  calendarConnections: Array<{ id: string; provider: string }>
) {
  let streams = initialStreams;
  let seq = 1;

  const apply = (change: StreamChange) => {
    switch (change.intent) {
      case "rename":
        streams = streams.map((s) => (s.id === change.streamId ? { ...s, name: change.name } : s));
        break;
      case "move": {
        const index = streams.findIndex((s) => s.id === change.streamId);
        if (index !== -1) streams = moveItem(streams, index, change.direction);
        break;
      }
      case "set-visible":
        streams = streams.map((s) =>
          s.id === change.streamId ? { ...s, visible: change.visible } : s
        );
        break;
      case "delete":
        streams = streams.filter((s) => s.id !== change.streamId);
        break;
      case "assign": {
        let targetId = change.streamId;
        if (targetId === null) {
          targetId = `s-new-${seq++}`;
          streams = [
            ...streams,
            {
              id: targetId,
              name: "Outlook",
              color: STREAM_COLORS[streams.length % STREAM_COLORS.length],
              visible: true,
              calendarConnectionIds: [],
            },
          ];
        }
        streams = streams.map((s) => {
          const without = s.calendarConnectionIds.filter(
            (id) => id !== change.calendarConnectionId
          );
          return s.id === targetId
            ? { ...s, calendarConnectionIds: [...without, change.calendarConnectionId] }
            : { ...s, calendarConnectionIds: without };
        });
        break;
      }
    }
  };

  const Stub = createRoutesStub([
    { path: "/", Component: HomeStub },
    {
      path: "/settings",
      Component: Settings as never,
      loader: () => ({
        signInProviders: ["google"],
        connectedProviders: calendarConnections.map((c) => c.provider),
        calendarConnections,
        streams,
      }),
    },
  ]);

  return { Stub, apply };
}

const meta: Meta<typeof Settings> = {
  title: "Routes/Settings",
  component: Settings,
  parameters: {
    layout: "fullscreen",
  },
};
export default meta;

type Story = StoryObj<typeof Settings>;

/** No calendar connections — all three calendar rows show a Connect button. */
export const AllDisconnected: Story = {
  render: () => <SettingsStub initialEntries={["/settings"]} />,
};

let activeStreamApply: ((change: StreamChange) => void) | null = null;

function installStreamsFetchStub() {
  const original = window.fetch;
  window.fetch = async (input, init) => {
    if (String(input) === "/streams" && init?.body) {
      activeStreamApply?.(JSON.parse(String(init.body)) as StreamChange);
      return new Response(JSON.stringify({ ok: true }));
    }
    return original(input, init);
  };
  return () => {
    activeStreamApply = null;
    window.fetch = original;
  };
}

/**
 * Google Calendar is connected on the server with its default stream.
 * Toggling the stream visibility switch posts `set-visible` to `POST /streams`
 * and revalidates from the server loader.
 */
export const GoogleConnected: Story = {
  beforeEach: installStreamsFetchStub,
  render: () => {
    const { Stub, apply } = makeStreamManagementStub(
      [
        {
          id: "s-google",
          name: "Google Calendar",
          color: "blue",
          visible: true,
          calendarConnectionIds: ["conn-g"],
        },
      ],
      [{ id: "conn-g", provider: "google" }]
    );
    activeStreamApply = apply;
    return <Stub initialEntries={["/settings"]} />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = await canvas.findByRole("switch", { name: "Show Google Calendar" });
    const label = toggle.closest("label") as HTMLElement;
    await expect(toggle).toBeChecked();
    await userEvent.click(label);
    await expect(toggle).not.toBeChecked();
    await userEvent.click(label);
    await expect(toggle).toBeChecked();
  },
};

/**
 * Full stream management in Settings: rename, keyboard-accessible reorder,
 * visibility switch, assigning both calendars to one stream, and deleting the
 * stream left empty.
 */
export const ManageStreams: Story = {
  beforeEach: installStreamsFetchStub,
  render: () => {
    const { Stub, apply } = makeStreamManagementStub(
      [
        {
          id: "s-work",
          name: "Work",
          color: "blue",
          visible: true,
          calendarConnectionIds: ["conn-g"],
        },
        {
          id: "s-personal",
          name: "Personal",
          color: "teal",
          visible: true,
          calendarConnectionIds: ["conn-o"],
        },
      ],
      [
        { id: "conn-g", provider: "google" },
        { id: "conn-o", provider: "outlook" },
      ]
    );
    activeStreamApply = apply;
    return <Stub initialEntries={["/settings"]} />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole("list", { name: "Streams" });

    // Reorder Personal above Work (reaches top boundary -> focus moves to Move down).
    await userEvent.click(within(list).getByRole("button", { name: "Move up: Personal" }));
    await expect(
      (within(list).getAllByRole("textbox") as HTMLInputElement[]).map((el) => el.value)
    ).toEqual(["Personal", "Work"]);
    await expect(within(list).getByRole("button", { name: "Move down: Personal" })).toHaveFocus();

    // Assign Outlook into Work, leaving Personal empty ("No calendars" + Delete).
    const outlookSelect = canvas.getByRole("combobox", {
      name: "Stream for Outlook / Microsoft 365",
    });
    await userEvent.selectOptions(outlookSelect, "s-work");
    await expect(await within(list).findByText("No calendars")).toBeInTheDocument();
    await expect(outlookSelect).toHaveFocus();

    // Delete the empty Personal stream.
    await userEvent.click(within(list).getByRole("button", { name: "Delete Personal" }));
    await expect(within(list).queryByRole("button", { name: "Delete Personal" })).toBeNull();
  },
};

/**
 * A signed-in account with only a Google sign-in identity. The Sign-in accounts
 * section marks Google as able to sign in and offers Link for Microsoft only;
 * the Account section offers Sign out.
 */
export const SignInAccounts: Story = {
  render: () => <SignedInSettingsStub initialEntries={["/settings"]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole("list", { name: "Sign-in accounts" });
    await expect(
      within(list).getByText("Can sign in to this account · the only sign-in account")
    ).toBeInTheDocument();
    await expect(
      within(list).queryByRole("button", { name: /^Remove .* sign-in account$/ })
    ).not.toBeInTheDocument();
    await expect(
      within(list).getByRole("button", { name: "Link Microsoft (Outlook) account" })
    ).toBeInTheDocument();
    await expect(
      within(list).queryByRole("button", { name: "Link Google account" })
    ).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  },
};

let activeRemoveIdentity: ((provider: string) => void) | null = null;

/**
 * An account that can sign in with Google and Microsoft. Each has Remove;
 * removing Microsoft (the server is stubbed to accept) leaves Google as the
 * only sign-in account, which then cannot be removed.
 */
export const RemoveSignInAccount: Story = {
  beforeEach: () => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      if (String(input) === "/auth/sign-in-identity-removal" && init?.body) {
        const { provider } = JSON.parse(String(init.body)) as { provider: string };
        activeRemoveIdentity?.(provider);
        return new Response(JSON.stringify({ ok: true }));
      }
      return original(input, init);
    };
    return () => {
      activeRemoveIdentity = null;
      window.fetch = original;
    };
  },
  render: () => {
    const { Stub, remove } = makeTwoIdentitiesStub();
    activeRemoveIdentity = remove;
    return <Stub initialEntries={["/settings"]} />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole("list", { name: "Sign-in accounts" });
    await userEvent.click(
      within(list).getByRole("button", { name: "Remove Microsoft (Outlook) sign-in account" })
    );
    await expect(
      await within(list).findByRole("button", { name: "Link Microsoft (Outlook) account" })
    ).toBeInTheDocument();
    await expect(
      within(list).queryByRole("button", { name: "Remove Google sign-in account" })
    ).not.toBeInTheDocument();
  },
};
