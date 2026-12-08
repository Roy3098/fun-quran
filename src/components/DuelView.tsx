import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, Link2, Swords, UserPlus, Users } from 'lucide-react';
import { getAyahAudioUrl, playBeep, playSuccessFanfare } from '../lib/audio';
import {
  cancelOrLeaveDuel,
  createDuelRoom,
  isActiveDuelRoomForUser,
  isDuelRoomCompleted,
  isIncomingDuelInvite,
  joinDuelRoom,
  normalizeRoomCode,
  submitDuelProgress,
  subscribeDuelRoom,
  subscribeMyDuels,
  updateDuelInvite,
  type DuelRoom,
} from '../lib/duels';
import { subscribeFriendsAndRequests, type PublicProfile } from '../lib/friends';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { SURAHS, type MushafIndex } from '../lib/mushaf';
import { BOT_COLORS, formatIdNumber } from '../lib/progress';
import {
  GAME_CATALOG,
  buildAyahPool,
  computeQuestionDurationSeconds,
  formatScopeLabel,
  generateQuizQuestionsFromPool,
  type MiniGameId,
} from '../lib/quiz';
import type { PlayerState } from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';

interface DuelViewProps {
  index: MushafIndex;
  player: PlayerState;
  authUser: User | null;
  sharedMyDuels?: DuelRoom[];
  initialRoomCode?: string | null;
  controlledRoomCode?: string | null;
  onControlledRoomCodeChange?: (roomCode: string | null) => void;
  initialTargetFriend?: PublicProfile | null;
  onClearInitialTarget?: () => void;
  onExit: () => void;
  onUpdateProgress: (updater: (prev: PlayerState) => PlayerState) => void;
  onGoToProfile?: () => void;
}

const DUEL_ROUNDS = 8;

