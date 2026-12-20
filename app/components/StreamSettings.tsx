import { useState } from "react";
import { MAX_STREAM_NAME, type Stream } from "../data/streams";
import { vars } from "../styles/theme.css";
import {
  list,
  row,
  topRow,
  swatch,
  nameForm,
  nameInput,
  controls,
  actionButton,
  saveButton,
  deleteButton,
  bottomRow,
  sourcesMeta,
  toggleLabel,
  toggleInput,
  toggleSlider,
  emptyMessage,
} from "./StreamSettings.css";

export interface StreamSettingsProps {
  /** Account streams in ring order, outermost first. */
  streams: readonly Stream[];
  /** Display name for a calendar connection id (e.g. "Google Calendar"). */
  calendarName: (connectionId: string) => string;
  /** Saves a new trimmed name for a stream. */
  onRename: (streamId: string, name: string) => void;
  /** Moves a stream one position up (outward) or down (inward). */
  onMove: (streamId: string, direction: "up" | "down") => void;
  /** Toggles whether a stream is shown on the timeline. */
  onToggleVisible: (streamId: string, visible: boolean) => void;
  /** Deletes an empty stream. */
  onDelete: (streamId: string) => void;
  /** Disables controls while a stream change is being saved. */
  busy?: boolean;
}

function StreamRow({
  stream,
  index,
  total,
  calendarName,
  onRename,
  onMove,
  onToggleVisible,
  onDelete,
  busy,
}: {
  stream: Stream;
  index: number;
  total: number;
  calendarName: (connectionId: string) => string;
  onRename: (streamId: string, name: string) => void;
  onMove: (streamId: string, direction: "up" | "down") => void;
  onToggleVisible: (streamId: string, visible: boolean) => void;
  onDelete: (streamId: string) => void;
  busy: boolean;
}) {
  const [draft, setDraft] = useState(stream.name);
  const [syncedName, setSyncedName] = useState(stream.name);
  if (stream.name !== syncedName) {
    setSyncedName(stream.name);
    setDraft(stream.name);
  }

  const trimmed = draft.trim();
  const canSave = !busy && trimmed.length > 0 && trimmed !== stream.name;
  const isEmpty = stream.calendarConnectionIds.length === 0;
  const sourcesText = isEmpty
    ? "No calendars"
    : stream.calendarConnectionIds.map(calendarName).join(", ");

  return (
    <li className={row}>
      <div className={topRow}>
        <span
          className={swatch}
          style={{ background: vars.streamColor[stream.color] }}
          data-stream-color={stream.color}
          aria-hidden="true"
        />
        <form
          className={nameForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) onRename(stream.id, trimmed);
          }}
        >
          <input
            type="text"
            className={nameInput}
            value={draft}
            maxLength={MAX_STREAM_NAME}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={`Name for ${stream.name}`}
          />
          <button type="submit" className={saveButton} disabled={!canSave}>
            Save
          </button>
        </form>
        <div className={controls}>
          <button
            type="button"
            className={actionButton}
            disabled={busy || index === 0}
            onClick={() => onMove(stream.id, "up")}
            aria-label={`Move up: ${stream.name}`}
          >
            Move up
          </button>
          <button
            type="button"
            className={actionButton}
            disabled={busy || index === total - 1}
            onClick={() => onMove(stream.id, "down")}
            aria-label={`Move down: ${stream.name}`}
          >
            Move down
          </button>
          <label className={toggleLabel}>
            <input
              type="checkbox"
              role="switch"
              className={toggleInput}
              checked={stream.visible}
              aria-disabled={busy || undefined}
              onChange={() => {
                if (!busy) onToggleVisible(stream.id, !stream.visible);
              }}
              aria-label={`Show ${stream.name}`}
            />
            <span className={toggleSlider} />
          </label>
        </div>
      </div>
      <div className={bottomRow}>
        <p className={sourcesMeta}>{sourcesText}</p>
        {isEmpty && (
          <button
            type="button"
            className={deleteButton}
            disabled={busy}
            onClick={() => onDelete(stream.id)}
            aria-label={`Delete ${stream.name}`}
          >
            Delete
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * Manages the account's streams in Settings: rename, keyboard-accessible
 * reorder (Move up / Move down), visibility toggle, and deletion of empty
 * streams.
 */
export function StreamSettings({
  streams,
  calendarName,
  onRename,
  onMove,
  onToggleVisible,
  onDelete,
  busy = false,
}: StreamSettingsProps) {
  if (streams.length === 0) {
    return (
      <p className={emptyMessage}>
        Connect a calendar below to create your first stream on the circle.
      </p>
    );
  }

  return (
    <ul className={list} aria-label="Streams">
      {streams.map((stream, index) => (
        <StreamRow
          key={stream.id}
          stream={stream}
          index={index}
          total={streams.length}
          calendarName={calendarName}
          onRename={onRename}
          onMove={onMove}
          onToggleVisible={onToggleVisible}
          onDelete={onDelete}
          busy={busy}
        />
      ))}
    </ul>
  );
}
