import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, fireEvent, waitFor, within } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import type { Stream } from "../data/streams";

const fetchMock = vi.hoisted(() => vi.fn());
const serverMocks = vi.hoisted(() => ({
  getUserId: vi.fn(),
  getSignInProviders: vi.fn(),
  getCalendarConnections: vi.fn(),
  ensureDefaultStreams: vi.fn(),
}));

// buildConfig is mocked so tests can toggle isProduction without patching
// import.meta.env; server-only modules are dynamically imported by the loader.
vi.mock("../lib/buildConfig", () => ({ isProduction: vi.fn(() => false) }));
vi.mock("../lib/session.server", () => ({ getUserId: serverMocks.getUserId }));
vi.mock("../lib/userRepository.server", () => ({
  userRepository: {
    getSignInProviders: serverMocks.getSignInProviders,
    getCalendarConnections: serverMocks.getCalendarConnections,
  },
}));
vi.mock("../lib/streamRepository.server", () => ({
  streamRepository: {
    ensureDefaultStreams: serverMocks.ensureDefaultStreams,
  },
}));

import Settings, { loader, type SettingsCalendarConnection } from "./settings";
import { isProduction } from "../lib/buildConfig";
import { ThemeProvider } from "../components/ThemeProvider";

interface SettingsLoaderData {
  signInProviders: string[];
  connectedProviders: string[];
  calendarConnections: SettingsCalendarConnection[];
  streams: Stream[];
}

function defaultConnections(providers: string[]): SettingsCalendarConnection[] {
  return providers.map((provider, i) => ({ id: `conn-${i + 1}`, provider }));
}

function defaultStreams(connections: SettingsCalendarConnection[]): Stream[] {
  const colors = ["blue", "teal", "violet"] as const;
  return connections.map((c, i) => ({
    id: `stream-${i + 1}`,
    name: c.provider === "google" ? "Google Calendar" : "Outlook",
    color: colors[i % colors.length],
    visible: true,
    calendarConnectionIds: [c.id],
  }));
}

async function renderSettings(
  signInProviders?: string[],
  connectedProviders: string[] = [],
  custom?: Partial<Pick<SettingsLoaderData, "calendarConnections" | "streams">>
) {
  const calendarConnections = custom?.calendarConnections ?? defaultConnections(connectedProviders);
  const streams = custom?.streams ?? defaultStreams(calendarConnections);
  const loaderData: SettingsLoaderData | null = signInProviders
    ? {
        signInProviders,
        connectedProviders: calendarConnections.map((c) => c.provider),
        calendarConnections,
        streams,
      }
    : null;

  const Stub = createRoutesStub([
    { path: "/", Component: () => <div>Home</div> },
    { path: "/settings", Component: Settings as never, loader: () => loaderData },
  ]);
  const view = render(
    <ThemeProvider>
      <Stub initialEntries={["/settings"]} />
    </ThemeProvider>
  );
  await view.findByRole("heading", { name: "Settings" });
  return view;
}

/** The hidden intent and target of the form a button submits. */
function oauthForm(button: HTMLElement) {
  const form = (button as HTMLButtonElement).form!;
  return {
    method: form.getAttribute("method"),
    action: form.getAttribute("action"),
    intent: (form.elements.namedItem("intent") as HTMLInputElement | null)?.value,
  };
}

