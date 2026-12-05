import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type QuerySnapshot,
} from 'firebase/firestore';
import type { PlayerState } from '../types/quran';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getCurrentStreak } from './progress';

export interface PublicProfile {
  uid: string;
  displayName: string;
  friendCode: string;
  char: number;
  bot: number;
  hat: number;
  stars: number;
  pd: number;
  hd: number;
  ok: number;
  streak: number;
  bc: number;
  showInLeaderboard: boolean;
}

export interface FriendRelation {
  requestId: string;
  fromUid: string;
  toUid: string;
  status: 'pending' | 'accepted';
  otherUid: string;
  direction: 'incoming' | 'outgoing' | 'accepted';
  profile: PublicProfile | null;
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(val)));
}

export function normalizeFriendCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function deriveFriendCode(uid: string, attempt = 0): string {
  let h1 = (0x811c9dc5 ^ attempt) >>> 0;
  let h2 = (0x9e3779b9 + attempt * 31) >>> 0;
  for (let i = 0; i < uid.length; i++) {
    const c = uid.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  const p1 = h1.toString(36).toUpperCase().padStart(3, '0').slice(-3);
  const p2 = h2.toString(36).toUpperCase().padStart(3, '0').slice(-3);
  return `FQ${p1}${p2}`;
}

export function buildSortedPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function toPublicProfile(data: Record<string, unknown>, uid: string): PublicProfile {
  return {
    uid,
    displayName: String(data.displayName || 'Sahabat Quran').slice(0, 24),
    friendCode: String(data.friendCode || deriveFriendCode(uid)),
    char: clampInt(data.char, 0, 20, 0),
    bot: clampInt(data.bot, 0, 20, 0),
    hat: clampInt(data.hat, 0, 20, 0),
    stars: clampInt(data.stars, 0, 100000000, 0),
    pd: clampInt(data.pd, 0, 2000, 0),
    hd: clampInt(data.hd, 0, 2000, 0),
    ok: clampInt(data.ok, 0, 10000000, 0),
    streak: clampInt(data.streak, 0, 100000, 0),
    bc: clampInt(data.bc, 0, 1000000, 0),
    showInLeaderboard: data.showInLeaderboard !== false,
  };
}

async function ensureFriendCodeDoc(code: string, uid: string): Promise<void> {
  const codePath = `friendCodes/${code}`;
  const codeRef = doc(db, 'friendCodes', code);
  try {
    const snap = await getDoc(codeRef);
    if (!snap.exists()) {
      await setDoc(codeRef, {
        code,
        uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, codePath);
  }
}

const syncProfileQueue = new Map<string, Promise<PublicProfile>>();

async function performSyncPublicProfile(
  user: User,
  state: PlayerState,
  showInLeaderboardOverride?: boolean,
): Promise<PublicProfile> {
  const path = `publicProfiles/${user.uid}`;
  const ref = doc(db, 'publicProfiles', user.uid);
  const displayName = (state.name.trim() || user.displayName?.trim() || 'Sahabat Quran').slice(0, 24);
  const baseStats = {
    displayName,
    char: clampInt(state.char, 0, 20, 0),
    bot: clampInt(state.bot, 0, 20, 0),
    hat: clampInt(state.hat, 0, 20, 0),
    stars: clampInt(state.stars, 0, 100000000, 0),
    pd: clampInt(state.pd, 0, 2000, 0),
    hd: clampInt(state.hd, 0, 2000, 0),
    ok: clampInt(state.ok, 0, 10000000, 0),
    streak: clampInt(getCurrentStreak(state), 0, 100000, 0),
    bc: clampInt(state.bc, 0, 1000000, 0),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const friendCode = String(existing.friendCode || deriveFriendCode(user.uid));
      const showInLeaderboard =
        typeof showInLeaderboardOverride === 'boolean'
          ? showInLeaderboardOverride
          : existing.showInLeaderboard !== false;

      await ensureFriendCodeDoc(friendCode, user.uid);
      await updateDoc(ref, {
        ...baseStats,
        showInLeaderboard,
        updatedAt: serverTimestamp(),
      });

      return {
        uid: user.uid,
        friendCode,
        showInLeaderboard,
        ...baseStats,
      };
    }

    let chosenCode = deriveFriendCode(user.uid, 0);
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = deriveFriendCode(user.uid, attempt);
      const codeSnap = await getDoc(doc(db, 'friendCodes', candidate));
      if (!codeSnap.exists() || codeSnap.data()?.uid === user.uid) {
        chosenCode = candidate;
        break;
      }
    }

    await ensureFriendCodeDoc(chosenCode, user.uid);
    const showInLeaderboard = showInLeaderboardOverride ?? true;
    await setDoc(ref, {
      uid: user.uid,
      friendCode: chosenCode,
      showInLeaderboard,
      ...baseStats,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      friendCode: chosenCode,
      showInLeaderboard,
      ...baseStats,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function syncPublicProfile(
  user: User,
  state: PlayerState,
  showInLeaderboardOverride?: boolean,
): Promise<PublicProfile> {
  const prev = syncProfileQueue.get(user.uid) ?? Promise.resolve(null as unknown as PublicProfile);
  const next = prev
    .catch(() => null)
    .then(() => performSyncPublicProfile(user, state, showInLeaderboardOverride));

  syncProfileQueue.set(user.uid, next);
  next.finally(() => {
    if (syncProfileQueue.get(user.uid) === next) {
      syncProfileQueue.delete(user.uid);
    }
  });
  return next;
}

export async function findUserByFriendCode(rawCode: string): Promise<PublicProfile | null> {
  const cleanCode = normalizeFriendCode(rawCode);
  if (cleanCode.length < 6 || cleanCode.length > 10) {
    return null;
  }

  const codePath = `friendCodes/${cleanCode}`;
  let targetUid: string | null = null;
  try {
    const codeSnap = await getDoc(doc(db, 'friendCodes', cleanCode));
    if (!codeSnap.exists()) return null;
    targetUid = String(codeSnap.data()?.uid ?? '');
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, codePath);
  }

  if (!targetUid) return null;

  const profilePath = `publicProfiles/${targetUid}`;
  try {
    const profSnap = await getDoc(doc(db, 'publicProfiles', targetUid));
    if (!profSnap.exists()) return null;
    return toPublicProfile(profSnap.data() as Record<string, unknown>, targetUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

export async function sendFriendRequest(
  myUid: string,
  targetUid: string,
): Promise<'sent' | 'accepted_mutual' | 'already_friends' | 'already_pending'> {
  if (myUid === targetUid) {
    throw new Error('Tidak dapat menambahkan akun sendiri.');
  }

  const requestId = buildSortedPairId(myUid, targetUid);
  const path = `friendRequests/${requestId}`;
  const ref = doc(db, 'friendRequests', requestId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      if (data.status === 'accepted') return 'already_friends';
      if (data.status === 'pending' && data.toUid === myUid) {
        await updateDoc(ref, {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        return 'accepted_mutual';
      }
      return 'already_pending';
    }

    await setDoc(ref, {
      fromUid: myUid,
      toUid: targetUid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'sent';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeOrDeclineFriend(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function resolveFriendProfiles(
  myUid: string,
  docs: Array<{ id: string; data: Record<string, unknown> }>,
): Promise<FriendRelation[]> {
  const seen = new Set<string>();
  const rawItems: Array<{
    requestId: string;
    fromUid: string;
    toUid: string;
    status: 'pending' | 'accepted';
    otherUid: string;
    direction: 'incoming' | 'outgoing' | 'accepted';
  }> = [];

  for (const d of docs) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    const data = d.data;
    const fromUid = String(data.fromUid ?? '');
    const toUid = String(data.toUid ?? '');
    const status = data.status === 'accepted' ? 'accepted' : 'pending';
    const otherUid = fromUid === myUid ? toUid : fromUid;
    if (!otherUid) continue;
    const direction: 'incoming' | 'outgoing' | 'accepted' =
      status === 'accepted' ? 'accepted' : toUid === myUid ? 'incoming' : 'outgoing';
    rawItems.push({ requestId: d.id, fromUid, toUid, status, otherUid, direction });
  }

  const profiles = await Promise.all(
    rawItems.map(async (item) => {
      try {
        const pSnap = await getDoc(doc(db, 'publicProfiles', item.otherUid));
        if (!pSnap.exists()) return null;
        return toPublicProfile(pSnap.data() as Record<string, unknown>, item.otherUid);
      } catch {
        return null;
      }
    }),
  );

  return rawItems.map((item, idx) => ({
    ...item,
    profile: profiles[idx],
  }));
}

export async function loadFriendsAndRequests(myUid: string): Promise<FriendRelation[]> {
  const path = 'friendRequests';
  try {
    const [sentSnap, receivedSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendRequests'), where('fromUid', '==', myUid), limit(50))),
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', myUid), limit(50))),
    ]);

    return resolveFriendProfiles(
      myUid,
      [...sentSnap.docs, ...receivedSnap.docs].map((d) => ({
        id: d.id,
        data: d.data() as Record<string, unknown>,
      })),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeFriendsAndRequests(
  myUid: string,
  onUpdate: (relations: FriendRelation[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  let sentDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
  let receivedDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
  let disposed = false;
  let seq = 0;

  const emit = async () => {
    const currentSeq = ++seq;
    try {
      const rels = await resolveFriendProfiles(myUid, [...sentDocs, ...receivedDocs]);
      if (!disposed && currentSeq === seq) {
        onUpdate(rels);
      }
    } catch (err) {
      if (!disposed) onError?.(err);
    }
  };

  const handleSnap =
    (target: 'sent' | 'received') => (snap: QuerySnapshot) => {
      const mapped = snap.docs.map((d) => ({
        id: d.id,
        data: d.data() as Record<string, unknown>,
      }));
      if (target === 'sent') sentDocs = mapped;
      else receivedDocs = mapped;
      void emit();
    };

  const handleErr = (err: unknown) => {
    console.error('Friend subscription error:', err);
    if (!disposed) onError?.(err);
  };

  const unsubSent = onSnapshot(
    query(collection(db, 'friendRequests'), where('fromUid', '==', myUid), limit(50)),
    handleSnap('sent'),
    handleErr,
  );
  const unsubRecv = onSnapshot(
    query(collection(db, 'friendRequests'), where('toUid', '==', myUid), limit(50)),
    handleSnap('received'),
    handleErr,
  );

  return () => {
    disposed = true;
    unsubSent();
    unsubRecv();
  };
}

export async function loadGlobalLeaderboard(): Promise<PublicProfile[]> {
  const path = 'publicProfiles';
  try {
    const snap = await getDocs(
      query(collection(db, 'publicProfiles'), where('showInLeaderboard', '==', true), limit(30)),
    );
    return snap.docs.map((d) => toPublicProfile(d.data() as Record<string, unknown>, d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeGlobalLeaderboard(
  onUpdate: (profiles: PublicProfile[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'publicProfiles'),
    where('showInLeaderboard', '==', true),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => toPublicProfile(d.data() as Record<string, unknown>, d.id)));
    },
    (err) => {
      console.error('Leaderboard subscription error:', err);
      onError?.(err);
    },
  );
}
