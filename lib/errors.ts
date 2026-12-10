export type Result<T = {}> = ({ ok: true } & T) | { ok: false; error: string };

/** Turn database errors into something a person can act on. */
export function friendly(e: { message?: string } | null | undefined) {
  const m = e?.message ?? 'Something went wrong.';
  if (/permission denied for (table|function)/i.test(m)) return `The database isn’t fully set up (${m}).`;
  if (/row-level security|permission denied/i.test(m))
    return 'You don’t have permission to do that, or the league has already started.';
  if (/does not exist|could not find the function/i.test(m)) return `The database isn’t set up yet (${m}).`;
  if (/check constraint|violates/i.test(m)) return 'Some of that information isn’t valid.';
  return m;
}
