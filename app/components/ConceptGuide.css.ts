import { style } from "@vanilla-extract/css";
import { vars } from "../styles/theme.css";

export const page = style({
  fontFamily: vars.font.body,
  color: vars.color.text,
  background: vars.color.background,
  padding: vars.space.lg,
  maxWidth: "1100px",
  margin: "0 auto",
  display: "flex",
  flexDirection: "column",
  gap: vars.space.lg,
});

export const heading = style({
  margin: 0,
  fontSize: vars.fontSize.xl,
  fontWeight: 700,
});

export const subheading = style({
  margin: `0 0 ${vars.space.sm}`,
  fontSize: vars.fontSize.lg,
  fontWeight: 600,
});

export const lead = style({
  margin: `${vars.space.xs} 0 0`,
  color: vars.color.textMuted,
  fontSize: vars.fontSize.md,
  lineHeight: 1.5,
  maxWidth: "68ch",
});

export const grid = style({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
  gap: vars.space.md,
});

export const card = style({
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  borderRadius: vars.radius.md,
  padding: vars.space.md,
  display: "flex",
  flexDirection: "column",
  gap: vars.space.sm,
});

export const cardTitle = style({
  margin: 0,
  fontSize: vars.fontSize.md,
  fontWeight: 600,
});

export const cardText = style({
  margin: 0,
  fontSize: vars.fontSize.sm,
  color: vars.color.textMuted,
  lineHeight: 1.5,
});

export const diagramRow = style({
  display: "flex",
  flexWrap: "wrap",
  gap: vars.space.lg,
  alignItems: "flex-start",
});

export const figure = style({
  margin: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: vars.space.xs,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  borderRadius: vars.radius.md,
  padding: vars.space.md,
});

export const caption = style({
  fontSize: vars.fontSize.sm,
  fontWeight: 600,
});

export const monoMeta = style({
  fontFamily: vars.font.mono,
  fontSize: "0.75rem",
  color: vars.color.textMuted,
});

export const anatomyStage = style({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
  gap: vars.space.lg,
  alignItems: "start",
});

export const circleBox = style({
  maxWidth: "340px",
  width: "100%",
  margin: "0 auto",
});

export const panelStack = style({
  display: "flex",
  flexDirection: "column",
  gap: vars.space.md,
});
