import type { DrawRecord } from "@shared/campaignSchema";

/**
 * Clears a pending remote draw once the stage has consumed (or deduplicated) it.
 */
export function consumeRemoteDraw(
  current: DrawRecord | null,
  consumedDrawId: string
): DrawRecord | null {
  if (!current || current.id === consumedDrawId) {
    return null;
  }
  return current;
}

/**
 * Drops a pending remote draw if a newer campaign snapshot no longer contains it
 * as a confirmed draw (for example, after resetting or replacing participants via CSV).
 */
export function reconcileRemoteDraw(
  current: DrawRecord | null,
  draws: readonly DrawRecord[]
): DrawRecord | null {
  if (!current) return null;
  const stillConfirmed = draws.some((d) => d.id === current.id && d.status === "confirmed");
  return stillConfirmed ? current : null;
}
