import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { PlayerState } from '../types/quran';
import { DEFAULT_QARI_CODE } from './audio';
import { createFreshState } from './progress';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function formatFirestoreErrorMessage(
  err: unknown,
  fallback = 'Terjadi kendala koneksi ke database. Coba beberapa saat lagi.',
): string {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  let inner = rawMessage;
  let errPath: string | null = null;
  let infoVerified: boolean | null = null;
  let infoHasUser: boolean | null = null;

  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: unknown;
        path?: unknown;
        authInfo?: { userId?: unknown; emailVerified?: unknown };
      };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        inner = parsed.error;
      }
      if (typeof parsed.path === 'string') {
        errPath = parsed.path;
      }
      if (parsed.authInfo) {
        infoHasUser = Boolean(parsed.authInfo.userId);
        if (typeof parsed.authInfo.emailVerified === 'boolean') {
          infoVerified = parsed.authInfo.emailVerified;
        }
      }
    } catch {
      // Keep original message
    }
  }

  const lower = inner.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('permission_denied') || lower.includes('missing or insufficient permissions')) {
    const hasUser = infoHasUser ?? Boolean(auth.currentUser?.uid);
    const isVerified = infoVerified ?? Boolean(auth.currentUser?.emailVerified);
    if (!hasUser || !isVerified) {
      return 'Akses database ditolak. Pastikan akun sudah masuk & email terverifikasi (atau gunakan Masuk dengan Google).';
    }
    if (errPath?.startsWith('duels')) {
      return 'Ruang duel tidak dapat diakses (mungkin sudah terisi pemain lain, selesai, atau dibatalkan). Coba buat ruang baru atau muat ulang.';
    }
    if (errPath?.startsWith('friendRequests') || errPath?.startsWith('publicProfiles')) {
      return 'Data pertemanan tidak dapat diakses atau statusnya baru saja berubah. Coba muat ulang halaman.';
    }
    return fallback || 'Terjadi penolakan akses pada data ini. Coba muat ulang lalu ulangi lagi.';
  }
  if (lower.includes('unauthenticated') || lower.includes('auth/')) {
    return 'Sesi akun berakhir. Silakan masuk ulang di menu Profil.';
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('the client is offline') ||
    lower.includes('network') ||
    lower.includes('deadline-exceeded')
  ) {
    return 'Koneksi ke database terganggu atau sedang offline. Periksa jaringan lalu coba lagi.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Akses database sedang padat. Tunggu sebentar lalu coba lagi.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'Data atau ruang tidak ditemukan di database.';
  }

  if (err instanceof Error && !rawMessage.trim().startsWith('{') && rawMessage.trim()) {
    return rawMessage;
  }
  return fallback;
}

export function subscribeAuthState(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = name.trim().slice(0, 24);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Verification email can be resent later from Profile
  }
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Tidak ada akun aktif.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export function getFirebaseAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const combined = `${code} ${msg}`;

  if (combined.includes('popup-closed-by-user')) {
    return 'Jendela login Google ditutup sebelum selesai.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Popup diblokir browser. Izinkan popup lalu coba lagi.';
  }
  if (combined.includes('email-already-in-use')) {
    return 'Email ini sudah terdaftar. Silakan pilih tab Masuk.';
  }
  if (combined.includes('invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (combined.includes('weak-password')) {
    return 'Kata sandi minimal 6 karakter.';
  }
  if (
    combined.includes('invalid-credential') ||
    combined.includes('wrong-password') ||
    combined.includes('user-not-found')
  ) {
    return 'Email atau kata sandi salah. Periksa kembali lalu coba lagi.';
  }
  if (combined.includes('too-many-requests')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  }
  if (combined.includes('unauthorized-domain')) {
    return 'Domain aplikasi belum diizinkan di pengaturan Firebase Authentication.';
  }
  if (combined.includes('account-exists-with-different-credential')) {
    return 'Email ini sudah terdaftar dengan metode login lain. Gunakan metode sebelumnya.';
  }
  if (combined.includes('user-disabled')) {
    return 'Akun ini sedang dinonaktifkan.';
  }
  if (combined.includes('operation-not-allowed')) {
    return 'Metode login ini belum diaktifkan di Firebase Console.';
  }
  if (combined.includes('network-request-failed')) {
    return 'Koneksi internet bermasalah. Periksa jaringan dan coba lagi.';
  }
  return 'Terjadi kendala saat memproses akun. Coba beberapa saat lagi.';
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(val)));
}

function limitMap<T>(obj: Record<string, T> | undefined, maxKeys: number): Record<string, T> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const entries = Object.entries(obj)
    .filter(([, value]) => value !== undefined && value !== null)
    .slice(0, maxKeys);
  return Object.fromEntries(entries);
}

