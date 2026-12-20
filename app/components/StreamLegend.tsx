import type { StreamColor } from "../data/streams";
import { vars } from "../styles/theme.css";
import {
  list,
  item,
  swatch,
  label as labelClass,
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

/**
 * Lists the account's streams with their colour swatch and an accessible
 * visibility switch, ordered outermost ring first.
 */
export function StreamLegend({ items, onToggle, pendingIds }: StreamLegendProps) {
  return (
    <ul className={list}>
      {items.map((it) => (
        <li key={it.id} className={item} data-visible={it.visible}>
          <span
            className={swatch}
            style={{ background: vars.streamColor[it.color] }}
            data-stream-color={it.color}
            aria-hidden="true"
          />
          <span className={labelClass}>{it.name}</span>
          <label className={toggleLabel}>
            <input
              type="checkbox"
              role="switch"
              className={toggleInput}
              checked={it.visible}
              disabled={pendingIds?.has(it.id)}
              onChange={() => onToggle(it.id, !it.visible)}
              aria-label={`Show ${it.name}`}
            />
            <span className={toggleSlider} />
          </label>
        </li>
      ))}
    </ul>
  );
}
