/**
 * Cron schedule presets for the triggers popover UI.
 *
 * Extracted to a separate file so client components can import presets
 * without pulling in BullMQ (which requires Node.js built-ins like child_process).
 */

export const CRON_PRESETS = [
  { label: "Every hour", pattern: "0 * * * *" },
  { label: "Daily at 9am", pattern: "0 9 * * *" },
  { label: "Weekly on Monday", pattern: "0 9 * * 1" },
  { label: "Every 15 minutes", pattern: "*/15 * * * *" },
  { label: "Twice daily (9am, 5pm)", pattern: "0 9,17 * * *" },
] as const
