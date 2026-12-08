import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type QuerySnapshot,
  type Timestamp,
} from 'firebase/firestore';
import type { PlayerState } from '../types/quran';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { isMiniGameId, type MiniGameId } from './quiz';

export type DuelStatus = 'waiting' | 'playing' | 'finished' | 'cancelled';

export interface DuelRoom {
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostChar: number;
  hostBot: number;
  hostHat: number;
  guestUid: string;
  guestName: string;
  guestChar: number;
  guestBot: number;
  guestHat: number;
  invitedUid: string;
  status: DuelStatus;
  gameType: MiniGameId;
  scope: string;
  seed: number;
  totalRounds: number;
  hostScore: number;
  hostCorrect: number;
  hostProgress: number;
  hostFinished: boolean;
  guestScore: number;
  guestCorrect: number;
  guestProgress: number;
  guestFinished: boolean;
  updatedAtMs: number;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(val)));
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function generateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return `DQ${suffix}`;
}

function toSafeDisplayName(user: User, player: PlayerState): string {
  const raw = player.name.trim() || user.displayName?.trim() || 'Sahabat Quran';
  return raw.slice(0, 24);
}

function toTimestampMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts) {
    try {
      return (ts as Timestamp).toMillis();
    } catch {
      return Date.now();
    }
  }
  return Date.now();
}

