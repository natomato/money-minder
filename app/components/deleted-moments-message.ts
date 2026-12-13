// The message for Moments Created for a Stream that an edit left unused, so
// deleted: shown by the Stream editor, the Moments panel and the Chart.

/** Tells the owner which Moments Created for a Stream went with an edit. */
export function deletedMomentsMessage(names: string[]): string {
  const list = names.map((name) => `"${name}"`).join(", ");
  return `Deleted ${names.length === 1 ? "the Moment" : "the Moments"} ${list}, which nothing else used`;
}
