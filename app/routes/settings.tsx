import { useState } from "react";
import { Link, redirect, useRevalidator } from "react-router";
import type { Route } from "./+types/settings";
import { isProduction } from "../lib/buildConfig";
import { DarkModeToggle } from "../components/DarkModeToggle";
import { OAuthStartForm } from "../components/OAuthStartForm";
import { StreamSettings } from "../components/StreamSettings";
import { calendarLabel } from "../lib/calendarLabel";
import { moveItem, type Stream, type StreamChange } from "../data/streams";
import {
  page,
  topBar,
  backLink,
  title,
  content,
  section,
  sectionTitle,
  calendarList,
  calendarItem,
  calendarIcon,
  calendarInfo,
  calendarName,
  calendarStatus,
  calendarActions,
  streamSelectLabel,
  streamSelect,
  connectButton,
  disconnectButton,
} from "./settings.css";

export function meta() {
  return [{ title: "Settings — Circular Time" }];
}

/** A connected calendar as Settings needs it (provider + connection id for stream assignment). */
export interface SettingsCalendarConnection {
  id: string;
  provider: string;
}

/**
 * Settings manages the signed-in account's calendar connections and streams, so
 * it is only served to an application session. Unauthenticated production
 * requests are redirected to sign-in before any settings markup is rendered,
 * matching the timeline route.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const { getUserId } = await import("../lib/session.server");
  const userId = await getUserId(request);
  if (!userId) {
    if (isProduction()) throw redirect("/sign-in");
    return null;
  }
  const { userRepository } = await import("../lib/userRepository.server");
  const { streamRepository } = await import("../lib/streamRepository.server");
  const [signInProviders, connections, streams] = await Promise.all([
    userRepository.getSignInProviders(userId),
    userRepository.getCalendarConnections(userId),
    streamRepository.ensureDefaultStreams(userId),
  ]);
  const calendarConnections: SettingsCalendarConnection[] = connections.map((c) => ({
    id: c.id,
    provider: c.provider,
  }));
  return {
    signInProviders,
    connectedProviders: calendarConnections.map((c) => c.provider),
    calendarConnections,
    streams,
  };
}

/** Providers whose accounts can be linked as application sign-in identities. */
const IDENTITY_PROVIDERS = [
  { id: "google", name: "Google" },
  { id: "outlook", name: "Microsoft (Outlook)" },
] as const;

interface CalendarProvider {
  id: string;
  name: string;
  icon: string;
}

const CALENDAR_PROVIDERS: CalendarProvider[] = [
  { id: "google", name: "Google Calendar", icon: "📅" },
  { id: "outlook", name: "Outlook / Microsoft 365", icon: "📆" },
  { id: "ical", name: "iCal / CalDAV", icon: "🗓" },
];

const NEW_STREAM_OPTION = "__new__";