function toDuelRoom(data: Record<string, unknown>, id: string): DuelRoom {
  const gameTypeRaw = data.gameType;
  const gameType: MiniGameId = isMiniGameId(gameTypeRaw) ? gameTypeRaw : 'lanjut';
  const statusRaw = String(data.status ?? 'waiting');
  const status: DuelStatus =
    statusRaw === 'playing' || statusRaw === 'finished' || statusRaw === 'cancelled'
      ? statusRaw
      : 'waiting';
  const totalRounds = clampInt(data.totalRounds, 5, 10, 8);

  return {
    roomCode: String(data.roomCode || id),
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName || 'Pemain 1').slice(0, 24),
    hostChar: clampInt(data.hostChar, 0, 20, 0),
    hostBot: clampInt(data.hostBot, 0, 20, 0),
    hostHat: clampInt(data.hostHat, 0, 20, 0),
    guestUid: String(data.guestUid ?? ''),
    guestName: String(data.guestName ?? '').slice(0, 24),
    guestChar: clampInt(data.guestChar, 0, 20, 0),
    guestBot: clampInt(data.guestBot, 0, 20, 0),
    guestHat: clampInt(data.guestHat, 0, 20, 0),
    invitedUid: String(data.invitedUid ?? ''),
    status,
    gameType,
    scope: String(data.scope || 'juz30').slice(0, 24),
    seed: clampInt(data.seed, 1, 999999999, 12345),
    totalRounds,
    hostScore: clampInt(data.hostScore, 0, 100000, 0),
    hostCorrect: clampInt(data.hostCorrect, 0, totalRounds, 0),
    hostProgress: clampInt(data.hostProgress, 0, totalRounds, 0),
    hostFinished: Boolean(data.hostFinished),
    guestScore: clampInt(data.guestScore, 0, 100000, 0),
    guestCorrect: clampInt(data.guestCorrect, 0, totalRounds, 0),
    guestProgress: clampInt(data.guestProgress, 0, totalRounds, 0),
    guestFinished: Boolean(data.guestFinished),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export const DUEL_STALE_MS = 2 * 60 * 60 * 1000;

export function isDuelParticipantFinished(room: DuelRoom, uid: string): boolean {
  if (!uid) return false;
  if (room.hostUid === uid) {
    return room.hostFinished || room.hostProgress >= room.totalRounds;
  }
  if (room.guestUid === uid) {
    return room.guestFinished || room.guestProgress >= room.totalRounds;
  }
  return false;
}

export function isDuelRoomCompleted(room: DuelRoom): boolean {
  if (room.status === 'finished') return true;
  const hostDone = room.hostFinished || room.hostProgress >= room.totalRounds;
  const guestDone = room.guestFinished || room.guestProgress >= room.totalRounds;
  return Boolean(room.guestUid && hostDone && guestDone);
}

export function isIncomingDuelInvite(
  room: DuelRoom,
  uid: string,
  nowMs = Date.now(),
): boolean {
  return (
    room.status === 'waiting' &&
    room.guestUid === '' &&
    room.hostUid !== uid &&
    (room.invitedUid === uid || room.invitedUid === '') &&
    nowMs - room.updatedAtMs <= DUEL_STALE_MS
  );
}

export function isDirectDuelInvite(
  room: DuelRoom,
  uid: string,
  nowMs = Date.now(),
): boolean {
  return (
    room.status === 'waiting' &&
    room.guestUid === '' &&
    room.hostUid !== uid &&
    room.invitedUid === uid &&
    nowMs - room.updatedAtMs <= DUEL_STALE_MS
  );
}

export function isActiveDuelRoomForUser(
  room: DuelRoom,
  uid: string,
  nowMs = Date.now(),
): boolean {
  if (!uid || room.status === 'cancelled' || isDuelRoomCompleted(room)) {
    return false;
  }
  if (nowMs - room.updatedAtMs > DUEL_STALE_MS) {
    return false;
  }
  if (room.status === 'waiting') {
    return room.hostUid === uid && room.guestUid === '';
  }
  if (room.status === 'playing') {
    if (room.hostUid !== uid && room.guestUid !== uid) return false;
    return !isDuelParticipantFinished(room, uid);
  }
  return false;
}

export async function createDuelRoom(params: {
  user: User;
  player: PlayerState;
  gameType: MiniGameId;
  scope: string;
  totalRounds?: number;
  seed?: number;
  invitedUid?: string;
}): Promise<DuelRoom> {
  const { user, player, gameType, scope, totalRounds = 8, invitedUid = '' } = params;
  const hostName = toSafeDisplayName(user, player);
  const cleanRounds = clampInt(totalRounds, 5, 10, 8);
  const cleanScope = (scope.trim() || 'juz30').slice(0, 24);
  const seed = clampInt(
    params.seed,
    1,
    999999999,
    Math.floor(1 + Math.random() * 999999990),
  );

  const cleanInvitedUid = invitedUid && invitedUid !== user.uid ? invitedUid.trim() : '';
  if (cleanInvitedUid) {
    try {
      const invitedSnap = await getDoc(doc(db, 'publicProfiles', cleanInvitedUid));
      if (!invitedSnap.exists()) {
        throw new Error(
          'Profil teman belum tersinkronisasi di database. Minta temanmu membuka tab Profil/Teman terlebih dahulu atau buat ruang terbuka.',
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('belum tersinkronisasi')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.GET, `publicProfiles/${cleanInvitedUid}`);
    }
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const roomCode = generateRoomCode();
    const path = `duels/${roomCode}`;
    const ref = doc(db, 'duels', roomCode);
    try {
      let exists = false;
      try {
        const existing = await getDoc(ref);
        exists = existing.exists();
      } catch (readErr) {
        const code =
          typeof readErr === 'object' && readErr !== null && 'code' in readErr
            ? String((readErr as { code?: unknown }).code)
            : '';
        const msg = readErr instanceof Error ? readErr.message : String(readErr ?? '');
        // Collision with another user's private/active room rejects getDoc; try another random code
        if (
          code.includes('permission-denied') ||
          msg.toLowerCase().includes('permission')
        ) {
          continue;
        }
        throw readErr;
      }
      if (exists) continue;

      const payload = {
        roomCode,
        hostUid: user.uid,
        hostName,
        hostChar: clampInt(player.char, 0, 20, 0),
        hostBot: clampInt(player.bot, 0, 20, 0),
        hostHat: clampInt(player.hat, 0, 20, 0),
        guestUid: '',
        guestName: '',
        guestChar: 0,
        guestBot: 0,
        guestHat: 0,
        invitedUid: cleanInvitedUid,
        status: 'waiting' as const,
        gameType,
        scope: cleanScope,
        seed,
        totalRounds: cleanRounds,
        hostScore: 0,
        hostCorrect: 0,
        hostProgress: 0,
        hostFinished: false,
        guestScore: 0,
        guestCorrect: 0,
        guestProgress: 0,
        guestFinished: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(ref, payload);
      return toDuelRoom(payload, roomCode);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  throw new Error('Gagal membuat kode ruang duel. Silakan coba lagi.');
}

export async function joinDuelRoom(params: {
  roomCode: string;
  user: User;
  player: PlayerState;
}): Promise<DuelRoom> {
  const cleanCode = normalizeRoomCode(params.roomCode);
  if (cleanCode.length < 6 || cleanCode.length > 8) {
    throw new Error('Kode ruang harus 6–8 karakter huruf/angka.');
  }

  const path = `duels/${cleanCode}`;
  const ref = doc(db, 'duels', cleanCode);
  const guestName = toSafeDisplayName(params.user, params.player);
  const guestChar = clampInt(params.player.char, 0, 20, 0);
  const guestBot = clampInt(params.player.bot, 0, 20, 0);
  const guestHat = clampInt(params.player.hat, 0, 20, 0);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`Ruang duel "${cleanCode}" tidak ditemukan.`);
      }
      const data = snap.data() as Record<string, unknown>;
      const room = toDuelRoom(data, cleanCode);

      if (room.hostUid === params.user.uid || room.guestUid === params.user.uid) {
        return room;
      }
      if (room.status !== 'waiting' || room.guestUid !== '') {
        throw new Error('Ruang duel ini sudah penuh atau sudah selesai.');
      }
      if (room.invitedUid && room.invitedUid !== params.user.uid) {
        throw new Error('Ruang duel ini khusus untuk teman yang diundang.');
      }

      tx.update(ref, {
        guestUid: params.user.uid,
        guestName,
        guestChar,
        guestBot,
        guestHat,
        status: 'playing',
        updatedAt: serverTimestamp(),
      });

      return {
        ...room,
        guestUid: params.user.uid,
        guestName,
        guestChar,
        guestBot,
        guestHat,
        status: 'playing',
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('sudah penuh') ||
        error.message.includes('khusus untuk teman'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelOrLeaveDuel(roomCode: string): Promise<void> {
  const cleanCode = normalizeRoomCode(roomCode);
  if (!cleanCode) return;
  const uid = auth.currentUser?.uid ?? '';
  if (!uid) return;
  const path = `duels/${cleanCode}`;
  const ref = doc(db, 'duels', cleanCode);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = toDuelRoom(snap.data() as Record<string, unknown>, cleanCode);
      if (room.status === 'finished' || room.status === 'cancelled') return;

      if (room.status === 'waiting') {
        const canCancelWaiting =
          room.hostUid === uid || (room.invitedUid !== '' && room.invitedUid === uid);
        if (!canCancelWaiting) return;
      } else if (room.status === 'playing') {
        const canForfeit = room.hostUid === uid || room.guestUid === uid;
        if (!canForfeit) return;
      }

      tx.update(ref, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDuelInvite(params: {
  roomCode: string;
  hostUid: string;
  invitedUid: string;
}): Promise<void> {
  const cleanCode = normalizeRoomCode(params.roomCode);
  if (!cleanCode) return;
  const path = `duels/${cleanCode}`;
  const ref = doc(db, 'duels', cleanCode);
  const nextInvitedUid =
    params.invitedUid && params.invitedUid !== params.hostUid ? params.invitedUid : '';

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Ruang duel tidak ditemukan.');
      }
      const room = toDuelRoom(snap.data() as Record<string, unknown>, cleanCode);
      if (room.status !== 'waiting' || room.guestUid !== '') {
        throw new Error('Undangan hanya dapat diubah saat ruang masih menunggu lawan.');
      }
      if (room.hostUid !== params.hostUid) {
        throw new Error('Hanya pembuat ruang yang dapat mengundang teman.');
      }
      tx.update(ref, {
        invitedUid: nextInvitedUid,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('menunggu lawan') ||
        error.message.includes('pembuat ruang'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitDuelProgress(params: {
  roomCode: string;
  uid: string;
  score: number;
  correct: number;
  progress: number;
  finished: boolean;
}): Promise<void> {
  const cleanCode = normalizeRoomCode(params.roomCode);
  const path = `duels/${cleanCode}`;
  const ref = doc(db, 'duels', cleanCode);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = toDuelRoom(snap.data() as Record<string, unknown>, cleanCode);
      if (room.status !== 'playing') return;

      const isHost = room.hostUid === params.uid;
      const isGuest = room.guestUid === params.uid;
      if (!isHost && !isGuest) return;

      const safeProgress = clampInt(params.progress, 0, room.totalRounds, 0);
      const safeScore = clampInt(params.score, 0, 100000, 0);
      const safeCorrect = clampInt(params.correct, 0, room.totalRounds, 0);

      if (isHost) {
        const nextScore = Math.max(room.hostScore, safeScore);
        const nextCorrect = Math.max(room.hostCorrect, safeCorrect);
        const nextProgress = Math.max(room.hostProgress, safeProgress);
        const nextFinished =
          room.hostFinished || params.finished || nextProgress >= room.totalRounds;
        const nextStatus: DuelStatus =
          nextFinished && room.guestFinished ? 'finished' : 'playing';

        tx.update(ref, {
          hostScore: nextScore,
          hostCorrect: nextCorrect,
          hostProgress: nextProgress,
          hostFinished: nextFinished,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        const nextScore = Math.max(room.guestScore, safeScore);
        const nextCorrect = Math.max(room.guestCorrect, safeCorrect);
        const nextProgress = Math.max(room.guestProgress, safeProgress);
        const nextFinished =
          room.guestFinished || params.finished || nextProgress >= room.totalRounds;
        const nextStatus: DuelStatus =
          nextFinished && room.hostFinished ? 'finished' : 'playing';

        tx.update(ref, {
          guestScore: nextScore,
          guestCorrect: nextCorrect,
          guestProgress: nextProgress,
          guestFinished: nextFinished,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeDuelRoom(
  roomCode: string,
  onUpdate: (room: DuelRoom | null) => void,
  onError?: (err: unknown) => void,
): () => void {
  const cleanCode = normalizeRoomCode(roomCode);
  if (!cleanCode) {
    onUpdate(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'duels', cleanCode),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(toDuelRoom(snap.data() as Record<string, unknown>, snap.id));
    },
    (err) => {
      console.error('Duel room subscription error:', err);
      onError?.(err);
    },
  );
}

export function subscribeMyDuels(
  myUid: string,
  onUpdate: (rooms: DuelRoom[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const buckets: Record<'host' | 'guest' | 'invited', Map<string, DuelRoom>> = {
    host: new Map(),
    guest: new Map(),
    invited: new Map(),
  };
  let disposed = false;

  const emit = () => {
    if (disposed) return;
    const merged = new Map<string, DuelRoom>();
    for (const bucket of [buckets.host, buckets.guest, buckets.invited]) {
      bucket.forEach((room, id) => merged.set(id, room));
    }
    const list = [...merged.values()].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onUpdate(list);
  };

  const handleSnap = (key: 'host' | 'guest' | 'invited') => (snap: QuerySnapshot) => {
    const next = new Map<string, DuelRoom>();
    snap.docs.forEach((d) => {
      next.set(d.id, toDuelRoom(d.data() as Record<string, unknown>, d.id));
    });
    buckets[key] = next;
    emit();
  };

  const handleErr = (err: unknown) => {
    console.error('My duels subscription error:', err);
    if (!disposed) onError?.(err);
  };

  const unsubHost = onSnapshot(
    query(collection(db, 'duels'), where('hostUid', '==', myUid), limit(20)),
    handleSnap('host'),
    handleErr,
  );
  const unsubGuest = onSnapshot(
    query(collection(db, 'duels'), where('guestUid', '==', myUid), limit(20)),
    handleSnap('guest'),
    handleErr,
  );
  const unsubInvited = onSnapshot(
    query(collection(db, 'duels'), where('invitedUid', '==', myUid), limit(20)),
    handleSnap('invited'),
    handleErr,
  );

  return () => {
    disposed = true;
    unsubHost();
    unsubGuest();
    unsubInvited();
  };
}
