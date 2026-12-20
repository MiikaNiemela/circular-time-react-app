import { style } from "@vanilla-extract/css";
import { vars } from "../styles/theme.css";

export const list = style({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexDirection: "column",
});

export const item = style({
  display: "flex",
  alignItems: "center",
  gap: vars.space.sm,
  padding: `${vars.space.sm} 0`,
  borderBottom: `1px solid ${vars.color.border}`,
  ":last-child": { borderBottom: "none" },
});

export const swatch = style({
  width: "12px",
  height: "12px",
  borderRadius: vars.radius.sm,
  flex: "0 0 auto",
  transition: "opacity 0.15s",
  selectors: {
    "[data-visible='false'] &": {
      opacity: 0.35,
    },
  },
});

export const label = style({
  flex: "1 1 auto",
  minWidth: 0,
  fontSize: vars.fontSize.md,
  color: vars.color.text,
  transition: "color 0.15s",
  selectors: {
    "[data-visible='false'] &": {
      color: vars.color.textMuted,
    },
  },
});

export const meta = style({
  fontFamily: vars.font.mono,
  fontSize: "0.75rem",
  color: vars.color.textMuted,
  flexShrink: 0,
});

export const toggleLabel = style({
  position: "relative",
  display: "inline-block",
  width: "36px",
  height: "20px",
  flexShrink: 0,
});

export const toggleInput = style({
  opacity: 0,
  width: 0,
  height: 0,
  position: "absolute",
});

export const toggleSlider = style({
  position: "absolute",
  inset: 0,
  borderRadius: vars.radius.full,
  background: vars.color.border,
  transition: "background 0.2s",
  cursor: "pointer",
  "::before": {
    content: '""',
    position: "absolute",
    width: "14px",
    height: "14px",
    left: "3px",
    top: "3px",
    borderRadius: "50%",
    // Off: a text-coloured knob on the border-coloured track; on: onAccent on
    // accentFill. Both stand out at least 3:1 (theme.test.ts).
    background: vars.color.text,
    transition: "transform 0.2s, background 0.2s",
  },
  selectors: {
    "input:checked + &": {
      background: vars.color.accentFill,
    },
    "input:checked + &::before": {
      transform: "translateX(16px)",
      background: vars.color.onAccent,
    },
    "input[aria-disabled='true'] + &": {
      opacity: 0.4,
      cursor: "not-allowed",
    },
    "input:focus-visible + &": {
      outline: `2px solid ${vars.color.accent}`,
      outlineOffset: "2px",
    },
  },
});
