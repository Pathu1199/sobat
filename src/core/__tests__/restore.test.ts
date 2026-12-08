import { describe, expect, it } from 'vitest';
import { restoreState } from '../restore';

const base = { configured: true, uid: 'A', pristine: true, pulledFor: null, failed: false };

describe('waiting for the account after a sign-in', () => {
  it('waits on an empty device until the account has answered', () => {
    expect(restoreState(base)).toBe('waiting');
    expect(restoreState({ ...base, pulledFor: 'A' })).toBe('none');
  });

  it('says the account could not be reached, so Setup is not offered in its place', () => {
    expect(restoreState({ ...base, failed: true })).toBe('failed');
  });

  it('waits again for another account: an answer for the last one says nothing about this one', () => {
    expect(restoreState({ ...base, uid: 'B', pulledFor: 'A' })).toBe('waiting');
  });

  it('never holds back a device that already has data, so an ordinary start is not slowed', () => {
    expect(restoreState({ ...base, pristine: false })).toBe('none');
    expect(restoreState({ ...base, pristine: false, failed: true })).toBe('none');
  });

  it('has nothing to wait for with nobody signed in or sync not set up', () => {
    expect(restoreState({ ...base, uid: null })).toBe('none');
    expect(restoreState({ ...base, configured: false })).toBe('none');
  });
});