export function DuelView({
  index,
  player,
  authUser,
  sharedMyDuels,
  initialRoomCode,
  controlledRoomCode,
  onControlledRoomCodeChange,
  initialTargetFriend,
  onClearInitialTarget,
  onExit,
  onUpdateProgress,
  onGoToProfile,
}: DuelViewProps) {
  const [localRoomCode, setLocalRoomCode] = useState<string | null>(() =>
    initialRoomCode ? normalizeRoomCode(initialRoomCode) : null,
  );
  const activeRoomCode =
    controlledRoomCode !== undefined ? controlledRoomCode : localRoomCode;
  const setActiveRoomCode = useCallback(
    (nextCode: string | null) => {
      setLocalRoomCode(nextCode);
      onControlledRoomCodeChange?.(nextCode);
    },
    [onControlledRoomCodeChange],
  );
  const [activeRoom, setActiveRoom] = useState<DuelRoom | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [localMyDuels, setLocalMyDuels] = useState<DuelRoom[]>([]);
  const myDuels = sharedMyDuels ?? localMyDuels;
  const [acceptedFriends, setAcceptedFriends] = useState<PublicProfile[]>([]);

  const [gameType, setGameType] = useState<MiniGameId>('lanjut');
  const [scope, setScope] = useState<string>('juz30');
  const [invitedFriendUid, setInvitedFriendUid] = useState<string>(
    initialTargetFriend?.uid ?? '',
  );
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [inviteBusyUid, setInviteBusyUid] = useState<string | null>(null);
  const [inviteNotice, setInviteNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dismissedRoomCodes, setDismissedRoomCodes] = useState<Record<string, true>>({});
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncRetrying, setSyncRetrying] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  // Active match local play state
  const [roundIdx, setRoundIdx] = useState(0);
  const [localScore, setLocalScore] = useState(0);
  const [localCorrect, setLocalCorrect] = useState(0);
  const [combo, setCombo] = useState(0);
  const [localFinished, setLocalFinished] = useState(false);
  const [pickedOptIdx, setPickedOptIdx] = useState<number | null>(null);
  const [timedOutRound, setTimedOutRound] = useState(false);
  const [roundTimeTotal, setRoundTimeTotal] = useState(20);
  const [roundTimeLeft, setRoundTimeLeft] = useState(20);
  const [roundTimerArmed, setRoundTimerArmed] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const rewardedRoomsRef = useRef<Set<string>>(new Set());
  const autoJoinedCodeRef = useRef<string | null>(null);
  const lastProgressPayloadRef = useRef<Parameters<typeof submitDuelProgress>[0] | null>(null);
  const activeRoomRef = useRef<DuelRoom | null>(null);
  activeRoomRef.current = activeRoom;

  const isVerified = Boolean(authUser && authUser.emailVerified);

  useEffect(() => {
    if (initialTargetFriend?.uid) {
      setInvitedFriendUid(initialTargetFriend.uid);
    }
  }, [initialTargetFriend]);

  useEffect(() => {
    if (initialRoomCode) {
      const normalized = normalizeRoomCode(initialRoomCode);
      if (normalized) setActiveRoomCode(normalized);
    }
  }, [initialRoomCode, setActiveRoomCode]);

  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;
    let active = true;

    const unsubFriends = subscribeFriendsAndRequests(
      authUser.uid,
      (rels) => {
        if (!active) return;
        const profiles = rels
          .filter((r) => r.direction === 'accepted' && r.profile)
          .map((r) => r.profile!);
        setAcceptedFriends(profiles);
      },
      (err) => {
        if (active) {
          setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal memuat daftar teman dari database.'));
        }
      },
    );

    const unsubDuels =
      sharedMyDuels !== undefined
        ? () => {}
        : subscribeMyDuels(
            authUser.uid,
            (rooms) => {
              if (active) setLocalMyDuels(rooms);
            },
            (err) => {
              if (active) {
                setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal memuat daftar duel dari database.'));
              }
            },
          );

    return () => {
      active = false;
      unsubFriends();
      unsubDuels();
    };
  }, [authUser, sharedMyDuels]);

  // Auto-join if opened via incoming ?duel=CODE link
  useEffect(() => {
    if (!initialRoomCode || !authUser || !authUser.emailVerified) return;
    const clean = normalizeRoomCode(initialRoomCode);
    if (clean.length < 6 || autoJoinedCodeRef.current === clean) return;
    autoJoinedCodeRef.current = clean;
    setBusy(true);
    setErrorMsg(null);
    joinDuelRoom({ roomCode: clean, user: authUser, player })
      .then((room) => {
        setActiveRoomCode(room.roomCode);
        setActiveRoom(room);
      })
      .catch((err) => {
        setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal bergabung ke ruang duel.'));
        setActiveRoomCode(null);
        setActiveRoom(null);
      })
      .finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoomCode, authUser?.uid, isVerified]);

  const resetLocalMatchState = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    lastProgressPayloadRef.current = null;
    setSyncError(null);
    setSyncRetrying(false);
    setIsPlayingAudio(false);
    setRoundIdx(0);
    setLocalScore(0);
    setLocalCorrect(0);
    setCombo(0);
    setLocalFinished(false);
    setPickedOptIdx(null);
    setTimedOutRound(false);
    setRoundTimerArmed(false);
    setRoundTimeTotal(20);
    setRoundTimeLeft(20);
  }, []);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Subscribe to active room
  useEffect(() => {
    if (!activeRoomCode || !isVerified) {
      setActiveRoom(null);
      setRoomLoading(false);
      return;
    }
    resetLocalMatchState();
    setRoomLoading(true);
    let mounted = true;
    const unsub = subscribeDuelRoom(
      activeRoomCode,
      (room) => {
        if (!mounted) return;
        setRoomLoading(false);
        if (!room) {
          setActiveRoom(null);
          setActiveRoomCode(null);
          setErrorMsg(`Ruang duel "${activeRoomCode}" tidak ditemukan.`);
          return;
        }
        setErrorMsg(null);
        setActiveRoom(room);
      },
      (err) => {
        if (!mounted) return;
        setRoomLoading(false);
        setErrorMsg(
          formatFirestoreErrorMessage(err, 'Koneksi ke ruang duel terganggu. Periksa jaringan.'),
        );
      },
    );
    return () => {
      mounted = false;
      unsub();
    };
  }, [activeRoomCode, isVerified, resetLocalMatchState]);

  const roomScope = activeRoom?.scope ?? '';
  const roomGameType = activeRoom?.gameType ?? 'lanjut';
  const roomTotalRounds = activeRoom?.totalRounds ?? DUEL_ROUNDS;
  const roomSeed = activeRoom?.seed ?? 0;

  const questions = useMemo(() => {
    if (!roomScope || !roomSeed) return [];
    const pool = buildAyahPool(index, roomScope);
    return generateQuizQuestionsFromPool(pool, roomGameType, roomTotalRounds, roomSeed);
  }, [index, roomScope, roomGameType, roomTotalRounds, roomSeed]);

  // Award coins & stars once when duel finishes
  useEffect(() => {
    if (!activeRoom || !isDuelRoomCompleted(activeRoom) || !authUser) return;
    if (rewardedRoomsRef.current.has(activeRoom.roomCode)) return;
    rewardedRoomsRef.current.add(activeRoom.roomCode);

    const isHost = activeRoom.hostUid === authUser.uid;
    const myScore = isHost ? activeRoom.hostScore : activeRoom.guestScore;
    const oppScore = isHost ? activeRoom.guestScore : activeRoom.hostScore;
    const myCorrect = isHost ? activeRoom.hostCorrect : activeRoom.guestCorrect;
    const oppCorrect = isHost ? activeRoom.guestCorrect : activeRoom.hostCorrect;
    const won = myScore > oppScore || (myScore === oppScore && myCorrect > oppCorrect);
    const coinsGain = won ? 15 : 8;

    if (won) {
      playSuccessFanfare(Boolean(player.snd));
    } else {
      playBeep(Boolean(player.snd), 580, 0.25, 'sine');
    }

    onUpdateProgress((prev) => ({
      ...prev,
      coins: prev.coins + coinsGain,
      stars: prev.stars + myScore,
    }));
  }, [activeRoom, authUser, onUpdateProgress, player.snd]);

  const isPlayingMatch = Boolean(
    isVerified && authUser && activeRoomCode && activeRoom && activeRoom.status === 'playing',
  );
  const myHostFlag = Boolean(authUser && activeRoom && activeRoom.hostUid === authUser.uid);
  const myMatchDone = Boolean(
    activeRoom &&
      (myHostFlag ? localFinished || activeRoom.hostFinished : localFinished || activeRoom.guestFinished),
  );
  const currentRoundQuestion = isPlayingMatch && !myMatchDone ? questions[roundIdx] : undefined;

  // Arm/reset per-question timer whenever a new active duel round begins
  useEffect(() => {
    if (!isPlayingMatch || myMatchDone || !currentRoundQuestion) {
      setRoundTimerArmed(false);
      return;
    }
    const dur = computeQuestionDurationSeconds(currentRoundQuestion, 2) ?? 20;
    setRoundTimeTotal(dur);
    setRoundTimeLeft(dur);
    setRoundTimerArmed(true);
    setTimedOutRound(false);
  }, [isPlayingMatch, myMatchDone, activeRoom?.roomCode, roundIdx, currentRoundQuestion]);

  // Countdown tick every 1 second during active question
  useEffect(() => {
    if (
      !isPlayingMatch ||
      myMatchDone ||
      !currentRoundQuestion ||
      !roundTimerArmed ||
      pickedOptIdx !== null
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setRoundTimeLeft((prev) => {
        if (prev <= 0) return 0;
        const next = prev - 1;
        if (next > 0 && next <= 5) {
          playBeep(Boolean(player.snd), next <= 2 ? 980 : 780, 0.05, 'sine');
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlayingMatch, myMatchDone, currentRoundQuestion, roundTimerArmed, pickedOptIdx, player.snd]);


  const handleCopy = async (kind: 'code' | 'link', roomCode: string) => {
    const text =
      kind === 'code'
        ? roomCode
        : `${window.location.origin}${window.location.pathname}?duel=${roomCode}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setErrorMsg(`Kode ruang duel: ${roomCode}`);
    }
  };

  const handleCreateRoom = async (overrideInvitedUid?: string) => {
    if (!authUser || !authUser.emailVerified) return;
    setErrorMsg(null);
    setInviteNotice(null);
    const seed = Math.floor(1 + Math.random() * 999999990);
    const pool = buildAyahPool(index, scope);
    const sample = generateQuizQuestionsFromPool(pool, gameType, DUEL_ROUNDS, seed);
    if (sample.length < 5) {
      setErrorMsg('Cakupan ayat ini belum cukup soal. Pilih Juz 30 atau Semua Juz.');
      return;
    }

    const targetInviteUid =
      overrideInvitedUid !== undefined ? overrideInvitedUid : invitedFriendUid;

    setBusy(true);
    try {
      const room = await createDuelRoom({
        user: authUser,
        player,
        gameType,
        scope,
        totalRounds: Math.min(DUEL_ROUNDS, sample.length),
        seed,
        invitedUid: targetInviteUid,
      });
      setInvitedFriendUid(targetInviteUid);
      setActiveRoomCode(room.roomCode);
      setActiveRoom(room);
      onClearInitialTarget?.();
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal membuat ruang duel.'));
    } finally {
      setBusy(false);
    }
  };

  const handleWaitingInviteFriend = async (
    roomCode: string,
    targetUid: string,
    targetName?: string,
  ) => {
    if (!authUser || !authUser.emailVerified) return;
    setErrorMsg(null);
    setInviteNotice(null);
    setInviteBusyUid(targetUid || '__open__');
    try {
      await updateDuelInvite({
        roomCode,
        hostUid: authUser.uid,
        invitedUid: targetUid,
      });
      setInviteNotice(
        targetUid
          ? `Undangan duel dikirim ke ${targetName ?? 'temanmu'}!`
          : 'Ruang dibuka untuk siapa saja dengan kode.',
      );
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal mengirim undangan duel.'));
    } finally {
      setInviteBusyUid(null);
    }
  };

  const handleJoinCodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || !authUser.emailVerified) return;
    const clean = normalizeRoomCode(joinCodeInput);
    if (clean.length < 6) {
      setErrorMsg('Masukkan kode ruang minimal 6 karakter (contoh: DQ4X9K).');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinDuelRoom({ roomCode: clean, user: authUser, player });
      setActiveRoomCode(room.roomCode);
      setActiveRoom(room);
      setJoinCodeInput('');
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal masuk ke ruang duel.'));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinExistingRoom = async (room: DuelRoom) => {
    if (!authUser || !authUser.emailVerified) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const joined = await joinDuelRoom({ roomCode: room.roomCode, user: authUser, player });
      setActiveRoomCode(joined.roomCode);
      setActiveRoom(joined);
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal masuk ke ruang duel.'));
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveOrCancel = async () => {
    const code = activeRoom?.roomCode ?? activeRoomCode;
    if (code && activeRoom && (activeRoom.status === 'waiting' || activeRoom.status === 'playing')) {
      try {
        await cancelOrLeaveDuel(code);
      } catch (err) {
        setErrorMsg(formatFirestoreErrorMessage(err, 'Gagal membatalkan ruang duel.'));
      }
    }
    resetLocalMatchState();
    setActiveRoomCode(null);
    setActiveRoom(null);
  };

  const persistProgressWithRetry = useCallback(
    async (payload: Parameters<typeof submitDuelProgress>[0], attempt = 0) => {
      lastProgressPayloadRef.current = payload;
      try {
        await submitDuelProgress(payload);
        if (lastProgressPayloadRef.current?.progress === payload.progress) {
          setSyncError(null);
        }
      } catch (err) {
        const roomStillActive =
          activeRoomRef.current?.roomCode === payload.roomCode &&
          activeRoomRef.current?.status === 'playing';
        if (!roomStillActive) return;

        if (attempt < 2) {
          window.setTimeout(() => {
            if (activeRoomRef.current?.roomCode === payload.roomCode) {
              void persistProgressWithRetry(payload, attempt + 1);
            }
          }, (attempt + 1) * 900);
          return;
        }
        setSyncError(
          formatFirestoreErrorMessage(
            err,
            'Skor belum tersimpan ke database. Tekan Kirim Ulang.',
          ),
        );
      }
    },
    [],
  );

  const handleManualRetrySync = async () => {
    const payload = lastProgressPayloadRef.current;
    if (!payload) return;
    setSyncRetrying(true);
    try {
      await submitDuelProgress(payload);
      setSyncError(null);
    } catch (err) {
      setSyncError(formatFirestoreErrorMessage(err, 'Masih gagal menyimpan skor ke database.'));
    } finally {
      setSyncRetrying(false);
    }
  };

  // Handle per-question timeout during active duel
  useEffect(() => {
    if (
      !isPlayingMatch ||
      myMatchDone ||
      !currentRoundQuestion ||
      !roundTimerArmed ||
      roundTimeLeft > 0 ||
      pickedOptIdx !== null ||
      !authUser ||
      !activeRoom
    ) {
      return;
    }

    setRoundTimerArmed(false);
    setTimedOutRound(true);
    setPickedOptIdx(-1);
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    }

    playBeep(Boolean(player.snd), 180, 0.25, 'square');
    setCombo(0);
    onUpdateProgress((prev) => ({ ...prev, bad: prev.bad + 1 }));

    const answeredCount = Math.min(questions.length, roundIdx + 1);
    const reachedEnd = answeredCount >= questions.length;

    void persistProgressWithRetry({
      roomCode: activeRoom.roomCode,
      uid: authUser.uid,
      score: localScore,
      correct: localCorrect,
      progress: answeredCount,
      finished: reachedEnd,
    });

    advanceTimerRef.current = window.setTimeout(() => {
      if (reachedEnd) {
        setLocalFinished(true);
      } else {
        setRoundIdx((r) => r + 1);
        setPickedOptIdx(null);
        setTimedOutRound(false);
      }
    }, 1250);
  }, [
    isPlayingMatch,
    myMatchDone,
    currentRoundQuestion,
    roundTimerArmed,
    roundTimeLeft,
    pickedOptIdx,
    authUser,
    activeRoom,
    player.snd,
    onUpdateProgress,
    questions.length,
    roundIdx,
    persistProgressWithRetry,
    localScore,
    localCorrect,
  ]);


  // --- AUTH GUARD ---
  if (!isVerified || !authUser) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onExit} aria-label="Kembali" className="ac-sq">
            ←
          </button>
          <h2 className="flex-1 text-center text-xl font-extrabold">Duel Qur’an — Main Bareng</h2>
          <div className="w-[46px]" />
        </div>

        <section className="ac-card mx-auto w-full max-w-[520px] space-y-3 text-center !p-5">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--soft)]">
            <Swords size={28} className="text-[var(--g)]" />
          </div>
          <h3 className="text-lg font-extrabold">
            {!authUser ? 'Masuk Akun Terlebih Dahulu' : 'Verifikasi Email Terlebih Dahulu'}
          </h3>
          <p className="text-sm font-bold leading-relaxed opacity-80">
            {!authUser
              ? 'Fitur Duel Qur’an menghubungkan pemain secara real-time lewat database. Masuk dengan Google (langsung aktif) atau daftar akun di menu Profil.'
              : 'Akun email perlu diverifikasi agar dapat terhubung ke database Duel Qur’an. Cek kotak masuk emailmu atau masuk dengan Google di menu Profil.'}
          </p>
          {onGoToProfile && (
            <button type="button" onClick={onGoToProfile} className="ac-btn w-full">
              <AppIcon name="user" size={18} />
              <span>Buka Tab Profil</span>
            </button>
          )}
        </section>
      </div>
    );
  }

  // --- LOADING ROOM ---
  if (activeRoomCode && !activeRoom && roomLoading) {
    return (
      <div className="mx-auto w-full max-w-[480px] space-y-3 pt-4">
        <section className="ac-card space-y-3 text-center !p-5">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--soft)]">
            <Swords size={28} className="animate-pulse text-[var(--g)]" />
          </div>
          <h2 className="text-lg font-extrabold">Menghubungkan Ruang {activeRoomCode}…</h2>
          <p className="text-xs font-bold opacity-80 sm:text-sm">
            Mengambil data ruang duel dari database secara real-time.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveRoomCode(null);
              setActiveRoom(null);
              setRoomLoading(false);
            }}
            className="ac-btn ac-btn--red w-full !min-h-10 !text-sm"
          >
            Batal &amp; Kembali ke Lobi
          </button>
        </section>
      </div>
    );
  }

  // --- ACTIVE DUEL ROOM ---
  if (activeRoomCode && activeRoom) {
    const isHost = activeRoom.hostUid === authUser.uid;
    const myScore = isHost
      ? Math.max(localScore, activeRoom.hostScore)
      : Math.max(localScore, activeRoom.guestScore);
    const myCorrect = isHost
      ? Math.max(localCorrect, activeRoom.hostCorrect)
      : Math.max(localCorrect, activeRoom.guestCorrect);
    const myProgress = isHost
      ? Math.max(roundIdx + (localFinished ? 1 : 0), activeRoom.hostProgress)
      : Math.max(roundIdx + (localFinished ? 1 : 0), activeRoom.guestProgress);
    const myDone = isHost ? localFinished || activeRoom.hostFinished : localFinished || activeRoom.guestFinished;

    const oppUid = isHost ? activeRoom.guestUid : activeRoom.hostUid;
    const oppName = isHost ? activeRoom.guestName || 'Menunggu Lawan…' : activeRoom.hostName;
    const oppChar = isHost ? activeRoom.guestChar : activeRoom.hostChar;
    const oppBot = isHost ? activeRoom.guestBot : activeRoom.hostBot;
    const oppHat = isHost ? activeRoom.guestHat : activeRoom.hostHat;
    const oppScore = isHost ? activeRoom.guestScore : activeRoom.hostScore;
    const oppCorrect = isHost ? activeRoom.guestCorrect : activeRoom.hostCorrect;
    const oppProgress = isHost ? activeRoom.guestProgress : activeRoom.hostProgress;
    const oppDone = isHost ? activeRoom.guestFinished : activeRoom.hostFinished;

    const gameMeta = GAME_CATALOG.find((g) => g.id === activeRoom.gameType) ?? GAME_CATALOG[0];

    // 1. Waiting Room
    if (activeRoom.status === 'waiting') {
      const invitedProfile = acceptedFriends.find((f) => f.uid === activeRoom.invitedUid);
      return (
        <div className="mx-auto w-full max-w-[560px] space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleLeaveOrCancel()}
              aria-label="Batalkan duel"
              className="ac-sq"
            >
              ✕
            </button>
            <div className="flex-1 text-center">
              <h2 className="text-lg font-extrabold sm:text-xl">Ruang Tunggu Duel</h2>
              <small className="text-xs font-bold opacity-80">
                {gameMeta.title} · {formatScopeLabel(activeRoom.scope)} · {activeRoom.totalRounds} Soal
              </small>
            </div>
            <div className="w-[46px]" />
          </div>

          <section className="ac-card space-y-4 text-center !p-5">
            <div className="flex items-center justify-center gap-5">
              <div className="grid justify-items-center gap-1">
                <BotAvatar
                  charIndex={activeRoom.hostChar}
                  colorIndex={activeRoom.hostBot}
                  hatIndex={activeRoom.hostHat}
                  uid={activeRoom.hostUid}
                  size={64}
                />
                <b className="max-w-[110px] truncate text-sm font-extrabold">{activeRoom.hostName}</b>
                <span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-[11px] font-extrabold text-[#166534]">
                  Siap
                </span>
              </div>

              <div className="grid h-11 w-11 place-items-center rounded-full bg-[#fff0b3] text-[#9a3412]">
                <Swords size={22} />
              </div>

              <div className="grid justify-items-center gap-1 opacity-75">
                {invitedProfile ? (
                  <BotAvatar
                    charIndex={invitedProfile.char}
                    colorIndex={invitedProfile.bot}
                    hatIndex={invitedProfile.hat}
                    uid={invitedProfile.uid}
                    size={64}
                  />
                ) : (
                  <div className="grid h-16 w-16 place-items-center rounded-full border-3 border-dashed border-[var(--g)] bg-[var(--soft)]">
                    <Users size={26} className="text-[var(--g)]" />
                  </div>
                )}
                <b className="max-w-[110px] truncate text-sm font-extrabold">
                  {invitedProfile?.displayName ?? 'Menunggu Teman'}
                </b>
                <span className="rounded-full bg-[var(--soft)] px-2 py-0.5 text-[11px] font-extrabold">
                  Menunggu…
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--soft)] p-3.5">
              <span className="block text-xs font-bold opacity-80">Kode Ruang Duel</span>
              <b className="mt-0.5 block font-mono text-3xl font-black tracking-widest text-[var(--gd)] dark:text-[#9ee067]">
                {activeRoom.roomCode}
              </b>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('code', activeRoom.roomCode)}
                  className="ac-btn ac-btn--blue !min-h-10 !rounded-xl !px-2.5 !py-1.5 !text-xs sm:!text-sm"
                >
                  {copiedType === 'code' ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedType === 'code' ? 'Kode Disalin' : 'Salin Kode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('link', activeRoom.roomCode)}
                  className="ac-btn !min-h-10 !rounded-xl !px-2.5 !py-1.5 !text-xs sm:!text-sm"
                >
                  {copiedType === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                  <span>{copiedType === 'link' ? 'Link Disalin' : 'Salin Link'}</span>
                </button>
              </div>
            </div>

            <p className="text-xs font-bold leading-relaxed opacity-80 sm:text-sm">
              {activeRoom.invitedUid
                ? `Tantangan sudah dikirim ke ${invitedProfile?.displayName ?? 'temanmu'}. Duel langsung dimulai saat ia bergabung!`
                : 'Ajak teman langsung dari Daftar Teman di bawah, atau bagikan kode/link di atas!'}
            </p>

            {inviteNotice && (
              <div
                role="status"
                className="rounded-xl border border-[#86efac] bg-[#dcfce7] px-3 py-1.5 text-xs font-extrabold text-[#166534]"
              >
                {inviteNotice}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#fca5a5] bg-[#fee2e2] px-3 py-1.5 text-xs font-extrabold text-[#991b1b]"
              >
                {errorMsg}
              </div>
            )}

            {/* Direct Friend Invite List inside Waiting Room */}
            {isHost && (
              <div className="space-y-2 rounded-2xl border-2 border-black/6 bg-[var(--soft)]/80 p-3 text-left dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <b className="flex items-center gap-1.5 text-xs font-extrabold sm:text-sm">
                    <Users size={16} className="text-[var(--g)]" />
                    <span>Ajak dari Daftar Teman ({acceptedFriends.length})</span>
                  </b>
                  {activeRoom.invitedUid && (
                    <button
                      type="button"
                      disabled={inviteBusyUid !== null}
                      onClick={() => void handleWaitingInviteFriend(activeRoom.roomCode, '')}
                      className="cursor-pointer text-xs font-extrabold text-[#2563eb] underline disabled:opacity-50 dark:text-[#7dd3fc]"
                    >
                      Buka untuk Semua
                    </button>
                  )}
                </div>

                {acceptedFriends.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--card)]/75 px-3 py-2 text-xs font-bold">
                    <span className="opacity-80">Belum ada teman di daftar temanmu.</span>
                    {onGoToProfile && (
                      <button
                        type="button"
                        onClick={onGoToProfile}
                        className="ac-pill cursor-pointer !px-2.5 !py-1 !text-xs"
                      >
                        <UserPlus size={13} />
                        <span>Tambah Teman</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                    {acceptedFriends.map((friend) => {
                      const isInvited = activeRoom.invitedUid === friend.uid;
                      const isBusyFriend = inviteBusyUid === friend.uid;
                      return (
                        <div
                          key={`wait-friend-${friend.uid}`}
                          className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 ${
                            isInvited
                              ? 'border-2 border-[var(--g)] bg-[var(--dn)]/80'
                              : 'bg-[var(--card)]/85'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <BotAvatar
                              charIndex={friend.char}
                              colorIndex={friend.bot}
                              hatIndex={friend.hat}
                              uid={friend.uid}
                              size={34}
                            />
                            <div className="min-w-0">
                              <b className="block truncate text-xs font-extrabold sm:text-sm">
                                {friend.displayName}
                              </b>
                              <small className="block truncate text-[11px] font-bold opacity-75">
                                {friend.friendCode} · {friend.streak} hr streak
                              </small>
                            </div>
                          </div>

                          {isInvited ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#dcfce7] px-2.5 py-1 text-xs font-extrabold text-[#166534]">
                              <Check size={13} />
                              <span>Diundang</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={inviteBusyUid !== null}
                              onClick={() =>
                                void handleWaitingInviteFriend(
                                  activeRoom.roomCode,
                                  friend.uid,
                                  friend.displayName,
                                )
                              }
                              className="ac-btn ac-btn--orange shrink-0 !min-h-8 !rounded-xl !px-2.5 !py-1 !text-xs"
                            >
                              <Swords size={13} />
                              <span>{isBusyFriend ? '…' : 'Ajak'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleLeaveOrCancel()}
              className="ac-btn ac-btn--red w-full !min-h-11 !text-sm"
            >
              Batalkan Ruang Duel
            </button>
          </section>
        </div>
      );
    }

    // 2. Cancelled Room
    if (activeRoom.status === 'cancelled') {
      return (
        <div className="mx-auto w-full max-w-[460px] space-y-3 pt-4">
          <section className="ac-card space-y-3 text-center !p-5">
            <h2 className="text-xl font-extrabold">Duel Dibatalkan</h2>
            <p className="text-sm font-bold opacity-80">
              Ruang duel {activeRoom.roomCode} telah dibatalkan atau salah satu pemain keluar.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveRoomCode(null);
                setActiveRoom(null);
              }}
              className="ac-btn w-full"
            >
              Kembali ke Lobi Duel
            </button>
          </section>
        </div>
      );
    }

    // 3. Playing / Finished Arena
    const currentQ = questions[roundIdx];
    const isFinished = isDuelRoomCompleted(activeRoom);
    const won = myScore > oppScore || (myScore === oppScore && myCorrect > oppCorrect);
    const isDraw = myScore === oppScore && myCorrect === oppCorrect;

    const handlePickOption = (optIdx: number) => {
      if (!currentQ || pickedOptIdx !== null || myDone || isFinished) return;
      const opt = currentQ.options[optIdx];
      setPickedOptIdx(optIdx);
      setRoundTimerArmed(false);
      setTimedOutRound(false);
      if (audioRef.current) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      }

      let nextScore = localScore;
      let nextCorrect = localCorrect;
      let nextCombo = combo;

      if (opt.isCorrect) {
        nextCombo = combo + 1;
        const speedPts =
          roundTimeTotal > 0 && roundTimeLeft > 0
            ? Math.max(1, Math.round((roundTimeLeft / roundTimeTotal) * 10))
            : 0;
        const gain = 20 + Math.min(nextCombo, 5) * 5 + speedPts;
        nextScore = localScore + gain;
        nextCorrect = localCorrect + 1;
        playBeep(Boolean(player.snd), 660 + nextCombo * 25, 0.14, 'sine');
        setCombo(nextCombo);
        setLocalScore(nextScore);
        setLocalCorrect(nextCorrect);
        onUpdateProgress((prev) => ({ ...prev, ok: prev.ok + 1 }));
      } else {
        nextCombo = 0;
        playBeep(Boolean(player.snd), 180, 0.24, 'square');
        setCombo(0);
        onUpdateProgress((prev) => ({ ...prev, bad: prev.bad + 1 }));
      }

      const answeredCount = Math.min(questions.length, roundIdx + 1);
      const reachedEnd = answeredCount >= questions.length;

      void persistProgressWithRetry({
        roomCode: activeRoom.roomCode,
        uid: authUser.uid,
        score: nextScore,
        correct: nextCorrect,
        progress: answeredCount,
        finished: reachedEnd,
      });

      advanceTimerRef.current = window.setTimeout(() => {
        if (reachedEnd) {
          setLocalFinished(true);
        } else {
          setRoundIdx((r) => r + 1);
          setPickedOptIdx(null);
          setTimedOutRound(false);
        }
      }, opt.isCorrect ? 850 : 1250);
    };

    const handleToggleAudio = () => {
      if (!currentQ || !audioRef.current) return;
      const audio = audioRef.current;
      if (isPlayingAudio) {
        audio.pause();
        setIsPlayingAudio(false);
        return;
      }
      audio.src = getAyahAudioUrl(currentQ.surah, currentQ.ayah, player.qari);
      setIsPlayingAudio(true);
      audio.play().catch(() => setIsPlayingAudio(false));
    };

    return (
      <div className="flex flex-col gap-2.5">
        <audio
          ref={audioRef}
          preload="none"
          onEnded={() => setIsPlayingAudio(false)}
          onError={() => setIsPlayingAudio(false)}
        />

        {/* Sticky Duel Header + Live 1v1 Scoreboard */}
        <div className="sticky top-[58px] z-20 space-y-2 rounded-[22px] border-2 border-white/75 bg-[var(--card)]/92 p-2.5 shadow-[0_4px_0_rgba(0,0,0,0.06)] backdrop-blur-md sm:top-[66px] lg:top-[76px] dark:border-white/15">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleLeaveOrCancel()}
              aria-label="Keluar Duel"
              className="ac-sq !h-10 !w-10 !text-base"
            >
              ✕
            </button>
            <div className="min-w-0 flex-1 text-center leading-tight">
              <b className="block truncate text-base font-extrabold sm:text-lg">
                Duel Qur’an · {gameMeta.title}
              </b>
              <small className="block truncate text-xs font-bold opacity-80 tabular-nums">
                Ruang {activeRoom.roomCode} · Soal {Math.min(roundIdx + 1, questions.length)}/{questions.length}
              </small>
            </div>
            {!myDone && !isFinished && currentQ && (
              <span
                className={`ac-pill !px-2.5 !py-0.5 !text-xs tabular-nums sm:!text-sm ${
                  roundTimeLeft <= 5
                    ? 'animate-pulse !border-[#fca5a5] !bg-[#fee2e2] !text-[#b91c1c]'
                    : '!bg-[#ede9fe] !text-[#5b21b6] dark:!bg-[#4c1d95]/70 dark:!text-[#ede9fe]'
                }`}
                title="Sisa waktu soal duel"
              >
                <AppIcon name="timer" size={14} />
                <span>{roundTimeLeft}d</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => onUpdateProgress((p) => ({ ...p, snd: p.snd ? 0 : 1 }))}
              aria-label="Suara"
              className="ac-sq !h-10 !w-10"
            >
              <AppIcon name={player.snd ? 'spk' : 'mute'} size={20} />
            </button>
          </div>

          {!myDone && !isFinished && currentQ && roundTimeTotal > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  roundTimeLeft <= 5
                    ? 'bg-[#ef4444]'
                    : roundTimeLeft <= roundTimeTotal * 0.4
                      ? 'bg-[#f59e0b]'
                      : 'bg-[#8b5cf6]'
                }`}
                style={{
                  width: `${Math.min(100, Math.max(0, (roundTimeLeft / roundTimeTotal) * 100))}%`,
                }}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2 rounded-2xl border-2 border-[var(--g)] bg-[var(--soft)]/80 p-2">
              <BotAvatar
                charIndex={player.char}
                colorIndex={player.bot}
                hatIndex={player.hat}
                uid={authUser.uid}
                size={38}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <b className="truncate text-xs font-extrabold sm:text-sm">Kamu</b>
                  <span className="text-xs font-black text-[var(--gd)] dark:text-[#9ee067] tabular-nums sm:text-sm">
                    {formatIdNumber(myScore)}
                  </span>
                </div>
                <div className="ac-bar mt-1 !h-2">
                  <i style={{ width: `${(myProgress / Math.max(1, activeRoom.totalRounds)) * 100}%` }} />
                </div>
                <small className="block text-[11px] font-bold opacity-75 tabular-nums">
                  {myDone ? 'Selesai!' : `${myProgress}/${activeRoom.totalRounds} soal`}
                </small>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border-2 border-[#63b2f2] bg-[var(--soft)]/80 p-2">
              <BotAvatar
                charIndex={oppChar}
                colorIndex={oppBot}
                hatIndex={oppHat}
                uid={oppUid || undefined}
                size={38}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <b className="truncate text-xs font-extrabold sm:text-sm">{oppName}</b>
                  <span className="text-xs font-black text-[#2563eb] dark:text-[#7dd3fc] tabular-nums sm:text-sm">
                    {formatIdNumber(oppScore)}
                  </span>
                </div>
                <div className="ac-bar mt-1 !h-2">
                  <i
                    style={{
                      width: `${(oppProgress / Math.max(1, activeRoom.totalRounds)) * 100}%`,
                      background: 'linear-gradient(180deg, #63b2f2, #3b82f6)',
                    }}
                  />
                </div>
                <small className="block text-[11px] font-bold opacity-75 tabular-nums">
                  {oppDone ? 'Selesai!' : `${oppProgress}/${activeRoom.totalRounds} soal`}
                </small>
              </div>
            </div>
          </div>
        </div>

        {/* Question / Waiting / Result Body */}
        <div className="pb-4 space-y-2.5">
          {syncError && (
            <div
              role="alert"
              className="mx-auto flex max-w-[540px] flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#fca5a5] bg-[#fee2e2] px-3.5 py-2 text-xs font-extrabold text-[#991b1b] sm:text-sm"
            >
              <span>{syncError}</span>
              <button
                type="button"
                disabled={syncRetrying}
                onClick={() => void handleManualRetrySync()}
                className="ac-btn ac-btn--red !min-h-8 !rounded-xl !px-3 !py-1 !text-xs"
              >
                {syncRetrying ? 'Menyimpan…' : 'Kirim Ulang'}
              </button>
            </div>
          )}

          {myDone && !isFinished ? (
            <section className="ac-card mx-auto mt-3 max-w-[460px] space-y-3 text-center !p-5">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--soft)]">
                <AppIcon name="timer" size={30} />
              </div>
              <h3 className="text-xl font-extrabold">Kamu Sudah Selesai!</h3>
              <p className="text-sm font-bold opacity-85">
                Skormu: <b>{formatIdNumber(myScore)}</b> ({myCorrect}/{activeRoom.totalRounds} benar).
                Menunggu <b>{oppName}</b> menyelesaikan soal ({oppProgress}/{activeRoom.totalRounds})…
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    resetLocalMatchState();
                    setActiveRoomCode(null);
                    setActiveRoom(null);
                  }}
                  className="ac-btn ac-btn--blue !min-h-10 !text-xs sm:!text-sm"
                >
                  Kembali ke Lobi
                </button>
                <button
                  type="button"
                  onClick={() => void handleLeaveOrCancel()}
                  className="ac-btn ac-btn--red !min-h-10 !text-xs sm:!text-sm"
                >
                  Tutup Ruang
                </button>
              </div>
            </section>
          ) : currentQ && !isFinished ? (
            <div className="space-y-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4 lg:space-y-0">
              <section className="ac-page space-y-2.5 !p-4 lg:col-span-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[var(--gd)] dark:text-[#9ee067] sm:text-sm">
                    {currentQ.promptLabel}
                  </span>
                  {(() => {
                    const audioLocked = Boolean(
                      currentQ.revealAudioOnlyAfterPick && pickedOptIdx === null,
                    );
                    return (
                      <button
                        type="button"
                        disabled={audioLocked}
                        title={
                          audioLocked
                            ? 'Audio tersedia setelah menjawab agar tidak membocorkan jawaban'
                            : 'Dengarkan bacaan ayat'
                        }
                        onClick={handleToggleAudio}
                        className={`ac-pill !px-2.5 !py-0.5 !text-xs ${
                          audioLocked
                            ? 'cursor-not-allowed opacity-50'
                            : isPlayingAudio
                              ? 'cursor-pointer !bg-[#4a9be0] !text-white'
                              : 'cursor-pointer'
                        }`}
                      >
                        <AppIcon name={isPlayingAudio ? 'pause' : 'spk'} size={14} />
                        <span>
                          {audioLocked ? 'Setelah Jawab' : isPlayingAudio ? 'Jeda' : 'Dengar'}
                        </span>
                      </button>
                    );
                  })()}
                </div>

                <div
                  dir="rtl"
                  style={{ wordSpacing: '0.24em' }}
                  className="font-uth rounded-2xl bg-[var(--soft)]/70 px-3 py-3 text-center text-[24px] leading-[2] sm:text-[26px]"
                >
                  {currentQ.arabicPrompt && <span>{currentQ.arabicPrompt}</span>}
                  {(currentQ.blankLabel || currentQ.maskedTail) && (
                    <span className="mx-1.5 inline-block rounded-xl border-2 border-dashed border-[#9bc86a] bg-[#7cb518]/15 px-3 py-0.5 font-display text-sm font-extrabold text-[var(--gd)] align-middle dark:text-[#9ee067]">
                      {currentQ.blankLabel ?? '… ujung ayat …'}
                    </span>
                  )}
                  {currentQ.arabicAfter && <span>{currentQ.arabicAfter}</span>}
                </div>

                {pickedOptIdx !== null && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-bold sm:text-sm ${
                      !timedOutRound && currentQ.options[pickedOptIdx]?.isCorrect
                        ? 'bg-[#dcfce7] text-[#166534] dark:bg-[#14532d]/60 dark:text-[#bbf7d0]'
                        : 'bg-[#fee2e2] text-[#991b1b] dark:bg-[#7f1d1d]/50 dark:text-[#fecaca]'
                    }`}
                  >
                    {timedOutRound
                      ? 'Waktu habis! '
                      : currentQ.options[pickedOptIdx]?.isCorrect
                        ? 'Benar! '
                        : 'Kurang tepat. '}
                    {currentQ.answerInfo}
                  </div>
                )}
              </section>

              <div
                className={`grid gap-2.5 lg:col-span-6 ${
                  currentQ.compactGridOptions ? 'grid-cols-2' : ''
                }`}
              >
                {currentQ.options.map((opt, idx) => {
                  const isPicked = pickedOptIdx === idx;
                  const revealed = pickedOptIdx !== null;
                  let borderStyle = 'border-white/80 dark:border-white/15';
                  let bgStyle = 'bg-[var(--card)]';

                  if (revealed) {
                    if (opt.isCorrect) {
                      borderStyle = 'border-[#43c463]';
                      bgStyle = 'bg-[#dcfce7] dark:bg-[#14532d]/60';
                    } else if (isPicked && !opt.isCorrect) {
                      borderStyle = 'border-[#e5484d]';
                      bgStyle = 'bg-[#fee2e2] dark:bg-[#7f1d1d]/55 animate-shake';
                    }
                  }

                  return (
                    <button
                      key={`${roundIdx}-${opt.id}-${idx}`}
                      type="button"
                      disabled={revealed}
                      onClick={() => handlePickOption(idx)}
                      dir={opt.isRtl ? 'rtl' : 'ltr'}
                      style={opt.isRtl ? { wordSpacing: '0.24em' } : undefined}
                      className={`w-full cursor-pointer rounded-[22px] border-2 px-4 py-3 shadow-[0_4px_0_rgba(0,0,0,0.08)] transition active:translate-y-0.5 disabled:cursor-default ${borderStyle} ${bgStyle} ${
                        opt.isRtl
                          ? currentQ.compactGridOptions
                            ? 'font-uth text-center text-[24px] leading-[1.85] sm:text-[26px]'
                            : 'font-uth text-right text-[24px] leading-[1.85] sm:text-[26px]'
                          : 'text-left text-[15px] font-bold leading-snug sm:text-base'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="block">{opt.label}</span>
                          {opt.subLabel && (
                            <small className="font-uth mt-0.5 block text-[20px] leading-[1.65] opacity-80 sm:text-[22px]">
                              {opt.subLabel}
                            </small>
                          )}
                        </div>
                        {revealed && opt.isCorrect && (
                          <AppIcon name="check" size={22} className="shrink-0" />
                        )}
                        {revealed && isPicked && !opt.isCorrect && (
                          <AppIcon name="cross" size={22} className="shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Finished Result Modal */}
        {isFinished && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-xs">
            {(won || isDraw) &&
              Array.from({ length: 28 }, (_, i) => (
                <i
                  key={i}
                  className="confetti-piece"
                  style={{
                    left: `${(i * 3.5) % 100}%`,
                    background: BOT_COLORS[i % BOT_COLORS.length],
                    animationDelay: `${(i % 7) * 0.1}s`,
                  }}
                />
              ))}

            <div className="ac-card w-[min(390px,100%)] space-y-3 !rounded-[32px] !border-[3px] !border-white !p-6 text-center">
              <div className="flex items-center justify-center gap-4">
                <div className="grid justify-items-center">
                  <BotAvatar
                    charIndex={player.char}
                    colorIndex={player.bot}
                    hatIndex={player.hat}
                    uid={authUser.uid}
                    size={68}
                  />
                  <small className="mt-1 max-w-[100px] truncate text-xs font-extrabold">Kamu</small>
                  <b className="text-lg font-black text-[var(--gd)] dark:text-[#9ee067] tabular-nums">
                    {formatIdNumber(myScore)}
                  </b>
                  <small className="text-[11px] font-bold opacity-75">
                    {myCorrect}/{activeRoom.totalRounds} benar
                  </small>
                </div>

                <div className="grid h-10 w-10 place-items-center rounded-full bg-[#fff0b3] text-[#9a3412]">
                  <Swords size={20} />
                </div>

                <div className="grid justify-items-center">
                  <BotAvatar
                    charIndex={oppChar}
                    colorIndex={oppBot}
                    hatIndex={oppHat}
                    uid={oppUid || undefined}
                    size={68}
                  />
                  <small className="mt-1 max-w-[100px] truncate text-xs font-extrabold">{oppName}</small>
                  <b className="text-lg font-black text-[#2563eb] dark:text-[#7dd3fc] tabular-nums">
                    {formatIdNumber(oppScore)}
                  </b>
                  <small className="text-[11px] font-bold opacity-75">
                    {oppCorrect}/{activeRoom.totalRounds} benar
                  </small>
                </div>
              </div>

              <h2 className="text-[28px] leading-tight font-extrabold">
                {won ? 'Menang Duel!' : isDraw ? 'Hasil Seri!' : 'Hampir Menang!'}
              </h2>
              <p className="flex items-center justify-center gap-3 text-sm font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="star" size={18} /> +{myScore} Bintang
                </span>
                <span className="inline-flex items-center gap-1">
                  <AppIcon name="coin" size={18} /> +{won ? 15 : 8} Koin
                </span>
              </p>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    resetLocalMatchState();
                    setActiveRoomCode(null);
                    setActiveRoom(null);
                  }}
                  className="ac-btn w-full"
                >
                  Main Duel Lagi
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="ac-btn ac-btn--blue w-full"
                >
                  Kembali ke Mini Game
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- DUEL LOBBY ---
  const nowMs = Date.now();
  const incomingInvites = myDuels.filter(
    (r) => !dismissedRoomCodes[r.roomCode] && isIncomingDuelInvite(r, authUser.uid, nowMs),
  );
  const myActiveRooms = myDuels.filter(
    (r) => !dismissedRoomCodes[r.roomCode] && isActiveDuelRoomForUser(r, authUser.uid, nowMs),
  );
  const recentMatches = myDuels.filter((r) => isDuelRoomCompleted(r)).slice(0, 4);

  return (
    <div className="space-y-3">
      {/* Sticky Lobby Header */}
      <div className="sticky top-[56px] z-20 flex items-center gap-2 rounded-2xl bg-[var(--card)]/90 px-2.5 py-1.5 backdrop-blur-md shadow-[0_3px_0_rgba(0,0,0,0.06)] sm:top-[64px] lg:top-[74px]">
        <button type="button" onClick={onExit} aria-label="Kembali" className="ac-sq !h-10 !w-10">
          ←
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-lg font-extrabold sm:text-xl">Duel Qur’an — Main Bareng</h2>
          <small className="block truncate text-xs font-bold opacity-75">
            Adu cepat &amp; tepat ayat Al-Qur’an 1 lawan 1 real-time
          </small>
        </div>
        <div className="w-10" />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#fca5a5] bg-[#fee2e2] px-3.5 py-2 text-xs font-extrabold text-[#991b1b] sm:text-sm"
        >
          <span className="flex-1 text-center">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Tutup pemberitahuan"
            className="shrink-0 cursor-pointer rounded-lg px-1.5 py-0.5 text-sm leading-none hover:bg-[#fca5a5]/35"
          >
            ✕
          </button>
        </div>
      )}

      {/* Active / Incoming Invites */}
      {(incomingInvites.length > 0 || myActiveRooms.length > 0) && (
        <section className="ac-card space-y-2 border-2 border-[#fbbf24]">
          <b className="flex items-center gap-1.5 text-sm font-extrabold sm:text-base">
            <Swords size={18} className="text-[#f59e0b]" />
            <span>Tantangan &amp; Ruang Aktif</span>
          </b>
          <div className="space-y-2">
            {incomingInvites.map((room) => (
              <div
                key={`inv-${room.roomCode}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] p-2.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <BotAvatar
                    charIndex={room.hostChar}
                    colorIndex={room.hostBot}
                    hatIndex={room.hostHat}
                    uid={room.hostUid}
                    size={40}
                  />
                  <div className="min-w-0">
                    <b className="block truncate text-sm font-extrabold">
                      {room.hostName} menantangmu!
                    </b>
                    <small className="block text-xs font-bold opacity-80">
                      {GAME_CATALOG.find((g) => g.id === room.gameType)?.title} ·{' '}
                      {formatScopeLabel(room.scope)}
                    </small>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleJoinExistingRoom(room)}
                    className="ac-btn !min-h-9 !rounded-xl !px-3 !py-1 !text-xs sm:!text-sm"
                  >
                    Terima Duel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setErrorMsg(null);
                      if (room.invitedUid !== authUser.uid) {
                        setDismissedRoomCodes((prev) => ({ ...prev, [room.roomCode]: true }));
                        return;
                      }
                      void cancelOrLeaveDuel(room.roomCode).catch((err) => {
                        setErrorMsg(
                          formatFirestoreErrorMessage(err, 'Gagal menolak undangan duel.'),
                        );
                      });
                    }}
                    className="ac-btn ac-btn--red !min-h-9 !rounded-xl !px-2.5 !py-1 !text-xs"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            ))}

            {myActiveRooms.map((room) => (
              <div
                key={`act-${room.roomCode}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-extrabold">
                    Ruang {room.roomCode} ({room.status === 'waiting' ? 'Menunggu Lawan' : 'Sedang Main'})
                  </b>
                  <small className="block truncate text-xs font-bold opacity-80">
                    {GAME_CATALOG.find((g) => g.id === room.gameType)?.title} ·{' '}
                    {formatScopeLabel(room.scope)}
                  </small>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setActiveRoomCode(room.roomCode);
                    }}
                    className="ac-btn ac-btn--blue !min-h-9 !rounded-xl !px-3 !py-1 !text-xs sm:!text-sm"
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    aria-label={`Tutup ruang ${room.roomCode}`}
                    onClick={() => {
                      setErrorMsg(null);
                      setDismissedRoomCodes((prev) => ({ ...prev, [room.roomCode]: true }));
                      void cancelOrLeaveDuel(room.roomCode).catch((err) => {
                        setErrorMsg(
                          formatFirestoreErrorMessage(err, 'Gagal menutup ruang duel.'),
                        );
                      });
                    }}
                    className="ac-btn ac-btn--red !min-h-9 !rounded-xl !px-2.5 !py-1 !text-xs"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-3 lg:grid-cols-12 lg:items-start lg:gap-4">
        {/* Create Room */}
        <section className="ac-card space-y-3 lg:col-span-7">
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#d9f5d0] dark:bg-white/10">
              <Swords size={20} className="text-[var(--gd)] dark:text-[#9ee067]" />
            </span>
            <div>
              <b className="block text-base font-extrabold">Buat Ruang Main Bareng</b>
              <small className="block text-xs font-bold opacity-75">
                {DUEL_ROUNDS} soal sama persis untuk kedua pemain
              </small>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold opacity-80">1. Jenis Kuis Duel</span>
            <div className="grid grid-cols-2 gap-2">
              {GAME_CATALOG.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGameType(g.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-2.5 py-2 text-left text-xs font-extrabold transition sm:text-sm ${
                    gameType === g.id
                      ? 'border-[var(--g)] bg-[var(--dn)] text-[var(--gd)] dark:text-[#b9f39a]'
                      : 'border-transparent bg-[var(--soft)] opacity-85'
                  }`}
                >
                  <AppIcon name={g.icon} size={18} className="shrink-0" />
                  <span className="truncate">{g.title}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1 text-xs font-extrabold">
            <span className="opacity-80">2. Cakupan Ayat</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="h-10 rounded-xl border-2 border-[var(--g)] bg-[var(--card)] px-2.5 text-sm font-extrabold text-[var(--ink)]"
            >
              <option value="juz30">Juz 30 (&apos;Amma)</option>
              <option value="juz1_5">Juz 1 – 5</option>
              <option value="all">Semua 30 Juz</option>
              {Array.from({ length: 30 }, (_, i) => (
                <option key={i + 1} value={`juz:${i + 1}`}>
                  Juz {i + 1} ({SURAHS[index.juzStarts[i][0] - 1]?.id ?? ''})
                </option>
              ))}
            </select>
          </label>

          {/* 3. Visual Friends List Picker for Duel Invite */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold opacity-80">
                3. Ajak Teman dari Daftar Teman
              </span>
              {invitedFriendUid && (
                <button
                  type="button"
                  onClick={() => setInvitedFriendUid('')}
                  className="cursor-pointer text-xs font-extrabold text-[#2563eb] underline dark:text-[#7dd3fc]"
                >
                  Pilih Ruang Terbuka
                </button>
              )}
            </div>

            {acceptedFriends.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] p-3 text-xs font-bold">
                <span className="opacity-85">
                  Belum ada teman tersimpan. Kamu tetap bisa buat ruang terbuka dengan kode, atau tambah teman dulu.
                </span>
                {onGoToProfile && (
                  <button
                    type="button"
                    onClick={onGoToProfile}
                    className="ac-btn ac-btn--blue !min-h-8 !rounded-xl !px-3 !py-1 !text-xs"
                  >
                    <UserPlus size={14} />
                    <span>Tambah Teman</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setInvitedFriendUid('')}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 text-left text-xs font-extrabold transition sm:text-sm ${
                    invitedFriendUid === ''
                      ? 'border-[var(--g)] bg-[var(--dn)] text-[var(--gd)] dark:text-[#b9f39a]'
                      : 'border-transparent bg-[var(--soft)] opacity-85'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Users size={16} />
                    <span>Ruang Terbuka (Siapa saja pakai kode/link)</span>
                  </span>
                  {invitedFriendUid === '' && <Check size={16} />}
                </button>

                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                  {acceptedFriends.map((friend) => {
                    const selected = invitedFriendUid === friend.uid;
                    return (
                      <div
                        key={`pick-friend-${friend.uid}`}
                        className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-2.5 py-2 transition ${
                          selected
                            ? 'border-[var(--g)] bg-[var(--dn)]/80'
                            : 'border-transparent bg-[var(--soft)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setInvitedFriendUid(selected ? '' : friend.uid)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                        >
                          <BotAvatar
                            charIndex={friend.char}
                            colorIndex={friend.bot}
                            hatIndex={friend.hat}
                            uid={friend.uid}
                            size={36}
                          />
                          <div className="min-w-0">
                            <b className="block truncate text-xs font-extrabold sm:text-sm">
                              {friend.displayName}
                            </b>
                            <small className="block truncate text-[11px] font-bold opacity-75">
                              {friend.friendCode} · {formatIdNumber(friend.stars)} ★
                            </small>
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCreateRoom(friend.uid)}
                          className="ac-btn ac-btn--orange shrink-0 !min-h-8 !rounded-xl !px-2.5 !py-1 !text-xs"
                          title={`Langsung buat ruang duel dan undang ${friend.displayName}`}
                        >
                          <Swords size={13} />
                          <span>Ajak Duel</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {(() => {
            const selectedFriend = acceptedFriends.find((f) => f.uid === invitedFriendUid);
            return (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateRoom()}
                className="ac-btn w-full !text-base"
              >
                <Swords size={19} />
                <span>
                  {busy
                    ? 'Membuat Ruang…'
                    : selectedFriend
                      ? `Buat Ruang & Ajak ${selectedFriend.displayName}`
                      : 'Buat Ruang Duel Terbuka'}
                </span>
              </button>
            );
          })()}
        </section>

        {/* Join Room + History */}
        <div className="space-y-3 lg:col-span-5">
          <section className="ac-card space-y-2.5">
            <b className="flex items-center gap-1.5 text-base font-extrabold">
              <Users size={18} className="text-[#4a9be0]" />
              <span>Gabung Kode Ruang</span>
            </b>
            <p className="text-xs font-bold opacity-80 sm:text-sm">
              Punya kode ruang dari teman? Masukkan kodenya di bawah untuk langsung tanding!
            </p>
            <form onSubmit={(e) => void handleJoinCodeSubmit(e)} className="flex gap-2">
              <input
                type="text"
                maxLength={8}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="Contoh: DQ4X9K"
                className="ac-srch min-w-0 flex-1 !py-2 !text-base uppercase"
              />
              <button
                type="submit"
                disabled={busy}
                className="ac-btn ac-btn--blue shrink-0 !min-h-[44px] !rounded-2xl !px-4 !text-sm"
              >
                {busy ? '…' : 'Gabung'}
              </button>
            </form>
          </section>

          {recentMatches.length > 0 && (
            <section className="ac-card space-y-2">
              <b className="block text-sm font-extrabold">Riwayat Duel Terakhir</b>
              <div className="space-y-1.5">
                {recentMatches.map((m) => {
                  const isHost = m.hostUid === authUser.uid;
                  const myS = isHost ? m.hostScore : m.guestScore;
                  const oppS = isHost ? m.guestScore : m.hostScore;
                  const oppN = isHost ? m.guestName : m.hostName;
                  const outcome = myS > oppS ? 'Menang' : myS === oppS ? 'Seri' : 'Kalah';
                  return (
                    <div
                      key={`hist-${m.roomCode}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[var(--soft)] px-3 py-2 text-xs font-bold"
                    >
                      <span className="truncate">vs {oppN || 'Lawan'}</span>
                      <span className="shrink-0 tabular-nums">
                        {myS} - {oppS} ·{' '}
                        <b
                          className={
                            outcome === 'Menang'
                              ? 'text-[#16a34a]'
                              : outcome === 'Seri'
                                ? 'text-[#d97706]'
                                : 'text-[#dc2626]'
                          }
                        >
                          {outcome}
                        </b>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