describe("Settings route", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders a calendar list with three providers", async () => {
    const { getByText } = await renderSettings();
    expect(getByText("Google Calendar")).toBeTruthy();
    expect(getByText("Outlook / Microsoft 365")).toBeTruthy();
    expect(getByText("iCal / CalDAV")).toBeTruthy();
  });

  it("shows all providers as not connected initially", async () => {
    const { getAllByText } = await renderSettings();
    expect(getAllByText("Not connected").length).toBe(3);
  });

  it("shows a Connect button for each disconnected provider", async () => {
    const { getAllByRole } = await renderSettings();
    expect(getAllByRole("button", { name: /^Connect/ }).length).toBe(3);
  });

  // iCal auth lands in Milestone 3.5; until then Connect only alerts.
  it("iCal Connect alerts and leaves the calendar disconnected", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const { getAllByRole, getAllByText } = await renderSettings();
    fireEvent.click(getAllByRole("button", { name: /^Connect/ })[2]);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(getAllByText("Not connected").length).toBe(3);
    alertSpy.mockRestore();
  });

  it("connects Google through a server-side calendar-connection flow", async () => {
    const { getByRole } = await renderSettings();

    expect(oauthForm(getByRole("button", { name: "Connect Google Calendar" }))).toEqual({
      method: "post",
      action: "/auth/google/start",
      intent: "connect-calendar",
    });
  });

  it("connects Outlook through a server-side calendar-connection flow", async () => {
    const { getByRole } = await renderSettings();

    expect(oauthForm(getByRole("button", { name: "Connect Outlook / Microsoft 365" }))).toEqual({
      method: "post",
      action: "/auth/outlook/start",
      intent: "connect-calendar",
    });
  });

  it("shows server-side calendar connections with Disconnect and a Stream selector", async () => {
    const { getByText, getByRole } = await renderSettings(["google"], ["google"]);
    expect(getByText("Connected")).toBeTruthy();
    expect(getByRole("button", { name: "Disconnect" })).toBeTruthy();
    const select = getByRole("combobox", {
      name: "Stream for Google Calendar",
    }) as HTMLSelectElement;
    expect(select.value).toBe("stream-1");
  });

  it("disconnects a calendar and leaves its stream empty with a Delete action", async () => {
    const { getByRole, getAllByText } = await renderSettings(["google"], ["google"]);
    fireEvent.click(getByRole("button", { name: "Disconnect" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [url, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/auth/calendar-disconnection");
    expect(request).toMatchObject({ method: "POST" });
    expect(JSON.parse(String(request.body))).toEqual({ provider: "google" });
    await waitFor(() => expect(getAllByText("Not connected").length).toBe(3));
    expect(getByRole("button", { name: "Delete Google Calendar" })).toBeTruthy();
  });

  it("keeps the calendar connected when the server refuses the disconnect", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response("{}", { status: 503 }));
    const { getByRole, getByText } = await renderSettings(["google"], ["google"]);

    fireEvent.click(getByRole("button", { name: "Disconnect" }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledOnce());
    expect(getByText("Connected")).toBeTruthy();
    alertSpy.mockRestore();
  });

  it("has a back link to the home route", async () => {
    const { getByRole } = await renderSettings();
    const backLink = getByRole("link", { name: /back/i });
    expect(backLink.getAttribute("href")).toBe("/");
  });
});

describe("Settings route — streams management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renames a stream through POST /streams", async () => {
    const { getByRole } = await renderSettings(["google"], ["google"]);
    const input = getByRole("textbox", { name: "Name for Google Calendar" });
    fireEvent.change(input, { target: { value: "Work" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith("/streams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "rename", streamId: "stream-1", name: "Work" }),
    });
    await waitFor(() => expect(getByRole("textbox", { name: "Name for Work" })).toBeTruthy());
  });

  it("reorders streams with Move up / Move down through POST /streams", async () => {
    const { getByRole, getAllByRole } = await renderSettings(["google"], ["google", "outlook"]);
    fireEvent.click(getByRole("button", { name: "Move up: Outlook" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith("/streams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "move", streamId: "stream-2", direction: "up" }),
    });
    await waitFor(() => {
      const names = (getAllByRole("textbox") as HTMLInputElement[]).map((el) => el.value);
      expect(names).toEqual(["Outlook", "Google Calendar"]);
    });
  });

  it("toggles stream visibility through POST /streams", async () => {
    const { getByRole } = await renderSettings(["google"], ["google"]);
    const toggle = getByRole("switch", { name: "Show Google Calendar" }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);

    fireEvent.click(toggle);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith("/streams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "set-visible", streamId: "stream-1", visible: false }),
    });
    await waitFor(() => expect(toggle.checked).toBe(false));
  });

  it("assigns a calendar to another stream or to a new stream through POST /streams", async () => {
    const { getByRole } = await renderSettings(["google"], ["google", "outlook"]);
    const select = getByRole("combobox", { name: "Stream for Outlook / Microsoft 365" });

    fireEvent.change(select, { target: { value: "stream-1" } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/streams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "assign",
        calendarConnectionId: "conn-2",
        streamId: "stream-1",
      }),
    });

    // Moving Outlook left stream-2 empty, so it now shows "No calendars" + Delete.
    const streamsList = getByRole("list", { name: "Streams" });
    await waitFor(() => expect(within(streamsList).getByText("No calendars")).toBeTruthy());
    await waitFor(() => expect(select.getAttribute("aria-disabled")).toBeNull());

    // Reassigning Outlook to a new stream posts streamId: null.
    fireEvent.change(select, { target: { value: "__new__" } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "/streams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "assign",
        calendarConnectionId: "conn-2",
        streamId: null,
      }),
    });
  });

  it("deletes an empty stream through POST /streams", async () => {
    const { getByRole, queryByRole } = await renderSettings(["google"], ["google"], {
      streams: [
        {
          id: "stream-1",
          name: "Google Calendar",
          color: "blue",
          visible: true,
          calendarConnectionIds: ["conn-1"],
        },
        {
          id: "stream-empty",
          name: "Retired",
          color: "rose",
          visible: true,
          calendarConnectionIds: [],
        },
      ],
    });

    fireEvent.click(getByRole("button", { name: "Delete Retired" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith("/streams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "delete", streamId: "stream-empty" }),
    });
    await waitFor(() => expect(queryByRole("button", { name: "Delete Retired" })).toBeNull());
  });

  it("alerts and leaves local state unchanged when POST /streams fails", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response("{}", { status: 503 }));
    const { getByRole } = await renderSettings(["google"], ["google"]);
    const toggle = getByRole("switch", { name: "Show Google Calendar" }) as HTMLInputElement;

    fireEvent.click(toggle);

    await waitFor(() => expect(alertSpy).toHaveBeenCalledOnce());
    expect(toggle.checked).toBe(true);
    alertSpy.mockRestore();
  });

  it("keeps the stream selector focusable via aria-disabled until loader revalidation completes after choosing New stream…", async () => {
    let persistedStreams: Stream[] = [
      {
        id: "stream-1",
        name: "Google Calendar",
        color: "blue",
        visible: true,
        calendarConnectionIds: ["conn-1"],
      },
    ];
    let resolveRevalidation: (() => void) | null = null;
    let loaderCalls = 0;

    fetchMock.mockImplementation(async (input, init) => {
      if (String(input) === "/streams" && init?.body) {
        persistedStreams = [
          { ...persistedStreams[0], calendarConnectionIds: [] },
          {
            id: "stream-new",
            name: "Google Calendar",
            color: "teal",
            visible: true,
            calendarConnectionIds: ["conn-1"],
          },
        ];
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const loaderSpy = vi.fn(async () => {
      loaderCalls += 1;
      if (loaderCalls === 2) {
        await new Promise<void>((resolve) => {
          resolveRevalidation = resolve;
        });
      }
      return {
        signInProviders: ["google"],
        connectedProviders: ["google"],
        calendarConnections: [{ id: "conn-1", provider: "google" }],
        streams: persistedStreams,
      };
    });

    const Stub = createRoutesStub([
      { path: "/", Component: () => <div>Home</div> },
      { path: "/settings", Component: Settings as never, loader: loaderSpy },
    ]);
    const view = render(
      <ThemeProvider>
        <Stub initialEntries={["/settings"]} />
      </ThemeProvider>
    );
    await view.findByRole("heading", { name: "Settings" });

    const select = view.getByRole("combobox", {
      name: "Stream for Google Calendar",
    }) as HTMLSelectElement;
    expect(select.value).toBe("stream-1");
    expect(select.disabled).toBe(false);
    expect(select.getAttribute("aria-disabled")).toBeNull();

    // Choose "New stream…": POST succeeds, loader revalidation stays in flight.
    select.focus();
    fireEvent.change(select, { target: { value: "__new__" } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(resolveRevalidation).not.toBeNull());

    // Selector stays focusable with aria-disabled and ignores duplicate changes until revalidation lands.
    expect(select.disabled).toBe(false);
    expect(select.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(select);
    fireEvent.change(select, { target: { value: "__new__" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRevalidation!();
    });

    await waitFor(() => expect(select.getAttribute("aria-disabled")).toBeNull());
    expect(select.value).toBe("stream-new");
    expect(document.activeElement).toBe(select);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("Settings route — sign-in accounts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("shows which providers can sign in and offers Link only for the others", async () => {
    const { getByRole, getByText, queryByRole } = await renderSettings(["google"]);
    const list = getByRole("list", { name: "Sign-in accounts" });
    expect(list.textContent).toContain("Can sign in to this account");
    expect(getByText("Not linked")).toBeTruthy();
    expect(queryByRole("button", { name: "Link Google account" })).toBeNull();
    expect(getByRole("button", { name: "Link Microsoft (Outlook) account" })).toBeTruthy();
  });

  it("starts an identity-only link flow instead of a calendar connection", async () => {
    const { getByRole } = await renderSettings(["google"]);

    expect(oauthForm(getByRole("button", { name: "Link Microsoft (Outlook) account" }))).toEqual({
      method: "post",
      action: "/auth/outlook/start",
      intent: "link-identity",
    });
  });

  it("offers Remove for each linked account when there are several", async () => {
    const { getByRole } = await renderSettings(["google", "outlook"]);
    expect(getByRole("button", { name: "Remove Google sign-in account" })).toBeTruthy();
    expect(
      getByRole("button", { name: "Remove Microsoft (Outlook) sign-in account" })
    ).toBeTruthy();
  });

  it("never offers to remove the only sign-in account", async () => {
    const { getByRole, queryByRole } = await renderSettings(["google"]);
    expect(queryByRole("button", { name: /^Remove .* sign-in account$/ })).toBeNull();
    expect(getByRole("list", { name: "Sign-in accounts" }).textContent).toContain(
      "the only sign-in account"
    );
  });

  it("removes a sign-in account through the authenticated endpoint", async () => {
    const mockFetch = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", mockFetch);
    const { getByRole, findByRole } = await renderSettings(["google", "outlook"]);

    fireEvent.click(getByRole("button", { name: "Remove Microsoft (Outlook) sign-in account" }));

    expect(await findByRole("button", { name: "Link Microsoft (Outlook) account" })).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledWith("/auth/sign-in-identity-removal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "outlook" }),
    });
    vi.unstubAllGlobals();
  });

  it("revalidates after identity removal so an earlier in-flight stream revalidation cannot restore it", async () => {
    let persistedProviders = ["google", "outlook"];
    let persistedVisible = true;
    let resolveStaleLoader: (() => void) | null = null;
    let loaderCalls = 0;

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/streams") {
        persistedVisible = false;
      } else if (String(input) === "/auth/sign-in-identity-removal") {
        persistedProviders = ["google"];
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const loaderSpy = vi.fn(async () => {
      loaderCalls += 1;
      const snapshotProviders = [...persistedProviders];
      const snapshotVisible = persistedVisible;
      if (loaderCalls === 2) {
        await new Promise<void>((resolve) => {
          resolveStaleLoader = resolve;
        });
      }
      return {
        signInProviders: snapshotProviders,
        connectedProviders: ["google"],
        calendarConnections: [{ id: "conn-1", provider: "google" }],
        streams: [
          {
            id: "stream-1",
            name: "Google Calendar",
            color: "blue" as const,
            visible: snapshotVisible,
            calendarConnectionIds: ["conn-1"],
          },
        ],
      };
    });

    const Stub = createRoutesStub([
      { path: "/", Component: () => <div>Home</div> },
      { path: "/settings", Component: Settings as never, loader: loaderSpy },
    ]);
    try {
      const view = render(
        <ThemeProvider>
          <Stub initialEntries={["/settings"]} />
        </ThemeProvider>
      );
      await view.findByRole("heading", { name: "Settings" });

      // 1. Trigger a stream revalidation whose loader snapshots both identities before removal.
      fireEvent.click(view.getByRole("switch", { name: "Show Google Calendar" }));
      await waitFor(() => expect(resolveStaleLoader).not.toBeNull());

      // 2. While that loader is still in flight, remove the Microsoft sign-in identity.
      fireEvent.click(
        view.getByRole("button", { name: "Remove Microsoft (Outlook) sign-in account" })
      );
      await waitFor(() => expect(loaderSpy).toHaveBeenCalledTimes(3));

      // 3. Let the older, pre-removal loader resolve afterward.
      await act(async () => {
        resolveStaleLoader!();
      });

      // The superseding revalidation wins: Microsoft stays unlinked and Google is the only account.
      expect(
        await view.findByRole("button", { name: "Link Microsoft (Outlook) account" })
      ).toBeTruthy();
      expect(view.queryByRole("button", { name: "Remove Google sign-in account" })).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps the account listed and explains when the server refuses", async () => {
    const alertMock = vi.fn();
    vi.stubGlobal("alert", alertMock);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 409 }))
    );
    const { getByRole } = await renderSettings(["google", "outlook"]);

    fireEvent.click(getByRole("button", { name: "Remove Google sign-in account" }));

    await vi.waitFor(() => expect(alertMock).toHaveBeenCalled());
    expect(getByRole("button", { name: "Remove Google sign-in account" })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("hides the section without an application session", async () => {
    const { queryByRole } = await renderSettings();
    expect(queryByRole("list", { name: "Sign-in accounts" })).toBeNull();
  });
});

describe("Settings route — sign out", () => {
  it("posts a sign-out form to the session endpoint", async () => {
    const { getByRole } = await renderSettings(["google"]);
    const button = getByRole("button", { name: "Sign out" }) as HTMLButtonElement;

    expect(button.type).toBe("submit");
    expect(button.form?.getAttribute("method")).toBe("post");
    expect(button.form?.getAttribute("action")).toBe("/auth/sign-out");
  });

  it("offers no sign-out without an application session", async () => {
    const { queryByRole } = await renderSettings();
    expect(queryByRole("button", { name: "Sign out" })).toBeNull();
  });
});

describe("Settings route — server auth gate", () => {
  beforeEach(() => {
    vi.mocked(isProduction).mockReturnValue(false);
  });

  it("redirects unauthenticated production requests to sign-in", async () => {
    serverMocks.getUserId.mockResolvedValue(null);
    vi.mocked(isProduction).mockReturnValue(true);
    const request = new Request("http://localhost/settings");

    const result = loader({ request } as Parameters<typeof loader>[0]);

    await expect(result).rejects.toMatchObject({ status: 302 });
    await result.catch((response: Response) => {
      expect(response.headers.get("Location")).toBe("/sign-in");
    });
  });

  it("serves the account's sign-in identities, calendar connections, and streams", async () => {
    const connections = [{ id: "conn-1", provider: "outlook", providerUserId: "o1" }];
    const streams: Stream[] = [
      {
        id: "s1",
        name: "Outlook",
        color: "blue",
        visible: true,
        calendarConnectionIds: ["conn-1"],
      },
    ];
    serverMocks.getUserId.mockResolvedValue("user-1");
    serverMocks.getSignInProviders.mockResolvedValue(["google"]);
    serverMocks.getCalendarConnections.mockResolvedValue(connections);
    serverMocks.ensureDefaultStreams.mockResolvedValue(streams);
    vi.mocked(isProduction).mockReturnValue(true);
    const request = new Request("http://localhost/settings");

    await expect(loader({ request } as Parameters<typeof loader>[0])).resolves.toEqual({
      signInProviders: ["google"],
      connectedProviders: ["outlook"],
      calendarConnections: [{ id: "conn-1", provider: "outlook" }],
      streams,
    });
    expect(serverMocks.getSignInProviders).toHaveBeenCalledWith("user-1");
    expect(serverMocks.getCalendarConnections).toHaveBeenCalledWith("user-1");
    expect(serverMocks.ensureDefaultStreams).toHaveBeenCalledWith("user-1");
  });

  it("keeps settings reachable without a session in development", async () => {
    serverMocks.getUserId.mockResolvedValue(null);
    vi.mocked(isProduction).mockReturnValue(false);
    const request = new Request("http://localhost/settings");

    await expect(loader({ request } as Parameters<typeof loader>[0])).resolves.toBeNull();
  });
});
