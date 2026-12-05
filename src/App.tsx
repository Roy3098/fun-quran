import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AppIcon, type IconName } from './components/AppIcon';
import { DashboardView } from './components/DashboardView';
import { FloatingDuelInvite } from './components/FloatingDuelInvite';
import { FunQuranView } from './components/FunQuranView';
import {
  GuideModal,
  hasSeenGuidePage,
  markGuidePageSeen,
  saveGuideHiddenPreference,
  shouldShowGuideOnEntry,
  type GuidePageKey,
} from './components/GuideModal';
import { HifdzView } from './components/HifdzView';
import { LoginView } from './components/LoginView';
import { MiniGameView, type MiniGameScreen } from './components/MiniGameView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { ProfileView } from './components/ProfileView';
import { TopNav } from './components/TopNav';
import { playBeep } from './lib/audio';
import { migrateGuestAvatarIfNeeded, saveUserAvatarPhoto } from './lib/avatars';
import {
  cancelOrLeaveDuel,
  joinDuelRoom,
  subscribeMyDuels,
  type DuelRoom,
} from './lib/duels';
import {
  formatFirestoreErrorMessage,
  loadCloudProgress,
  refreshCurrentUser,
  registerWithEmail,
  resendVerificationEmail,
  saveCloudProgress,
  signInWithEmail,
  signInWithGooglePopup,
  signOutAccount,
  subscribeAuthState,
  subscribeCloudProgress,
  syncUserAccount,
} from './lib/firebase';
import { syncPublicProfile, type PublicProfile } from './lib/friends';
import { loadMushafIndex, type MushafIndex } from './lib/mushaf';
import {
  checkNewBadges,
  clearGuestPlayerState,
  clearLegacyPlayerStorage,
  createFreshState,
  hasAnyProgress,
  loadPlayerState,
  recalculateStats,
  savePlayerState,
  touchDailyActivity,
} from './lib/progress';
import type { NavTab, PlayerState } from './types/quran';

interface ToastState {
  text: string;
  icon?: IconName;
}

type ProfileSubTab = 'p' | 'f' | 's' | 'a';

interface AppNavSnapshot {
  tab: NavTab;
  funJuz: number | null;
  funSurah: number | null;
  funUnit: number | null;
  funScope: number;
  hifdzJuz: number | null;
  hifdzUnit: number | null;
  miniGame: MiniGameScreen | null;
  duelRoom: string | null;
  profSubTab: ProfileSubTab;
  guideOpen: boolean;
}

function snapshotsEqual(a: AppNavSnapshot, b: AppNavSnapshot): boolean {
  return (
    a.tab === b.tab &&
    a.funJuz === b.funJuz &&
    a.funSurah === b.funSurah &&
    a.funUnit === b.funUnit &&
    a.funScope === b.funScope &&
    a.hifdzJuz === b.hifdzJuz &&
    a.hifdzUnit === b.hifdzUnit &&
    a.miniGame === b.miniGame &&
    a.duelRoom === b.duelRoom &&
    a.profSubTab === b.profSubTab &&
    a.guideOpen === b.guideOpen
  );
}

const GUEST_STORAGE_KEY = 'ayatceria_guest';
const PROFILE_SETUP_PREFIX = 'funquran_profile_setup_';

