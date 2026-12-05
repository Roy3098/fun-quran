import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface AvatarCharacterDef {
  id: number;
  label: string;
}

export const AVATAR_CHARACTERS: AvatarCharacterDef[] = [
  { id: 0, label: 'Robot' },
  { id: 1, label: 'Kucing' },
  { id: 2, label: 'Burung Hantu' },
  { id: 3, label: 'Panda' },
  { id: 4, label: 'Singa' },
  { id: 5, label: 'Kelinci' },
  { id: 6, label: 'Rubah' },
  { id: 7, label: 'Astronot' },
  { id: 8, label: 'Koala' },
  { id: 9, label: 'Santri' },
];

export const MAX_AVATAR_PHOTO_LENGTH = 16000;

const GUEST_PHOTO_KEY = 'funquran_avatar_photo_guest';

export function getLocalAvatarStorageKey(uid?: string | null): string {
  return uid ? `funquran_avatar_photo_${uid}` : GUEST_PHOTO_KEY;
}

export function sanitizeAvatarPhotoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_PHOTO_LENGTH) return '';
  if (/^https:\/\/[^\s]+$/.test(trimmed) && trimmed.length <= 2048) {
    return trimmed;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function loadLocalAvatarPhoto(uid?: string | null): string {
  try {
    const raw = localStorage.getItem(getLocalAvatarStorageKey(uid));
    return sanitizeAvatarPhotoUrl(raw);
  } catch {
    return '';
  }
}

export function saveLocalAvatarPhoto(photoUrl: string, uid?: string | null): void {
  const clean = sanitizeAvatarPhotoUrl(photoUrl);
  try {
    const key = getLocalAvatarStorageKey(uid);
    if (clean) {
      localStorage.setItem(key, clean);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}

const avatarMemoryCache = new Map<string, string>();
const fetchedFromCloudUids = new Set<string>();
const pendingCloudFetches = new Map<string, Promise<string>>();
const avatarListeners = new Map<string, Set<(url: string) => void>>();

function getCacheKey(uid?: string | null): string {
  return uid ? uid : 'guest';
}

function notifyAvatarListeners(uid: string | null | undefined, url: string) {
  const key = getCacheKey(uid);
  avatarMemoryCache.set(key, url);
  const subs = avatarListeners.get(key);
  if (subs) {
    subs.forEach((cb) => cb(url));
  }
}

export function clearAvatarCacheForUid(uid?: string | null): void {
  const key = getCacheKey(uid);
  avatarMemoryCache.delete(key);
  fetchedFromCloudUids.delete(key);
  pendingCloudFetches.delete(key);
}

export function setLocalPreviewAvatarPhoto(photoUrl: string, uid?: string | null): string {
  const clean = sanitizeAvatarPhotoUrl(photoUrl);
  saveLocalAvatarPhoto(clean, uid);
  notifyAvatarListeners(uid, clean);
  return clean;
}

export async function loadCloudAvatarPhoto(uid: string): Promise<string> {
  if (!uid || uid === 'guest') {
    const local = loadLocalAvatarPhoto(null);
    avatarMemoryCache.set('guest', local);
    return local;
  }

  if (fetchedFromCloudUids.has(uid) && avatarMemoryCache.has(uid)) {
    return avatarMemoryCache.get(uid) ?? '';
  }

  const existingPending = pendingCloudFetches.get(uid);
  if (existingPending) return existingPending;

  const task = (async () => {
    const path = `userAvatars/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'userAvatars', uid));
      const url = snap.exists() ? sanitizeAvatarPhotoUrl(snap.data()?.photoUrl) : '';
      fetchedFromCloudUids.add(uid);
      if (auth.currentUser?.uid === uid) {
        saveLocalAvatarPhoto(url, uid);
      }
      notifyAvatarListeners(uid, url);
      return url;
    } catch {
      const fallback = auth.currentUser?.uid === uid ? loadLocalAvatarPhoto(uid) : '';
      return fallback;
    } finally {
      pendingCloudFetches.delete(uid);
    }
  })();

  pendingCloudFetches.set(uid, task);
  return task;
}

export async function saveUserAvatarPhoto(
  user: User | null,
  rawPhotoUrl: string,
): Promise<string> {
  const clean = sanitizeAvatarPhotoUrl(rawPhotoUrl);
  const uid = user?.uid ?? null;

  saveLocalAvatarPhoto(clean, uid);
  if (uid) {
    fetchedFromCloudUids.add(uid);
  }
  notifyAvatarListeners(uid, clean);

  if (!user || !user.emailVerified) {
    return clean;
  }

  const path = `userAvatars/${user.uid}`;
  const ref = doc(db, 'userAvatars', user.uid);
  try {
    if (!clean) {
      await deleteDoc(ref);
      return '';
    }
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        photoUrl: clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        photoUrl: clean,
        updatedAt: serverTimestamp(),
      });
    }
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function migrateGuestAvatarIfNeeded(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const guestPhoto = loadLocalAvatarPhoto(null);
  if (!guestPhoto) return;

  const existingCloud = await loadCloudAvatarPhoto(user.uid);
  if (!existingCloud) {
    await saveUserAvatarPhoto(user, guestPhoto).catch(() => {});
  }
  saveLocalAvatarPhoto('', null);
  notifyAvatarListeners(null, '');
}

export function useAvatarPhoto(uid?: string | null, explicitPhotoUrl?: string | null): string {
  const safeExplicit = sanitizeAvatarPhotoUrl(explicitPhotoUrl);
  const cacheKey = uid ? uid : null;

  const [photo, setPhoto] = useState<string>(() => {
    if (safeExplicit) return safeExplicit;
    if (!cacheKey) return '';
    if (avatarMemoryCache.has(cacheKey)) {
      return avatarMemoryCache.get(cacheKey) ?? '';
    }
    if (cacheKey === 'guest' || auth.currentUser?.uid === cacheKey) {
      return loadLocalAvatarPhoto(cacheKey === 'guest' ? null : cacheKey);
    }
    return '';
  });

  useEffect(() => {
    if (safeExplicit) {
      setPhoto(safeExplicit);
      return;
    }
    if (!cacheKey) {
      setPhoto('');
      return;
    }

    const initial =
      avatarMemoryCache.get(cacheKey) ??
      (cacheKey === 'guest' || auth.currentUser?.uid === cacheKey
        ? loadLocalAvatarPhoto(cacheKey === 'guest' ? null : cacheKey)
        : '');
    setPhoto(initial);

    let set = avatarListeners.get(cacheKey);
    if (!set) {
      set = new Set();
      avatarListeners.set(cacheKey, set);
    }
    const listener = (url: string) => setPhoto(url);
    set.add(listener);

    if (
      cacheKey !== 'guest' &&
      auth.currentUser?.emailVerified &&
      !fetchedFromCloudUids.has(cacheKey)
    ) {
      void loadCloudAvatarPhoto(cacheKey);
    }

    return () => {
      const curSet = avatarListeners.get(cacheKey);
      if (curSet) {
        curSet.delete(listener);
        if (curSet.size === 0) avatarListeners.delete(cacheKey);
      }
    };
  }, [cacheKey, safeExplicit]);

  return safeExplicit || photo;
}

export async function compressProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ukuran file terlalu besar (maksimal 15 MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca gambar.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak dapat diproses browser ini.'));
    image.src = dataUrl;
  });

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  const attempts: Array<{ px: number; mime: string; quality: number }> = [
    { px: 104, mime: 'image/webp', quality: 0.78 },
    { px: 96, mime: 'image/webp', quality: 0.65 },
    { px: 96, mime: 'image/jpeg', quality: 0.72 },
    { px: 80, mime: 'image/webp', quality: 0.52 },
    { px: 80, mime: 'image/jpeg', quality: 0.56 },
    { px: 64, mime: 'image/jpeg', quality: 0.5 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan foto.');
  }

  for (const step of attempts) {
    canvas.width = step.px;
    canvas.height = step.px;
    ctx.clearRect(0, 0, step.px, step.px);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, step.px, step.px);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, step.px, step.px);

    const out = canvas.toDataURL(step.mime, step.quality);
    const sanitized = sanitizeAvatarPhotoUrl(out);
    if (sanitized && sanitized.length <= 14500) {
      return sanitized;
    }
  }

  throw new Error('Ukuran foto terlalu rumit untuk dikompres. Coba foto lain yang lebih sederhana.');
}