function sanitizeWrongAyahList(list: unknown): string[] | undefined {
  if (!Array.isArray(list)) return undefined;
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 16);
    if (!/^(?:\d{1,3}:\d{1,3}|w:\d{1,5})$/.test(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= 80) break;
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeProgMap(obj: PlayerState['prog'] | undefined): PlayerState['prog'] {
  if (!obj || typeof obj !== 'object') return {};
  const entries = Object.entries(obj)
    .filter(([, value]) => value && typeof value === 'object')
    .slice(0, 4000)
    .map(([key, value]) => {
      const cleanW = sanitizeWrongAyahList(value.w);
      const item: PlayerState['prog'][string] = {
        p: clampInt(value.p, 0, 10000, 0),
        h: clampInt(value.h, 0, 10, 5),
        st: clampInt(value.st, 0, 1000000, 0),
        mis: clampInt(value.mis, 0, 10000, 0),
        cb: clampInt(value.cb, 0, 10000, 0),
      };
      if (value.done === 1) item.done = 1;
      if (cleanW) item.w = cleanW;
      return [key, item] as const;
    });
  return Object.fromEntries(entries);
}

function sanitizeHfMap(obj: PlayerState['hf'] | undefined): Record<string, unknown> {
  if (!obj || typeof obj !== 'object') return {};
  const entries = Object.entries(obj)
    .filter(([, value]) => value && typeof value === 'object')
    .slice(0, 1000)
    .map(([key, value]) => {
      const cleanW = sanitizeWrongAyahList(value.w);
      const item: { s: 1 | 2; r: number; d: string; w?: string[] } = {
        s: value.s === 2 ? 2 : 1,
        r: clampInt(value.r, 0, 100000, 0),
        d: String(value.d ?? '').slice(0, 16),
      };
      if (cleanW) item.w = cleanW;
      return [key, item] as const;
    });
  return Object.fromEntries(entries);
}

const VALID_TAFSIRS = new Set(['ibnu_katsir', 'jalalain', 'saadi', 'al_mukhtasar']);

export function sanitizeProgressForFirestore(state: PlayerState, uid: string) {
  const validTafsir = VALID_TAFSIRS.has(state.tafsirId) ? state.tafsirId : 'ibnu_katsir';
  return {
    uid,
    name: String(state.name ?? '').slice(0, 24),
    char: clampInt(state.char, 0, 20, 0),
    bot: clampInt(state.bot, 0, 20, 0),
    hat: clampInt(state.hat, 0, 20, 0),
    coins: clampInt(state.coins, 0, 10000000, 0),
    snd: state.snd ? 1 : 0,
    theme: state.theme === 'dark' ? 'dark' : 'light',
    qari: (typeof state.qari === 'string' && state.qari.trim() ? state.qari.trim() : DEFAULT_QARI_CODE).slice(0, 40),
    tafsirId: validTafsir,
    md: state.md === 't' ? 't' : 'a',
    ll: state.ll === 1 || state.ll === 2 || state.ll === 3 ? state.ll : 2,
    lv: limitMap(state.lv, 4000),
    prog: sanitizeProgMap(state.prog),
    ok: clampInt(state.ok, 0, 10000000, 0),
    bad: clampInt(state.bad, 0, 10000000, 0),
    ms: clampInt(state.ms, 0, 100000000000, 0),
    bc: clampInt(state.bc, 0, 1000000, 0),
    stars: clampInt(state.stars, 0, 100000000, 0),
    days: limitMap(state.days, 60),
    streak: clampInt(state.streak, 0, 100000, 0),
    bs: clampInt(state.bs, 0, 100000, 0),
    last: String(state.last ?? '').slice(0, 16),
    ach: limitMap(state.ach, 100),
    pd: clampInt(state.pd, 0, 2000, 0),
    jd: clampInt(state.jd, 0, 30, 0),
    sd: clampInt(state.sd, 0, 114, 0),
    p3: clampInt(state.p3, 0, 2000, 0),
    nt: clampInt(state.nt, 0, 2000, 0),
    n2: clampInt(state.n2, 0, 4000, 0),
    cp: clampInt(state.cp, 0, 300000, 0),
    hf: sanitizeHfMap(state.hf),
    hd: clampInt(state.hd, 0, 2000, 0),
    hr: clampInt(state.hr, 0, 1000000, 0),
    hcp: clampInt(state.hcp, 0, 300000, 0),
    mg: limitMap(state.mg, 50),
  };
}

export async function syncUserAccount(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName ?? '').slice(0, 60);
  const email = (user.email?.trim() || `${user.uid}@user.local`).slice(0, 120);
  const photoUrl = user.photoURL ? user.photoURL.slice(0, 500) : undefined;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        ...(photoUrl ? { photoUrl } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        ...(photoUrl ? { photoUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudProgressResult {
  state: PlayerState;
  isNewUser: boolean;
}

function cloudDataToPlayerState(cloud: Record<string, unknown>): PlayerState {
  const fresh = createFreshState();
  return {
    ...fresh,
    name: typeof cloud.name === 'string' ? cloud.name : fresh.name,
    char: typeof cloud.char === 'number' ? cloud.char : fresh.char,
    bot: typeof cloud.bot === 'number' ? cloud.bot : fresh.bot,
    hat: typeof cloud.hat === 'number' ? cloud.hat : fresh.hat,
    coins: typeof cloud.coins === 'number' ? cloud.coins : fresh.coins,
    snd: typeof cloud.snd === 'number' ? cloud.snd : fresh.snd,
    theme: cloud.theme === 'dark' ? 'dark' : 'light',
    qari: typeof cloud.qari === 'string' && cloud.qari ? cloud.qari : fresh.qari,
    tafsirId: VALID_TAFSIRS.has(String(cloud.tafsirId))
      ? (cloud.tafsirId as PlayerState['tafsirId'])
      : 'ibnu_katsir',
    md: cloud.md === 't' ? 't' : 'a',
    ll: cloud.ll === 1 || cloud.ll === 2 || cloud.ll === 3 ? cloud.ll : 2,
    lv: { ...((cloud.lv as PlayerState['lv']) ?? {}) },
    prog: { ...((cloud.prog as PlayerState['prog']) ?? {}) },
    ok: typeof cloud.ok === 'number' ? cloud.ok : fresh.ok,
    bad: typeof cloud.bad === 'number' ? cloud.bad : fresh.bad,
    ms: typeof cloud.ms === 'number' ? cloud.ms : fresh.ms,
    bc: typeof cloud.bc === 'number' ? cloud.bc : fresh.bc,
    stars: typeof cloud.stars === 'number' ? cloud.stars : fresh.stars,
    days: { ...((cloud.days as PlayerState['days']) ?? {}) },
    streak: typeof cloud.streak === 'number' ? cloud.streak : fresh.streak,
    bs: typeof cloud.bs === 'number' ? cloud.bs : fresh.bs,
    last: typeof cloud.last === 'string' ? cloud.last : fresh.last,
    ach: { ...((cloud.ach as PlayerState['ach']) ?? {}) },
    pd: typeof cloud.pd === 'number' ? cloud.pd : fresh.pd,
    jd: typeof cloud.jd === 'number' ? cloud.jd : fresh.jd,
    sd: typeof cloud.sd === 'number' ? cloud.sd : fresh.sd,
    p3: typeof cloud.p3 === 'number' ? cloud.p3 : fresh.p3,
    nt: typeof cloud.nt === 'number' ? cloud.nt : fresh.nt,
    n2: typeof cloud.n2 === 'number' ? cloud.n2 : fresh.n2,
    cp: typeof cloud.cp === 'number' ? cloud.cp : fresh.cp,
    hf: { ...((cloud.hf as PlayerState['hf']) ?? {}) },
    hd: typeof cloud.hd === 'number' ? cloud.hd : fresh.hd,
    hr: typeof cloud.hr === 'number' ? cloud.hr : fresh.hr,
    hcp: typeof cloud.hcp === 'number' ? cloud.hcp : fresh.hcp,
    mg: { ...((cloud.mg as PlayerState['mg']) ?? {}) },
  };
}

const knownExistingProgressUids = new Set<string>();

export async function loadCloudProgress(
  user: User,
  localFallback: PlayerState,
): Promise<CloudProgressResult> {
  const path = `userProgress/${user.uid}`;
  const ref = doc(db, 'userProgress', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initialName = localFallback.name || (user.displayName?.split(' ')[0] ?? '').slice(0, 14);
      const seeded: PlayerState = {
        ...createFreshState(),
        ...localFallback,
        name: initialName,
      };
      await setDoc(ref, {
        ...sanitizeProgressForFirestore(seeded, user.uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingProgressUids.add(user.uid);
      return { state: seeded, isNewUser: true };
    }

    knownExistingProgressUids.add(user.uid);
    const cloud = snap.data() as Record<string, unknown>;
    return { state: cloudDataToPlayerState(cloud), isNewUser: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeCloudProgress(
  user: User,
  onUpdate: (state: PlayerState) => void,
): () => void {
  const path = `userProgress/${user.uid}`;
  const ref = doc(db, 'userProgress', user.uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      knownExistingProgressUids.add(user.uid);
      if (snap.metadata.hasPendingWrites) return;
      onUpdate(cloudDataToPlayerState(snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (auth.currentUser?.uid === user.uid) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    },
  );
}

export async function saveCloudProgress(user: User, state: PlayerState): Promise<void> {
  const path = `userProgress/${user.uid}`;
  const ref = doc(db, 'userProgress', user.uid);
  const sanitized = sanitizeProgressForFirestore(state, user.uid);
  const { uid: _uid, ...mutableFields } = sanitized;

  try {
    if (knownExistingProgressUids.has(user.uid)) {
      try {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code !== 'not-found' && !msg.includes('No document to update')) {
          throw err;
        }
        knownExistingProgressUids.delete(user.uid);
      }
    }

    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
    knownExistingProgressUids.add(user.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
