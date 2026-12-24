// Values that go from mark to mark over the scene's time.

/** At this moment (s), this value. */
export type Mark = readonly [at: number, value: number];

const eased = (x: number) => x * x * (3 - 2 * x);

/** The value at time t: from mark to mark, starting and arriving gently. */
export function along(marks: readonly Mark[], t: number): number {
  if (t <= marks[0][0]) return marks[0][1];
  const next = marks.findIndex(([at]) => at > t);
  if (next < 0) return marks[marks.length - 1][1];
  const [from, a] = marks[next - 1], [to, b] = marks[next];
  return a + (b - a) * eased((t - from) / (to - from));
}
