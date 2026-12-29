import { style } from "@vanilla-extract/css";
import { vars } from "../styles/theme.css";

export const list = style({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexDirection: "column",
  gap: "1px",
  borderRadius: vars.radius.md,
  overflow: "hidden",
  border: `1px solid ${vars.color.border}`,
});

export const row = style({
  display: "flex",
  flexDirection: "column",
  gap: vars.space.sm,
  padding: vars.space.md,
  background: vars.color.surface,
});

export const topRow = style({
  display: "flex",
  alignItems: "center",
  gap: vars.space.sm,
  flexWrap: "wrap",
});

export const swatch = style({
  width: "12px",
  height: "12px",
  borderRadius: vars.radius.sm,
  flex: "0 0 auto",
});

export const nameForm = style({
  display: "flex",
  alignItems: "center",
  gap: vars.space.xs,
  flex: "1 1 180px",
  minWidth: 0,
});

export const nameInput = style({
  flex: "1 1 auto",
  minWidth: 0,
  padding: `${vars.space.xs} ${vars.space.sm}`,
  borderRadius: vars.radius.sm,
  border: `1px solid ${vars.color.border}`,
  background: vars.color.background,
  color: vars.color.text,
  fontFamily: vars.font.body,
  fontSize: vars.fontSize.md,
  ":read-only": {
    background: vars.color.surface,
  },
  ":focus-visible": {
    outline: `2px solid ${vars.color.accent}`,
    outlineOffset: "2px",
  },
});

export const controls = style({
  display: "flex",
  alignItems: "center",
  gap: vars.space.xs,
  flexShrink: 0,
});

export const actionButton = style({
  padding: `${vars.space.xs} ${vars.space.sm}`,
  borderRadius: vars.radius.sm,
  border: `1px solid ${vars.color.border}`,
  background: vars.color.background,
  color: vars.color.text,
  fontFamily: vars.font.body,
  fontSize: vars.fontSize.sm,
  cursor: "pointer",
  selectors: {
    "&:disabled, &[aria-disabled='true']": {
      opacity: 0.4,
      cursor: "not-allowed",
    },
  },
  ":focus-visible": {
    outline: `2px solid ${vars.color.accent}`,
    outlineOffset: "2px",
  },
});

export const saveButton = style({
  padding: `${vars.space.xs} ${vars.space.sm}`,
  borderRadius: vars.radius.sm,
  border: `1px solid ${vars.color.accent}`,
  background: "transparent",
  color: vars.color.accent,
  fontFamily: vars.font.body,
  fontSize: vars.fontSize.sm,
  cursor: "pointer",
  ":hover": {
    background: vars.color.accentFill,
    color: vars.color.onAccent,
  },
  ":disabled": {
    opacity: 0.4,
    cursor: "not-allowed",
    background: "transparent",
    color: vars.color.textMuted,
    borderColor: vars.color.border,
  },
  ":focus-visible": {
    outline: `2px solid ${vars.color.accent}`,
    outlineOffset: "2px",
  },
});

export const deleteButton = style({
  padding: `${vars.space.xs} ${vars.space.sm}`,
  borderRadius: vars.radius.sm,
  border: `1px solid ${vars.color.border}`,
  background: "transparent",
  color: vars.color.textMuted,
  fontFamily: vars.font.body,
  fontSize: vars.fontSize.sm,
  cursor: "pointer",
  ":hover": {
    borderColor: vars.color.danger,
    color: vars.color.danger,
  },
  ":disabled": {
    opacity: 0.4,
    cursor: "not-allowed",
  },
  ":focus-visible": {
    outline: `2px solid ${vars.color.accent}`,
    outlineOffset: "2px",
  },
});

export const bottomRow = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: vars.space.sm,
  flexWrap: "wrap",
});

export const sourcesMeta = style({
  margin: 0,
  fontSize: vars.fontSize.sm,
  color: vars.color.textMuted,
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
    "input:disabled + &, input[aria-disabled='true'] + &": {
      opacity: 0.4,
      cursor: "not-allowed",
    },
    "input:focus-visible + &": {
      outline: `2px solid ${vars.color.accent}`,
      outlineOffset: "2px",
    },
  },
});

export const emptyMessage = style({
  margin: 0,
  fontSize: vars.fontSize.sm,
  color: vars.color.textMuted,
});
