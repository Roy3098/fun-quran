/**
 * Security TDD verification spec for Fun Qur'an Firestore rules.
 * Mirrors the 12 adversarial "Dirty Dozen" cases from security_spec.md.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  { id: 1, name: 'Unauthenticated get on users', collectionPath: '/users/userA', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user get on userProgress', collectionPath: '/userProgress/userB', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Collection list scrape on friendCodes', collectionPath: '/friendCodes', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Unverified email create on publicProfiles', collectionPath: '/publicProfiles/userA', operation: 'create', expected: 'PERMISSION_DENIED', payload: { uid: 'userA' } },
  { id: 5, name: 'Identity spoofing uid mismatch', collectionPath: '/users/userA', operation: 'create', expected: 'PERMISSION_DENIED', payload: { uid: 'userB' } },
  { id: 6, name: 'Shadow field PII injection on publicProfiles', collectionPath: '/publicProfiles/userA', operation: 'create', expected: 'PERMISSION_DENIED', payload: { uid: 'userA', email: 'leak@example.com' } },
  { id: 7, name: 'Immutable friendCode tampering on publicProfiles', collectionPath: '/publicProfiles/userA', operation: 'update', expected: 'PERMISSION_DENIED', payload: { friendCode: 'HACKED99' } },
  { id: 8, name: 'Client-supplied updatedAt bypass', collectionPath: '/users/userA', operation: 'update', expected: 'PERMISSION_DENIED', payload: { updatedAt: '2026-01-01T00:00:00Z' } },
  { id: 9, name: 'Invalid path ID poisoning', collectionPath: '/users/bad$id/..', operation: 'create', expected: 'PERMISSION_DENIED', payload: { uid: 'bad$id/..' } },
  { id: 10, name: 'Self-friend or orphan target request', collectionPath: '/friendRequests/userA_userA', operation: 'create', expected: 'PERMISSION_DENIED', payload: { fromUid: 'userA', toUid: 'userA', status: 'pending' } },
  { id: 11, name: 'Sender trying to self-accept friend request', collectionPath: '/friendRequests/userA_userB', operation: 'update', expected: 'PERMISSION_DENIED', payload: { status: 'accepted' } },
  { id: 12, name: 'Negative stats or cross-player duel score tampering', collectionPath: '/duels/DQ4X9K', operation: 'update', expected: 'PERMISSION_DENIED', payload: { guestScore: 500 } },
];

