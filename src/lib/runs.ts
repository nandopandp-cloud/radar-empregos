/** A run is considered stale if it has been "running" longer than the
 *  function's max duration (the background work was interrupted). */
export const STALE_AFTER_MS = 12 * 60 * 1000;

export function effectiveStatus(status: string, startedAt: Date | string | null, createdAt: Date | string) {
  if (status !== "running" && status !== "queued") return status;
  const ref = new Date(startedAt ?? createdAt).getTime();
  return Date.now() - ref > STALE_AFTER_MS ? "failed" : status;
}

export const STALE_MESSAGE = "O processamento foi interrompido antes de terminar. Tente novamente.";

/** True when a row has sat in a transient state longer than any function can run. */
export function isStale(updatedAt: Date | string) {
  return Date.now() - new Date(updatedAt).getTime() > STALE_AFTER_MS;
}