function hasCompletedProfileSetup(uid: string): boolean {
  try {
    return localStorage.getItem(`${PROFILE_SETUP_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

function markProfileSetupDone(uid: string): void {
  try {
    localStorage.setItem(`${PROFILE_SETUP_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [mushafIndex, setMushafIndex] = useState<MushafIndex | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [player, setPlayer] = useState<PlayerState>(() =>
    guestMode ? loadPlayerState(null) : createFreshState(),
  );
  const [activeTab, setActiveTab] = useState<NavTab>('dash');
  const [funSelectedJuz, setFunSelectedJuz] = useState<number | null>(null);
  const [funSelectedSurah, setFunSelectedSurah] = useState<number | null>(null);
  const [activeFunUnitId, setActiveFunUnitId] = useState<number | null>(null);
  const [funSurahScope, setFunSurahScope] = useState<number>(0);
  const [hifdzSelectedJuz, setHifdzSelectedJuz] = useState<number | null>(null);
  const [activeHifdzUnitId, setActiveHifdzUnitId] = useState<number | null>(null);
  const [activeMiniGame, setActiveMiniGame] = useState<MiniGameScreen | null>(null);
  const [pendingFriendCode, setPendingFriendCode] = useState<string | null>(null);
  const [duelRoomCode, setDuelRoomCode] = useState<string | null>(null);
  const [activeDuelRoomCode, setActiveDuelRoomCode] = useState<string | null>(null);
  const [duelTargetFriend, setDuelTargetFriend] = useState<PublicProfile | null>(null);
  const [myDuels, setMyDuels] = useState<DuelRoom[]>([]);
  const [dismissedFloatingDuelCodes, setDismissedFloatingDuelCodes] = useState<
    Record<string, true>
  >({});
  const [floatingDuelBusyCode, setFloatingDuelBusyCode] = useState<string | null>(null);
  const [profSubTab, setProfSubTab] = useState<ProfileSubTab>('p');
  const [showGuide, setShowGuide] = useState(false);
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const addCode = params.get('add');
      const duelCode = params.get('duel');
      if (addCode) {
        setPendingFriendCode(addCode.trim().toUpperCase());
        setActiveTab('prof');
        setProfSubTab('f');
      } else if (duelCode) {
        const cleanDuel = duelCode.trim().toUpperCase();
        setDuelRoomCode(cleanDuel);
        setActiveDuelRoomCode(cleanDuel);
        setActiveTab('game');
        setActiveMiniGame('duel');
      }
      if (addCode || duelCode) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore invalid URL query params
    }
  }, []);

  const guidePageKey: GuidePageKey =
    activeTab === 'fun'
      ? activeFunUnitId !== null
        ? 'fun-play'
        : 'fun-home'
      : activeTab === 'hifdz'
        ? activeHifdzUnitId !== null
          ? 'hifdz-play'
          : 'hifdz-home'
        : activeTab === 'game'
          ? activeMiniGame !== null
            ? 'game-play'
            : 'game-home'
          : activeTab === 'prof'
            ? 'prof'
            : 'dash';

  const mushafIndexRef = useRef<MushafIndex | null>(null);
  mushafIndexRef.current = mushafIndex;
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const guestModeRef = useRef(guestMode);
  guestModeRef.current = guestMode;
  const guidePageKeyRef = useRef<GuidePageKey>(guidePageKey);
  guidePageKeyRef.current = guidePageKey;
  const activeUidRef = useRef<string | null>(null);
  const syncEpochRef = useRef(0);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const cloudRetryTimerRef = useRef<number | null>(null);
  const cloudUnsubRef = useRef<(() => void) | null>(null);
  const pendingCloudSaveRef = useRef<{ user: User; state: PlayerState } | null>(null);
  const isWritingCloudRef = useRef(false);
  const cloudSaveErrorShownRef = useRef(false);

  const showToast = useCallback((text: string, icon?: IconName) => {
    setToast({ text, icon });
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  const currentNavSnap: AppNavSnapshot = {
    tab: activeTab,
    funJuz: funSelectedJuz,
    funSurah: funSelectedSurah,
    funUnit: activeFunUnitId,
    funScope: funSurahScope,
    hifdzJuz: hifdzSelectedJuz,
    hifdzUnit: activeHifdzUnitId,
    miniGame: activeMiniGame,
    duelRoom: activeMiniGame === 'duel' ? activeDuelRoomCode : null,
    profSubTab,
    guideOpen: showGuide,
  };

  const navStackRef = useRef<Array<{ seq: number; snap: AppNavSnapshot }>>([]);
  const navStackIdxRef = useRef(0);
  const navSeqRef = useRef(0);
  const historyInitRef = useRef(false);
  const armedRootPushRef = useRef(false);
  const hasUserActivatedRef = useRef(false);
  const applyingPopRef = useRef(false);
  const pendingBackCountRef = useRef(0);
  const lastBackExitPromptRef = useRef(0);
  const showProfileSetupRef = useRef(false);
  showProfileSetupRef.current = showProfileSetup;
  const latestNavSnapRef = useRef<AppNavSnapshot>(currentNavSnap);
  latestNavSnapRef.current = currentNavSnap;

  const applyNavSnapshot = useCallback((snap: AppNavSnapshot) => {
    setActiveTab(snap.tab);
    setFunSelectedJuz(snap.funJuz);
    setFunSelectedSurah(snap.funSurah);
    setActiveFunUnitId(snap.funUnit);
    setFunSurahScope(snap.funScope);
    setHifdzSelectedJuz(snap.hifdzJuz);
    setActiveHifdzUnitId(snap.hifdzUnit);
    setActiveMiniGame(snap.miniGame);
    setActiveDuelRoomCode(snap.duelRoom);
    setProfSubTab(snap.profSubTab);
    setShowGuide(snap.guideOpen);
  }, []);

  const isAuthenticated = Boolean(authUser || guestMode);

  useEffect(() => {
    const onFirstActivate = () => {
      hasUserActivatedRef.current = true;
      if (historyInitRef.current && !armedRootPushRef.current) {
        const baseEntry = navStackRef.current[0];
        if (baseEntry) {
          armedRootPushRef.current = true;
          try {
            window.history.pushState({ funQuran: baseEntry }, '');
          } catch {
            // Ignore History API errors
          }
        }
      }
    };
    window.addEventListener('pointerdown', onFirstActivate, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstActivate, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstActivate, { capture: true });
      window.removeEventListener('keydown', onFirstActivate, { capture: true });
    };
  }, []);

  useEffect(() => {
    if (!authReady || !mushafIndex || !isAuthenticated) {
      historyInitRef.current = false;
      armedRootPushRef.current = false;
      navStackRef.current = [];
      navStackIdxRef.current = 0;
      pendingBackCountRef.current = 0;
      return;
    }

    const snap: AppNavSnapshot = {
      tab: activeTab,
      funJuz: funSelectedJuz,
      funSurah: funSelectedSurah,
      funUnit: activeFunUnitId,
      funScope: funSurahScope,
      hifdzJuz: hifdzSelectedJuz,
      hifdzUnit: activeHifdzUnitId,
      miniGame: activeMiniGame,
      duelRoom: activeMiniGame === 'duel' ? activeDuelRoomCode : null,
      profSubTab,
      guideOpen: showGuide,
    };

    if (!historyInitRef.current) {
      historyInitRef.current = true;
      const seq = ++navSeqRef.current;
      const initialEntry = { seq, snap };
      navStackRef.current = [initialEntry];
      navStackIdxRef.current = 0;
      try {
        window.history.replaceState({ funQuranRoot: true }, '');
        if (hasUserActivatedRef.current) {
          armedRootPushRef.current = true;
          window.history.pushState({ funQuran: initialEntry }, '');
        }
      } catch {
        // Ignore History API errors
      }
      return;
    }

    if (applyingPopRef.current) {
      applyingPopRef.current = false;
      return;
    }

    if (!armedRootPushRef.current) {
      if (!hasUserActivatedRef.current) {
        return;
      }
      const baseEntry = navStackRef.current[0];
      if (baseEntry) {
        armedRootPushRef.current = true;
        try {
          window.history.pushState({ funQuran: baseEntry }, '');
        } catch {
          // Ignore History API errors
        }
      }
    }

    const curEntry = navStackRef.current[navStackIdxRef.current];
    if (curEntry && snapshotsEqual(snap, curEntry.snap)) {
      return;
    }

    if (
      navStackIdxRef.current > 0 &&
      snapshotsEqual(snap, navStackRef.current[navStackIdxRef.current - 1].snap)
    ) {
      navStackIdxRef.current -= 1;
      pendingBackCountRef.current += 1;
      window.history.back();
      return;
    }

    const seq = ++navSeqRef.current;
    navStackRef.current = [
      ...navStackRef.current.slice(0, navStackIdxRef.current + 1),
      { seq, snap },
    ];
    navStackIdxRef.current = navStackRef.current.length - 1;
    try {
      window.history.pushState({ funQuran: { seq, snap } }, '');
    } catch {
      // Ignore History API errors
    }
  }, [
    authReady,
    mushafIndex,
    isAuthenticated,
    activeTab,
    funSelectedJuz,
    funSelectedSurah,
    activeFunUnitId,
    funSurahScope,
    hifdzSelectedJuz,
    activeHifdzUnitId,
    activeMiniGame,
    activeDuelRoomCode,
    profSubTab,
    showGuide,
  ]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (!historyInitRef.current) return;

      if (pendingBackCountRef.current > 0) {
        pendingBackCountRef.current -= 1;
        return;
      }

      if (showProfileSetupRef.current) {
        const currentUser = authUserRef.current;
        if (currentUser) markProfileSetupDone(currentUser.uid);
        setShowProfileSetup(false);
        const curEntry = navStackRef.current[navStackIdxRef.current];
        if (curEntry) {
          try {
            window.history.pushState({ funQuran: curEntry }, '');
          } catch {
            // Ignore History API errors
          }
        }
        return;
      }

      const state = event.state as
        | { funQuran?: { seq: number; snap: AppNavSnapshot }; funQuranRoot?: boolean }
        | null
        | undefined;

      if (state?.funQuran) {
        const { seq, snap } = state.funQuran;
        const foundIdx = navStackRef.current.findIndex((item) => item.seq === seq);
        if (foundIdx >= 0) {
          navStackIdxRef.current = foundIdx;
        } else {
          const fallbackSeq = ++navSeqRef.current;
          navStackRef.current = [{ seq: fallbackSeq, snap }];
          navStackIdxRef.current = 0;
        }
        if (!snapshotsEqual(snap, latestNavSnapRef.current)) {
          applyingPopRef.current = true;
          applyNavSnapshot(snap);
        }
        return;
      }

      // Landed on root guard (or popped before our first entry)
      if (state?.funQuranRoot || navStackIdxRef.current === 0) {
        const curSnap = latestNavSnapRef.current;
        if (
          curSnap.guideOpen ||
          curSnap.funUnit !== null ||
          curSnap.funJuz !== null ||
          curSnap.funSurah !== null ||
          curSnap.hifdzUnit !== null ||
          curSnap.hifdzJuz !== null ||
          curSnap.duelRoom !== null ||
          curSnap.miniGame !== null ||
          curSnap.profSubTab !== 'p' ||
          curSnap.tab !== 'dash'
        ) {
          const dashSnap: AppNavSnapshot = {
            tab: 'dash',
            funJuz: null,
            funSurah: null,
            funUnit: null,
            funScope: 0,
            hifdzJuz: null,
            hifdzUnit: null,
            miniGame: null,
            duelRoom: null,
            profSubTab: 'p',
            guideOpen: false,
          };
          const seq = ++navSeqRef.current;
          navStackRef.current = [{ seq, snap: dashSnap }];
          navStackIdxRef.current = 0;
          applyingPopRef.current = true;
          applyNavSnapshot(dashSnap);
          try {
            window.history.pushState({ funQuran: { seq, snap: dashSnap } }, '');
          } catch {
            // Ignore History API errors
          }
          return;
        }

        const now = Date.now();
        if (now - lastBackExitPromptRef.current < 2500) {
          lastBackExitPromptRef.current = 0;
          pendingBackCountRef.current += 1;
          window.history.back();
          return;
        }

        lastBackExitPromptRef.current = now;
        const curEntry = navStackRef.current[navStackIdxRef.current] ?? {
          seq: ++navSeqRef.current,
          snap: curSnap,
        };
        navStackRef.current = [curEntry];
        navStackIdxRef.current = 0;
        try {
          window.history.pushState({ funQuran: curEntry }, '');
        } catch {
          // Ignore History API errors
        }
        showToast('Tekan kembali sekali lagi untuk keluar aplikasi', 'prev');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyNavSnapshot, showToast]);

  const handleCloseGuide = useCallback((dontShowAgain: boolean) => {
    const uid = authUserRef.current?.uid ?? null;
    markGuidePageSeen(guidePageKeyRef.current, uid);
    saveGuideHiddenPreference(dontShowAgain, uid);
    setShowGuide(false);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (player.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [player.theme]);

  useEffect(() => {
    if (!authReady || !mushafIndex || !authUser || showProfileSetup || isSyncingCloud) return;
    if (!shouldShowGuideOnEntry(authUser.uid)) return;
    if (hasSeenGuidePage(guidePageKey, authUser.uid)) return;
    const timer = window.setTimeout(() => {
      markGuidePageSeen(guidePageKey, authUser.uid);
      setShowGuide(true);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [authReady, mushafIndex, authUser, showProfileSetup, isSyncingCloud, guidePageKey]);

  useEffect(() => {
    loadMushafIndex()
      .then((idx) => {
        setMushafIndex(idx);
        setPlayer((prev) => {
          const updated = recalculateStats(
            {
              ...prev,
              cp: prev.cp && idx.units[prev.cp] ? prev.cp : 0,
              hcp: prev.hcp && idx.units[prev.hcp] ? prev.hcp : 0,
            },
            idx,
          );
          if (authUserRef.current || guestModeRef.current) {
            savePlayerState(updated, authUserRef.current?.uid ?? null);
          }
          return updated;
        });
      })
      .catch(() => {
        setLoadError('Gagal memuat data Mushaf Madinah. Muat ulang halaman.');
      });
  }, []);

  const flushCloudSave = useCallback(async () => {
    if (cloudSaveTimerRef.current) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    if (cloudRetryTimerRef.current) {
      window.clearTimeout(cloudRetryTimerRef.current);
      cloudRetryTimerRef.current = null;
    }
    if (isWritingCloudRef.current) return;

    const pending = pendingCloudSaveRef.current;
    if (!pending) return;
    if (!pending.user.emailVerified || activeUidRef.current !== pending.user.uid) {
      pendingCloudSaveRef.current = null;
      return;
    }

    pendingCloudSaveRef.current = null;
    isWritingCloudRef.current = true;
    setIsSyncingCloud(true);
    let hadError = false;
    try {
      await Promise.all([
        saveCloudProgress(pending.user, pending.state),
        syncPublicProfile(pending.user, pending.state),
      ]);
      cloudSaveErrorShownRef.current = false;
    } catch (err) {
      hadError = true;
      console.error('Cloud save error:', err);
      if (!pendingCloudSaveRef.current && activeUidRef.current === pending.user.uid) {
        pendingCloudSaveRef.current = pending;
      }
      if (!cloudSaveErrorShownRef.current) {
        cloudSaveErrorShownRef.current = true;
        showToast(
          formatFirestoreErrorMessage(err, 'Gagal menyimpan progres ke database.'),
          'shield',
        );
      }
      if (
        (typeof navigator === 'undefined' || navigator.onLine) &&
        activeUidRef.current === pending.user.uid
      ) {
        cloudRetryTimerRef.current = window.setTimeout(() => {
          cloudRetryTimerRef.current = null;
          void flushCloudSave();
        }, 3000);
      }
    } finally {
      isWritingCloudRef.current = false;
      setIsSyncingCloud(false);
      if (
        !hadError &&
        pendingCloudSaveRef.current &&
        activeUidRef.current === pendingCloudSaveRef.current.user.uid
      ) {
        void flushCloudSave();
      }
    }
  }, [showToast]);

  const scheduleCloudSave = useCallback(
    (nextState: PlayerState) => {
      const currentUser = authUserRef.current;
      if (!currentUser || !currentUser.emailVerified) return;
      pendingCloudSaveRef.current = { user: currentUser, state: nextState };
      if (cloudSaveTimerRef.current) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
      cloudSaveTimerRef.current = window.setTimeout(() => {
        void flushCloudSave();
      }, 250);
    },
    [flushCloudSave],
  );

  useEffect(() => {
    const handleFlush = () => {
      if (pendingCloudSaveRef.current) {
        void flushCloudSave();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush();
      }
    };
    window.addEventListener('pagehide', handleFlush);
    window.addEventListener('online', handleFlush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      window.removeEventListener('online', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushCloudSave]);

  const syncVerifiedUser = useCallback(
    async (user: User, migrateGuestIfNew = false) => {
      const epoch = ++syncEpochRef.current;
      cloudUnsubRef.current?.();
      cloudUnsubRef.current = null;

      setIsSyncingCloud(true);
      try {
        await syncUserAccount(user);
        if (syncEpochRef.current !== epoch || activeUidRef.current !== user.uid) return;

        const uidLocal = loadPlayerState(user.uid);
        const guestState = migrateGuestIfNew ? loadPlayerState(null) : null;
        const usedGuestFallback =
          Boolean(guestState) && !hasAnyProgress(uidLocal) && hasAnyProgress(guestState!);
        const localFallback = usedGuestFallback ? guestState! : uidLocal;

        const { state: loadedState, isNewUser } = await loadCloudProgress(user, localFallback);
        if (syncEpochRef.current !== epoch || activeUidRef.current !== user.uid) return;

        clearLegacyPlayerStorage();
        if (isNewUser && usedGuestFallback) {
          clearGuestPlayerState();
        }

        let cloudState = loadedState;
        const idx = mushafIndexRef.current;
        if (idx) {
          cloudState = recalculateStats(
            {
              ...cloudState,
              cp: cloudState.cp && idx.units[cloudState.cp] ? cloudState.cp : 0,
              hcp: cloudState.hcp && idx.units[cloudState.hcp] ? cloudState.hcp : 0,
            },
            idx,
          );
        }
        savePlayerState(cloudState, user.uid);
        setPlayer(cloudState);
        void syncPublicProfile(user, cloudState).catch(() => {});
        void migrateGuestAvatarIfNeeded(user).catch(() => {});

        if ((isNewUser || !cloudState.name.trim()) && !hasCompletedProfileSetup(user.uid)) {
          setShowProfileSetup(true);
        } else if (cloudState.name.trim()) {
          markProfileSetupDone(user.uid);
        }

        cloudUnsubRef.current = subscribeCloudProgress(user, (remoteState) => {
          if (syncEpochRef.current !== epoch || activeUidRef.current !== user.uid) return;
          if (pendingCloudSaveRef.current || isWritingCloudRef.current) return;

          const curIdx = mushafIndexRef.current;
          const nextRemote = curIdx
            ? recalculateStats(
                {
                  ...remoteState,
                  cp: remoteState.cp && curIdx.units[remoteState.cp] ? remoteState.cp : 0,
                  hcp: remoteState.hcp && curIdx.units[remoteState.hcp] ? remoteState.hcp : 0,
                },
                curIdx,
              )
            : remoteState;

          savePlayerState(nextRemote, user.uid);
          setPlayer((prev) =>
            JSON.stringify(prev) === JSON.stringify(nextRemote) ? prev : nextRemote,
          );
        });
      } catch (err) {
        console.error('Gagal menyinkronkan data Firebase:', err);
        showToast('Sinkronisasi cloud tertunda, memakai data lokal akun ini.', 'shield');
      } finally {
        if (syncEpochRef.current === epoch) {
          setIsSyncingCloud(false);
        }
      }
    },
    [showToast],
  );

  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      const prevUid = activeUidRef.current;
      const nextUid = user?.uid ?? null;
      const wasGuest = guestModeRef.current;
      activeUidRef.current = nextUid;

      if (prevUid !== nextUid) {
        syncEpochRef.current += 1;
        cloudUnsubRef.current?.();
        cloudUnsubRef.current = null;
        pendingCloudSaveRef.current = null;
        cloudSaveErrorShownRef.current = false;
        if (cloudSaveTimerRef.current) {
          window.clearTimeout(cloudSaveTimerRef.current);
          cloudSaveTimerRef.current = null;
        }
        if (cloudRetryTimerRef.current) {
          window.clearTimeout(cloudRetryTimerRef.current);
          cloudRetryTimerRef.current = null;
        }
      }

      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        setShowProfileSetup(false);
        setShowGuide(false);
        setPlayer(guestModeRef.current ? loadPlayerState(null) : createFreshState());
        return;
      }

      clearLegacyPlayerStorage();
      setGuestMode(false);
      try {
        localStorage.removeItem(GUEST_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }

      if (!user.emailVerified) {
        const scoped = loadPlayerState(user.uid);
        const displayFirst = (user.displayName?.split(' ')[0] ?? '').slice(0, 14);
        const idx = mushafIndexRef.current;
        let next = !scoped.name && displayFirst ? { ...scoped, name: displayFirst } : scoped;
        if (idx) {
          next = recalculateStats(
            {
              ...next,
              cp: next.cp && idx.units[next.cp] ? next.cp : 0,
              hcp: next.hcp && idx.units[next.hcp] ? next.hcp : 0,
            },
            idx,
          );
        }
        savePlayerState(next, user.uid);
        setPlayer(next);
        return;
      }

      if (prevUid !== nextUid || !cloudUnsubRef.current) {
        const scopedImmediate = loadPlayerState(user.uid);
        setPlayer(scopedImmediate);
        void syncVerifiedUser(user, wasGuest && prevUid === null);
      }
    });

    return () => {
      unsub();
      cloudUnsubRef.current?.();
      cloudUnsubRef.current = null;
      if (cloudSaveTimerRef.current) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
      if (cloudRetryTimerRef.current) {
        window.clearTimeout(cloudRetryTimerRef.current);
      }
    };
  }, [syncVerifiedUser]);

  const seenFloatingInviteCodesRef = useRef<Set<string>>(new Set());
  const soundOnRef = useRef(Boolean(player.snd));
  soundOnRef.current = Boolean(player.snd);

  useEffect(() => {
    if (!authUser || !authUser.emailVerified) {
      setMyDuels([]);
      seenFloatingInviteCodesRef.current.clear();
      return;
    }
    let active = true;
    const unsub = subscribeMyDuels(
      authUser.uid,
      (rooms) => {
        if (!active) return;
        setMyDuels(rooms);
        const incoming = rooms.filter(
          (r) =>
            r.status === 'waiting' &&
            r.hostUid !== authUser.uid &&
            r.invitedUid === authUser.uid,
        );
        const hasNewInvite = incoming.some(
          (r) => !seenFloatingInviteCodesRef.current.has(r.roomCode),
        );
        incoming.forEach((r) => seenFloatingInviteCodesRef.current.add(r.roomCode));
        if (hasNewInvite) {
          playBeep(soundOnRef.current, 740, 0.14, 'sine');
        }
      },
      () => {},
    );
    return () => {
      active = false;
      unsub();
    };
  }, [authUser]);

  const updatePlayer = useCallback(
    (updater: (prev: PlayerState) => PlayerState) => {
      setPlayer((prev) => {
        let next = updater(prev);
        if (next.ok > prev.ok) {
          next = touchDailyActivity(next, next.ok - prev.ok);
        } else if (next.hd > prev.hd || next.hr > prev.hr) {
          next = touchDailyActivity(next, 5);
        }
        if (mushafIndex) {
          next = recalculateStats(next, mushafIndex);
          const { nextState, unlocked } = checkNewBadges(next, mushafIndex.allIds.length);
          next = nextState;
          if (unlocked.length > 0) {
            const first = unlocked[0];
            showToast(`Lencana baru: ${first.name}! +20 Koin`, first.icon);
            playBeep(Boolean(next.snd), 880, 0.28);
          }
        }
        savePlayerState(next, authUserRef.current?.uid ?? null);
        scheduleCloudSave(next);
        return next;
      });
    },
    [mushafIndex, scheduleCloudSave, showToast],
  );

  const handleSaveProfileSetup = useCallback(
    ({
      name,
      char,
      bot,
      hat,
      photoUrl,
    }: {
      name: string;
      char: number;
      bot: number;
      hat: number;
      photoUrl?: string;
    }) => {
      const currentUser = authUserRef.current;
      if (currentUser) {
        markProfileSetupDone(currentUser.uid);
      }
      if (photoUrl !== undefined) {
        void saveUserAvatarPhoto(currentUser, photoUrl).catch(() => {});
      }
      updatePlayer((prev) => ({
        ...prev,
        name,
        char,
        bot,
        hat,
      }));
      setShowProfileSetup(false);
      showToast(`Profil siap, ${name}! Selamat belajar!`, 'check');
    },
    [showToast, updatePlayer],
  );

  const handleSkipProfileSetup = useCallback(() => {
    const currentUser = authUserRef.current;
    if (currentUser) {
      markProfileSetupDone(currentUser.uid);
    }
    setShowProfileSetup(false);
  }, []);

  const handleGoogleLogin = async () => {
    const user = await signInWithGooglePopup();
    showToast(`Selamat datang${user.displayName ? `, ${user.displayName.split(' ')[0]}` : ''}!`, 'check');
  };

  const handleEmailLogin = async (email: string, password: string) => {
    const user = await signInWithEmail(email, password);
    showToast(`Selamat datang${user.displayName ? `, ${user.displayName.split(' ')[0]}` : ''}!`, 'check');
  };

  const handleEmailRegister = async (name: string, email: string, password: string) => {
    const user = await registerWithEmail(name, email, password);
    const cleanName = name.trim().slice(0, 14);
    const baseScoped = loadPlayerState(user.uid);
    const next = cleanName ? { ...baseScoped, name: cleanName } : baseScoped;
    savePlayerState(next, user.uid);
    setPlayer(next);
    setAuthUser(user);
    if (!hasCompletedProfileSetup(user.uid)) {
      setShowProfileSetup(true);
    }
    showToast('Akun dibuat! Cek email untuk verifikasi agar tersinkron ke cloud.', 'check');
  };

  const handleResendVerification = async () => {
    await resendVerificationEmail();
    showToast('Email verifikasi berhasil dikirim ulang.', 'check');
  };

  const handleRefreshVerification = async () => {
    const refreshed = await refreshCurrentUser();
    if (!refreshed) return;
    setAuthUser(refreshed);
    if (refreshed.emailVerified) {
      await syncVerifiedUser(refreshed);
      showToast('Email terverifikasi! Progres kini tersinkron ke cloud.', 'shield');
    } else {
      showToast('Email belum terverifikasi. Cek kotak masuk atau folder spam Anda.', 'shield');
    }
  };

  const handleContinueGuest = () => {
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    const guestState = loadPlayerState(null);
    const finalGuest = mushafIndex
      ? recalculateStats(
          {
            ...guestState,
            cp: guestState.cp && mushafIndex.units[guestState.cp] ? guestState.cp : 0,
            hcp: guestState.hcp && mushafIndex.units[guestState.hcp] ? guestState.hcp : 0,
          },
          mushafIndex,
        )
      : guestState;
    setPlayer(finalGuest);
    setGuestMode(true);
  };

  const handleLogout = async () => {
    await flushCloudSave();
    syncEpochRef.current += 1;
    cloudUnsubRef.current?.();
    cloudUnsubRef.current = null;
    pendingCloudSaveRef.current = null;
    if (cloudSaveTimerRef.current) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    try {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    await signOutAccount();
    activeUidRef.current = null;
    setGuestMode(false);
    setShowProfileSetup(false);
    setShowGuide(false);
    setPlayer(createFreshState());
    setActiveTab('dash');
    setFunSelectedJuz(null);
    setFunSelectedSurah(null);
    setActiveFunUnitId(null);
    setFunSurahScope(0);
    setHifdzSelectedJuz(null);
    setActiveHifdzUnitId(null);
    setActiveMiniGame(null);
    setActiveDuelRoomCode(null);
    setDuelRoomCode(null);
    setProfSubTab('p');
    showToast('Berhasil keluar dari akun.', 'user');
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab !== 'fun') {
      setActiveFunUnitId(null);
      setFunSelectedJuz(null);
      setFunSelectedSurah(null);
    }
    if (tab !== 'hifdz') {
      setActiveHifdzUnitId(null);
      setHifdzSelectedJuz(null);
    }
    if (tab !== 'game') {
      setActiveMiniGame(null);
      setActiveDuelRoomCode(null);
    }
    if (tab !== 'prof') {
      setProfSubTab('p');
    }
  };

  const handleResetAll = () => {
    if (cloudSaveTimerRef.current) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    if (cloudRetryTimerRef.current) {
      window.clearTimeout(cloudRetryTimerRef.current);
      cloudRetryTimerRef.current = null;
    }
    pendingCloudSaveRef.current = null;
    const fresh = createFreshState();
    const preserved: PlayerState = {
      ...fresh,
      name: player.name,
      char: player.char,
      bot: player.bot,
      hat: player.hat,
      snd: player.snd,
      theme: player.theme,
      qari: player.qari,
      tafsirId: player.tafsirId,
    };
    const finalState = mushafIndex ? recalculateStats(preserved, mushafIndex) : preserved;
    savePlayerState(finalState, authUser?.uid ?? null);
    setPlayer(finalState);
    if (authUser && authUser.emailVerified) {
      setIsSyncingCloud(true);
      void Promise.all([
        saveCloudProgress(authUser, finalState),
        syncPublicProfile(authUser, finalState),
      ])
        .catch((err) => {
          console.error('Reset cloud save error:', err);
          showToast(formatFirestoreErrorMessage(err, 'Gagal menyimpan reset ke database.'), 'shield');
        })
        .finally(() => setIsSyncingCloud(false));
    }
    showToast('Progres belajar berhasil direset.', 'check');
  };

  if (loadError) {
    return (
      <div className="mx-auto grid min-h-[100dvh] max-w-[540px] place-items-center p-4 text-center">
        <div className="ac-card w-full">
          <p className="text-base font-extrabold text-[#e5484d]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!authReady || !mushafIndex) {
    return (
      <div className="mx-auto grid min-h-[100dvh] max-w-[540px] place-items-center p-4 text-center">
        <div className="ac-card flex flex-col items-center space-y-2 px-8 py-6">
          <img
            src="/assets/aistudio/file_000000004a9c8211a8a3a3315f4877a8_955f5b22.png"
            alt="Logo Fun Qur'an"
            className="h-20 w-20 rounded-2xl border-2 border-white/80 object-cover shadow-sm"
          />
          <p className="ac-brand">Fun Qur’an</p>
          <p className="text-sm font-bold opacity-80">Menyiapkan akun &amp; Mushaf Madinah…</p>
        </div>
      </div>
    );
  }

  if (!authUser && !guestMode) {
    return (
      <div className="flex min-h-[100dvh] flex-col">
        <div className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <OfflineIndicator />
        </div>
        <LoginView
          onEmailLogin={handleEmailLogin}
          onEmailRegister={handleEmailRegister}
          onGoogleLogin={handleGoogleLogin}
          onContinueGuest={handleContinueGuest}
        />
      </div>
    );
  }

  const inGameplayScreen =
    (activeTab === 'fun' && activeFunUnitId !== null) ||
    (activeTab === 'hifdz' && activeHifdzUnitId !== null) ||
    (activeTab === 'game' && activeMiniGame !== null && activeMiniGame !== 'duel');

  const floatingDuelInvites =
    authUser && authUser.emailVerified
      ? myDuels.filter(
          (r) =>
            r.status === 'waiting' &&
            r.hostUid !== authUser.uid &&
            r.invitedUid === authUser.uid &&
            !dismissedFloatingDuelCodes[r.roomCode],
        )
      : [];

  const handleAcceptFloatingDuel = async (room: DuelRoom) => {
    if (!authUser || !authUser.emailVerified) return;
    setFloatingDuelBusyCode(room.roomCode);
    try {
      const joined = await joinDuelRoom({ roomCode: room.roomCode, user: authUser, player });
      setDuelTargetFriend(null);
      setDuelRoomCode(null);
      setActiveDuelRoomCode(joined.roomCode);
      setActiveTab('game');
      setActiveMiniGame('duel');
    } catch (err) {
      setDismissedFloatingDuelCodes((prev) => ({ ...prev, [room.roomCode]: true }));
      showToast(
        formatFirestoreErrorMessage(err, 'Ruang duel sudah tidak tersedia.'),
        'shield',
      );
    } finally {
      setFloatingDuelBusyCode(null);
    }
  };

  const handleDeclineFloatingDuel = async (room: DuelRoom) => {
    setFloatingDuelBusyCode(room.roomCode);
    try {
      await cancelOrLeaveDuel(room.roomCode);
      setDismissedFloatingDuelCodes((prev) => ({ ...prev, [room.roomCode]: true }));
      showToast(`Ajakan duel dari ${room.hostName} ditolak.`, 'cross');
    } catch (err) {
      showToast(formatFirestoreErrorMessage(err, 'Gagal menolak undangan duel.'), 'shield');
    } finally {
      setFloatingDuelBusyCode(null);
    }
  };

  return (
    <div
      className={`mx-auto flex max-w-[540px] flex-col px-2 pt-[max(0.65rem,env(safe-area-inset-top))] sm:px-4 lg:max-w-[1160px] lg:px-6 xl:max-w-[1260px] ${
        inGameplayScreen
          ? 'h-[100dvh] gap-2 overflow-hidden pb-[max(0.65rem,env(safe-area-inset-bottom))] lg:gap-3 lg:pb-4'
          : 'min-h-[100dvh] gap-3 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] lg:gap-4 lg:pb-8'
      }`}
    >
      <OfflineIndicator />

      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        coins={player.coins}
        soundOn={Boolean(player.snd)}
        onToggleSound={() => updatePlayer((p) => ({ ...p, snd: p.snd ? 0 : 1 }))}
        theme={player.theme}
        onToggleTheme={() =>
          updatePlayer((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))
        }
        onOpenGuide={() => setShowGuide(true)}
        hideTopBar={inGameplayScreen}
        hideBottomNav={inGameplayScreen}
      />

      {toast && (
        <div
          role="status"
          className="fixed left-1/2 top-[max(1rem,env(safe-area-inset-top))] z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--card)] px-4 py-2 text-xs font-extrabold text-[var(--ink)] shadow-[0_4px_0_rgba(0,0,0,0.15)] sm:text-sm"
        >
          {toast.icon && <AppIcon name={toast.icon} size={18} />}
          <span className="truncate">{toast.text}</span>
        </div>
      )}

      <main className="flex min-h-0 flex-1 flex-col gap-3">
        {activeTab === 'dash' && (
          <DashboardView
            index={mushafIndex}
            player={player}
            avatarUid={authUser?.uid ?? 'guest'}
            onNavigateTab={handleSelectTab}
            onPlayFunUnit={(id) => {
              setFunSurahScope(0);
              setActiveFunUnitId(id);
              setActiveTab('fun');
            }}
            onOpenHifdzUnit={(id) => {
              setActiveHifdzUnitId(id);
              setActiveTab('hifdz');
            }}
            onOpenGuide={() => setShowGuide(true)}
          />
        )}

        {activeTab === 'fun' && (
          <FunQuranView
            index={mushafIndex}
            player={player}
            avatarUid={authUser?.uid ?? 'guest'}
            activeUnitId={activeFunUnitId}
            onSelectUnit={(id, scope = 0) => {
              setActiveFunUnitId(id);
              setFunSurahScope(scope);
            }}
            selectedJuz={funSelectedJuz}
            onSelectJuz={setFunSelectedJuz}
            selectedSurah={funSelectedSurah}
            onSelectSurah={setFunSelectedSurah}
            surahScope={funSurahScope}
            onUpdateProgress={updatePlayer}
            onOpenGuide={() => setShowGuide(true)}
          />
        )}

        {activeTab === 'hifdz' && (
          <HifdzView
            index={mushafIndex}
            player={player}
            avatarUid={authUser?.uid ?? 'guest'}
            activeUnitId={activeHifdzUnitId}
            onSelectUnit={setActiveHifdzUnitId}
            selectedJuz={hifdzSelectedJuz}
            onSelectJuz={setHifdzSelectedJuz}
            onUpdateProgress={updatePlayer}
            onBadgeToast={(msg) => showToast(msg, 'check')}
            onOpenGuide={() => setShowGuide(true)}
          />
        )}

        {activeTab === 'game' && (
          <MiniGameView
            index={mushafIndex}
            player={player}
            avatarUid={authUser?.uid ?? 'guest'}
            authUser={authUser}
            sharedMyDuels={myDuels}
            activeGame={activeMiniGame}
            onSelectGame={(g) => {
              setActiveMiniGame(g);
              if (g !== 'duel') setActiveDuelRoomCode(null);
            }}
            duelRoomCode={duelRoomCode}
            controlledDuelRoomCode={activeDuelRoomCode}
            onControlledDuelRoomCodeChange={setActiveDuelRoomCode}
            duelTargetFriend={duelTargetFriend}
            onClearDuelLaunch={() => {
              setDuelRoomCode(null);
              setActiveDuelRoomCode(null);
              setDuelTargetFriend(null);
            }}
            onGoToProfile={() => handleSelectTab('prof')}
            onUpdateProgress={updatePlayer}
            onOpenGuide={() => setShowGuide(true)}
          />
        )}

        {activeTab === 'prof' && (
          <ProfileView
            index={mushafIndex}
            player={player}
            authUser={authUser}
            isSyncingCloud={isSyncingCloud}
            initialAddCode={pendingFriendCode}
            onClearInitialAddCode={() => setPendingFriendCode(null)}
            onChallengeFriend={(friend) => {
              setDuelRoomCode(null);
              setActiveDuelRoomCode(null);
              setDuelTargetFriend(friend);
              setActiveTab('game');
              setActiveMiniGame('duel');
            }}
            onOpenDuelRoom={(roomCode) => {
              setDuelTargetFriend(null);
              setDuelRoomCode(roomCode);
              setActiveDuelRoomCode(roomCode);
              setActiveTab('game');
              setActiveMiniGame('duel');
            }}
            onOpenDuelLobby={() => {
              setDuelTargetFriend(null);
              setDuelRoomCode(null);
              setActiveDuelRoomCode(null);
              setActiveTab('game');
              setActiveMiniGame('duel');
            }}
            onEmailLogin={handleEmailLogin}
            onEmailRegister={handleEmailRegister}
            onResendVerification={handleResendVerification}
            onRefreshVerification={handleRefreshVerification}
            onLoginGoogle={handleGoogleLogin}
            onLogout={handleLogout}
            onUpdateProgress={updatePlayer}
            onResetAll={handleResetAll}
            onOpenGuide={() => setShowGuide(true)}
            subTab={profSubTab}
            onSelectSubTab={setProfSubTab}
          />
        )}
      </main>

      {!inGameplayScreen && !(activeTab === 'game' && activeMiniGame === 'duel') && (
        <FloatingDuelInvite
          invites={floatingDuelInvites}
          busyRoomCode={floatingDuelBusyCode}
          onAccept={(room) => void handleAcceptFloatingDuel(room)}
          onDecline={(room) => void handleDeclineFloatingDuel(room)}
          onDismiss={(roomCode) =>
            setDismissedFloatingDuelCodes((prev) => ({ ...prev, [roomCode]: true }))
          }
        />
      )}

      <GuideModal
        open={showGuide && !showProfileSetup}
        pageKey={guidePageKey}
        uid={authUser?.uid}
        onClose={handleCloseGuide}
      />
      <ProfileSetupModal
        open={showProfileSetup && Boolean(authUser) && !showGuide}
        authUser={authUser}
        initialName={player.name}
        initialChar={player.char}
        initialBot={player.bot}
        initialHat={player.hat}
        onSave={handleSaveProfileSetup}
        onSkip={handleSkipProfileSetup}
      />
    </div>
  );
}
