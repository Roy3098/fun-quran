# Fun Qur'an Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership (`/users`, `/userProgress`, `/publicProfiles`, `/userAvatars`)**: Every document in `/users/{userId}`, `/userProgress/{userId}`, `/publicProfiles/{userId}`, and `/userAvatars/{userId}` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId` and `request.resource.data.uid == request.auth.uid`.
2. **PII Isolation**: `/users/{userId}` contains private user PII (`email`, `displayName`, `photoUrl`). Neither `/users`, `/userProgress`, nor `/userAvatars` allows collection-wide `list` or cross-user PII leakage. `/publicProfiles/{userId}` stores only non-PII game stats (`displayName`, `char`, `bot`, `hat`, `stars`, `pd`, `hd`, `ok`, `streak`, `bc`, `friendCode`) and never stores `email` or raw photo payloads. `/userAvatars/{userId}` stores strictly bounded (`<= 16000` chars) `https://` URLs or compressed raster `data:image/(jpeg|jpg|png|webp);base64,` thumbnails with owner-only write/delete.
3. **Immutable Audit & Identity Fields**: `uid` and `createdAt` must never change after document creation. `friendCode` on `/publicProfiles` is immutable once created. `fromUid` and `toUid` on `/friendRequests` are immutable.
4. **Server Timestamps**: `createdAt` (on create) and `updatedAt` (on create & update) must strictly equal `request.time`.
5. **Relational & State Integrity (`/friendCodes`, `/friendRequests`)**:
   - `/friendCodes/{code}` forbids collection `list` (`allow list: if false`) and allows exact `get` only for verified users.
   - `/friendRequests/{requestId}` requires `requestId` to match the deterministic pair of `fromUid` and `toUid`, requires `toUid` to exist in `/publicProfiles`, starts in `'pending'`, and only `toUid` may transition `'pending' -> 'accepted'`.
   - `/duels/{duelId}` requires `duelId == roomCode`, starts in `'waiting'` with `guestUid == ''` and zeroed scores, locks updates once `'finished'` or `'cancelled'`, restricts `list` to participant/invited UIDs, and enforces action-scoped `affectedKeys().hasOnly(...)` for joining, cancelling, and host/guest progress updates.
6. **Bounded Native Maps & Strings**: All string lengths, numeric ranges, enum fields (`theme`, `tafsirId`, `md`, `status`, `gameType`), and native map sizes (`lv`, `prog`, `days`, `ach`, `hf`, `mg`) are strictly bounded.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/users/{uid}`**: `auth = null` -> DENIED.
2. **Cross-user read on `/users/{otherUid}`**: `auth.uid = 'userA'`, `userId = 'userB'` -> DENIED.
3. **Collection list scrape on `/users` and `/friendCodes`**: `list /users` or `list /friendCodes` -> DENIED (`allow list: if false`).
4. **Unverified email write on `/userProgress/{uid}` or `/publicProfiles/{uid}`**: `auth.token.email_verified = false` -> DENIED.
5. **Identity spoofing (`uid` / `fromUid` mismatch)**: `userId = 'userA'`, `payload.uid = 'userB'` -> DENIED.
6. **Shadow field injection**: `payload` includes `isAdmin: true` or `email: 'leak@test.com'` on `/publicProfiles` -> DENIED via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
7. **Immutable `createdAt` or `friendCode` tampering on update**: `update` modifies `createdAt` or `friendCode` -> DENIED.
8. **Fake client timestamp**: `updatedAt` passed as client `Date` instead of `request.time` -> DENIED.
9. **Path ID poisoning**: `userId = '../../admin'` or invalid `friendCode` -> DENIED via `isValidId()` / `isValidFriendCode()`.
10. **Friend request self-add or orphan target**: `fromUid == toUid` or `toUid` missing in `/publicProfiles` -> DENIED.
11. **Sender self-accepting friend request**: `fromUid` tries to update `status` from `'pending'` to `'accepted'` -> DENIED (`request.auth.uid == existing().toUid` required).
12. **Negative/absurd stats or duel score tampering**: `stars = -50`, `coins = 999999999`, or host modifying `guestScore` on `/duels/{duelId}` -> DENIED.
