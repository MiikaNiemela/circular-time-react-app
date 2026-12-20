import { useState } from "react";
import { Link, redirect } from "react-router";
import type { Route } from "./+types/settings";
import { isProduction } from "../lib/buildConfig";
import { DarkModeToggle } from "../components/DarkModeToggle";
import { OAuthStartForm } from "../components/OAuthStartForm";
import {
  page,
  topBar,
  backLink,
  title,
  content,
  sectionTitle,
  calendarList,
  calendarItem,
  calendarIcon,
  calendarInfo,
  calendarName,
  calendarStatus,
  calendarActions,
  connectButton,
  disconnectButton,
} from "./settings.css";

export function meta() {
  return [{ title: "Settings — Circular Time" }];
}

/**
 * Settings manages the signed-in account's calendar connections, so it is
 * only served to an application session. Unauthenticated production requests
 * are redirected to sign-in before any settings markup is rendered, matching
 * the timeline route.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const { getUserId } = await import("../lib/session.server");
  const userId = await getUserId(request);
  if (!userId) {
    if (isProduction()) throw redirect("/sign-in");
    return null;
  }
  const { userRepository } = await import("../lib/userRepository.server");
  const [signInProviders, connectedProviders] = await Promise.all([
    userRepository.getSignInProviders(userId),
    userRepository.getConnectedProviders(userId),
  ]);
  return { signInProviders, connectedProviders };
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
  connected: boolean;
}

const INITIAL_PROVIDERS: CalendarProvider[] = [
  { id: "google", name: "Google Calendar", icon: "📅", connected: false },
  { id: "outlook", name: "Outlook / Microsoft 365", icon: "📆", connected: false },
  { id: "ical", name: "iCal / CalDAV", icon: "🗓", connected: false },
];

/** Resolves server-side calendar connection state for each provider row. */
function resolveProviders(connectedProviders: readonly string[]): CalendarProvider[] {
  return INITIAL_PROVIDERS.map((p) =>
    connectedProviders.includes(p.id) ? { ...p, connected: true } : p
  );
}

export default function Settings({ loaderData }: Partial<Route.ComponentProps> = {}) {
  // Development without a session has no application account to link to.
  const [signInProviders, setSignInProviders] = useState<string[] | null>(
    loaderData?.signInProviders ?? null
  );
  const connectedProviders = loaderData?.connectedProviders;
  const [providers, setProviders] = useState<CalendarProvider[]>(() =>
    resolveProviders(connectedProviders ?? [])
  );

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
  }

  async function disconnect(id: string) {
    if (id !== "google" && id !== "outlook") return;

    try {
      const response = await fetch("/auth/calendar-disconnection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: id }),
      });
      if (!response.ok) {
        throw new Error("Failed to remove calendar connection");
      }
    } catch {
      alert("Unable to disconnect the calendar. Try again.");
      return;
    }

    // The server removed the connection, its stored credentials, and its cached events.
    setProviders((ps) => ps.map((p) => (p.id === id ? { ...p, connected: false } : p)));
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
          <>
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
          </>
        )}

        <h2 className={sectionTitle}>Calendars</h2>
        <ul className={calendarList} aria-label="Calendar providers">
          {providers.map((provider) => (
            <li key={provider.id} className={calendarItem}>
              <span className={calendarIcon} aria-hidden="true">
                {provider.icon}
              </span>
              <div className={calendarInfo}>
                <p className={calendarName}>{provider.name}</p>
                <p className={calendarStatus}>
                  {provider.connected ? "Connected" : "Not connected"}
                </p>
              </div>
              <div className={calendarActions}>
                {provider.connected ? (
                  <button
                    type="button"
                    className={disconnectButton}
                    onClick={() => disconnect(provider.id)}
                  >
                    Disconnect
                  </button>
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
          ))}
        </ul>

        {signInProviders && (
          <>
            <h2 className={sectionTitle}>Account</h2>
            <form method="post" action="/auth/sign-out">
              <button type="submit" className={disconnectButton}>
                Sign out
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
