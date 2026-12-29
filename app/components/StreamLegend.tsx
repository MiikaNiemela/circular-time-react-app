import type { StreamColor } from "../data/streams";
import { vars } from "../styles/theme.css";
import {
  list,
  item,
  swatch,
  label as labelClass,
  meta,
  toggleLabel,
  toggleInput,
  toggleSlider,
} from "./StreamLegend.css";

/** One stream row in the timeline legend. */
export interface StreamLegendItem {
  id: string;
  name: string;
  color: StreamColor;
  visible: boolean;
}

export interface StreamLegendProps {
  /** Streams in ring order, outermost first. */
  items: readonly StreamLegendItem[];
  /** Called when the user toggles a stream on or off. */
  onToggle: (streamId: string, visible: boolean) => void;
  /** Stream ids whose visibility change is currently being saved. */
  pendingIds?: ReadonlySet<string>;
}

/** Non-colour position label linking a visible stream to its ring band. */
function bandLabel(visibleIndex: number, visibleTotal: number): string {
  if (visibleTotal === 1) return "Ring";
  if (visibleIndex === 0) return "Outer ring";
  if (visibleIndex === visibleTotal - 1) return "Inner ring";
  return `Ring ${visibleIndex + 1}`;
}

/**
 * Lists the account's streams with their colour swatch, a non-colour ring-band
 * position label, and an accessible visibility switch, ordered outermost first.
 */
export function StreamLegend({ items, onToggle, pendingIds }: StreamLegendProps) {
  const visibleTotal = items.filter((it) => it.visible).length;
  let visibleCursor = 0;

  return (
    <ul className={list}>
      {items.map((it) => {
        const positionLabel = it.visible ? bandLabel(visibleCursor++, visibleTotal) : "Hidden";
        const isPending = pendingIds?.has(it.id) ?? false;
        return (
          <li key={it.id} className={item} data-visible={it.visible}>
            <span
              className={swatch}
              style={{ background: vars.streamColor[it.color] }}
              data-stream-color={it.color}
              aria-hidden="true"
            />
            <span className={labelClass}>{it.name}</span>
            <span className={meta}>{positionLabel}</span>
            <label className={toggleLabel}>
              <input
                type="checkbox"
                role="switch"
                className={toggleInput}
                checked={it.visible}
                aria-disabled={isPending || undefined}
                onChange={() => {
                  if (!isPending) onToggle(it.id, !it.visible);
                }}
                aria-label={`Show ${it.name}`}
              />
              <span className={toggleSlider} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}
