/**
 * Right after a sign-in on an empty device, the account's file is still on
 * its way. Setup must wait for it: a device that sets up before the file
 * lands would replace the account's profile, plan, routine and settings with
 * the fresh ones (a merge with no base keeps the device's side, core/sync.ts),
 * and a person who already has an account would be asked to start over.
 *
 *   none     nothing to wait for: sync is not set up, nobody is signed in,
 *            the device already holds data, or the account has answered
 *   waiting  the account has not answered yet
 *   failed   the account could not be reached, or its file is from a newer build
 *
 * Pure: the sync hook passes in what it knows.
 */
export type Restore = 'none' | 'waiting' | 'failed';

export function restoreState(o: {
  /** Sync is set up (a relay address). */
  configured: boolean;
  /** Who is signed in, or null. */
  uid: string | null;
  /** The device holds nothing worth keeping (core/sync.ts `isPristine`). */
  pristine: boolean;
  /** The account a round last completed for since this sign-in, or null. */
  pulledFor: string | null;
  /** The last round stopped: the server could not be reached, or the file is from a newer build. */
  failed: boolean;
}): Restore {
  if (!o.configured || o.uid === null || !o.pristine || o.pulledFor === o.uid) return 'none';
  return o.failed ? 'failed' : 'waiting';
}