export default function Settings({ loaderData }: Partial<Route.ComponentProps> = {}) {
  const revalidator = useRevalidator();

  // Development without a session has no application account to manage.
  const [signInProviders, setSignInProviders] = useState<string[] | null>(
    loaderData?.signInProviders ?? null
  );
  const [connections, setConnections] = useState<SettingsCalendarConnection[]>(
    () => loaderData?.calendarConnections ?? []
  );
  const [streams, setStreams] = useState<Stream[]>(() => loaderData?.streams ?? []);
  const [busy, setBusy] = useState(false);
  const streamsBusy = busy || revalidator.state !== "idle";

  // Sync local state whenever the loader revalidates with fresh server data.
  const [syncedLoader, setSyncedLoader] = useState(loaderData);
  if (loaderData !== syncedLoader) {
    setSyncedLoader(loaderData);
    setSignInProviders(loaderData?.signInProviders ?? null);
    setConnections(loaderData?.calendarConnections ?? []);
    setStreams(loaderData?.streams ?? []);
  }

  const connectionByProvider = new Map(connections.map((c) => [c.provider, c]));
  const providerByConnectionId = new Map(connections.map((c) => [c.id, c.provider]));

  function connectionLabel(connectionId: string): string {
    const provider = providerByConnectionId.get(connectionId);
    return provider ? calendarLabel(provider) : connectionId;
  }

  async function runStreamChange(change: StreamChange, applyLocal?: () => void): Promise<boolean> {
    if (streamsBusy) return false;
    setBusy(true);
    try {
      let response: Response;
      try {
        response = await fetch("/streams", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(change),
        });
      } catch {
        alert("Unable to update streams. Try again.");
        return false;
      }
      if (!response.ok) {
        alert("Unable to update streams. Try again.");
        return false;
      }
      applyLocal?.();
      await revalidator.revalidate();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function handleRename(streamId: string, name: string) {
    await runStreamChange({ intent: "rename", streamId, name }, () =>
      setStreams((prev) => prev.map((s) => (s.id === streamId ? { ...s, name } : s)))
    );
  }

  async function handleMove(streamId: string, direction: "up" | "down") {
    await runStreamChange({ intent: "move", streamId, direction }, () =>
      setStreams((prev) => {
        const index = prev.findIndex((s) => s.id === streamId);
        return index === -1 ? prev : moveItem(prev, index, direction);
      })
    );
  }

  async function handleToggleVisible(streamId: string, visible: boolean) {
    await runStreamChange({ intent: "set-visible", streamId, visible }, () =>
      setStreams((prev) => prev.map((s) => (s.id === streamId ? { ...s, visible } : s)))
    );
  }

  async function handleDelete(streamId: string) {
    await runStreamChange({ intent: "delete", streamId }, () =>
      setStreams((prev) => prev.filter((s) => s.id !== streamId))
    );
  }

  async function handleAssign(calendarConnectionId: string, targetValue: string) {
    const streamId = targetValue === NEW_STREAM_OPTION ? null : targetValue;
    await runStreamChange(
      { intent: "assign", calendarConnectionId, streamId },
      streamId === null
        ? undefined
        : () =>
            setStreams((prev) =>
              prev.map((s) => {
                const without = s.calendarConnectionIds.filter((id) => id !== calendarConnectionId);
                return s.id === streamId
                  ? { ...s, calendarConnectionIds: [...without, calendarConnectionId] }
                  : { ...s, calendarConnectionIds: without };
              })
            )
    );
  }

  async function removeSignInIdentity(id: string, name: string) {
    let response: Response;
    try {
      response = await fetch("/auth/sign-in-identity-removal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: id }),
      });
    } catch {
      alert(`Unable to remove the ${name} sign-in account. Try again.`);
      return;
    }
    if (response.status === 409) {
      alert("This is the account's only sign-in account. Link another one before removing it.");
      return;
    }
    // 404: already gone, so the list should drop it as well.
    if (!response.ok && response.status !== 404) {
      alert(`Unable to remove the ${name} sign-in account. Try again.`);
      return;
    }
    setSignInProviders((ps) => (ps ? ps.filter((p) => p !== id) : ps));
    void revalidator.revalidate();
  }

  async function disconnect(providerId: string) {
    if (providerId !== "google" && providerId !== "outlook") return;

    try {
      const response = await fetch("/auth/calendar-disconnection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: providerId }),
      });
      if (!response.ok) {
        throw new Error("Failed to remove calendar connection");
      }
    } catch {
      alert("Unable to disconnect the calendar. Try again.");
      return;
    }

    // Disconnecting removes the calendar connection and cascades its StreamSource;
    // any stream left with no sources survives so its name/position can be kept or deleted.
    const removed = connectionByProvider.get(providerId);
    setConnections((cs) => cs.filter((c) => c.provider !== providerId));
    if (removed) {
      setStreams((prev) =>
        prev.map((s) => ({
          ...s,
          calendarConnectionIds: s.calendarConnectionIds.filter((id) => id !== removed.id),
        }))
      );
    }
    void revalidator.revalidate();
  }

  return (
    <div className={page}>
      <header className={topBar}>
        <Link to="/" className={backLink}>
          ← Back
        </Link>
        <h1 className={title}>Settings</h1>
        <DarkModeToggle />
      </header>

      <main className={content}>
        {signInProviders && (
          <section className={section}>
            <h2 className={sectionTitle}>Sign-in accounts</h2>
            <ul className={calendarList} aria-label="Sign-in accounts">
              {IDENTITY_PROVIDERS.map((provider) => {
                const linked = signInProviders.includes(provider.id);
                const onlyOne = linked && signInProviders.length === 1;
                return (
                  <li key={provider.id} className={calendarItem}>
                    <div className={calendarInfo}>
                      <p className={calendarName}>{provider.name}</p>
                      <p className={calendarStatus}>
                        {!linked
                          ? "Not linked"
                          : onlyOne
                            ? "Can sign in to this account · the only sign-in account"
                            : "Can sign in to this account"}
                      </p>
                    </div>
                    {linked && !onlyOne && (
                      <div className={calendarActions}>
                        <button
                          type="button"
                          className={disconnectButton}
                          aria-label={`Remove ${provider.name} sign-in account`}
                          onClick={() => removeSignInIdentity(provider.id, provider.name)}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    {!linked && (
                      <div className={calendarActions}>
                        <OAuthStartForm
                          className={connectButton}
                          provider={provider.id}
                          intent="link-identity"
                          label={`Link ${provider.name} account`}
                        >
                          Link
                        </OAuthStartForm>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {signInProviders && (
          <section className={section}>
            <h2 className={sectionTitle}>Streams</h2>
            <StreamSettings
              streams={streams}
              calendarName={connectionLabel}
              onRename={handleRename}
              onMove={handleMove}
              onToggleVisible={handleToggleVisible}
              onDelete={handleDelete}
              busy={streamsBusy}
            />
          </section>
        )}

        <section className={section}>
          <h2 className={sectionTitle}>Calendars</h2>
          <ul className={calendarList} aria-label="Calendar providers">
            {CALENDAR_PROVIDERS.map((provider) => {
              const connection = connectionByProvider.get(provider.id);
              const assignedStream = connection
                ? streams.find((s) => s.calendarConnectionIds.includes(connection.id))
                : undefined;
              return (
                <li key={provider.id} className={calendarItem}>
                  <span className={calendarIcon} aria-hidden="true">
                    {provider.icon}
                  </span>
                  <div className={calendarInfo}>
                    <p className={calendarName}>{provider.name}</p>
                    <p className={calendarStatus}>{connection ? "Connected" : "Not connected"}</p>
                  </div>
                  <div className={calendarActions}>
                    {connection ? (
                      <>
                        {streams.length > 0 && (
                          <label className={streamSelectLabel}>
                            <span>Stream</span>
                            <select
                              className={streamSelect}
                              aria-label={`Stream for ${provider.name}`}
                              value={assignedStream?.id ?? ""}
                              aria-disabled={streamsBusy || undefined}
                              onMouseDown={(e) => {
                                if (streamsBusy) e.preventDefault();
                              }}
                              onKeyDown={(e) => {
                                if (
                                  streamsBusy &&
                                  (e.key === " " ||
                                    e.key === "Enter" ||
                                    e.key === "ArrowUp" ||
                                    e.key === "ArrowDown" ||
                                    e.key === "ArrowLeft" ||
                                    e.key === "ArrowRight")
                                ) {
                                  e.preventDefault();
                                }
                              }}
                              onChange={(e) => {
                                if (!streamsBusy) void handleAssign(connection.id, e.target.value);
                              }}
                            >
                              {streams.map((stream) => (
                                <option key={stream.id} value={stream.id}>
                                  {stream.name}
                                </option>
                              ))}
                              <option value={NEW_STREAM_OPTION}>New stream…</option>
                            </select>
                          </label>
                        )}
                        <button
                          type="button"
                          className={disconnectButton}
                          onClick={() => disconnect(provider.id)}
                        >
                          Disconnect
                        </button>
                      </>
                    ) : provider.id === "google" || provider.id === "outlook" ? (
                      <OAuthStartForm
                        className={connectButton}
                        provider={provider.id}
                        intent="connect-calendar"
                        label={`Connect ${provider.name}`}
                      >
                        Connect
                      </OAuthStartForm>
                    ) : (
                      <button
                        type="button"
                        className={connectButton}
                        // iCal lands in Milestone 3.5.
                        onClick={() => alert("iCal visibility toggled - no implementation yet.")}
                      >
                        Connect
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {signInProviders && (
          <section className={section}>
            <h2 className={sectionTitle}>Account</h2>
            <form method="post" action="/auth/sign-out">
              <button type="submit" className={disconnectButton}>
                Sign out
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
