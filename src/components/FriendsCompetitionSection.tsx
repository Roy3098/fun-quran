import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Link2,
  RefreshCw,
  Search,
  Swords,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { cancelOrLeaveDuel, subscribeMyDuels, type DuelRoom } from '../lib/duels';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import {
  acceptFriendRequest,
  deriveFriendCode,
  findUserByFriendCode,
  loadFriendsAndRequests,
  loadGlobalLeaderboard,
  normalizeFriendCode,
  removeOrDeclineFriend,
  sendFriendRequest,
  subscribeFriendsAndRequests,
  subscribeGlobalLeaderboard,
  syncPublicProfile,
  type FriendRelation,
  type PublicProfile,
} from '../lib/friends';
import { formatIdNumber, getCurrentStreak } from '../lib/progress';
import { GAME_CATALOG, formatScopeLabel } from '../lib/quiz';
import type { PlayerState } from '../types/quran';
import { AppIcon } from './AppIcon';
import { BotAvatar } from './BotAvatar';

interface FriendsCompetitionSectionProps {
  authUser: User | null;
  player: PlayerState;
  initialAddCode?: string | null;
  onClearInitialAddCode?: () => void;
  onGoToAccountTab: () => void;
  onChallengeFriend?: (friend: PublicProfile) => void;
  onOpenDuelRoom?: (roomCode: string) => void;
  onOpenDuelLobby?: () => void;
}

type LeaderboardScope = 'friends' | 'global';
type CompetitionMetric = 'stars' | 'hd' | 'streak';

export function FriendsCompetitionSection({
  authUser,
  player,
  initialAddCode,
  onClearInitialAddCode,
  onGoToAccountTab,
  onChallengeFriend,
  onOpenDuelRoom,
  onOpenDuelLobby,
}: FriendsCompetitionSectionProps) {
  const [serverProfile, setServerProfile] = useState<PublicProfile | null>(null);
  const [relations, setRelations] = useState<FriendRelation[]>([]);
  const [globalBoard, setGlobalBoard] = useState<PublicProfile[]>([]);
  const [myDuels, setMyDuels] = useState<DuelRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [scope, setScope] = useState<LeaderboardScope>('friends');
  const [metric, setMetric] = useState<CompetitionMetric>('stars');

  const [codeInput, setCodeInput] = useState('');
  const [searchResult, setSearchResult] = useState<PublicProfile | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);

  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const playerRef = useRef(player);
  playerRef.current = player;
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const autoSearchedCodeRef = useRef<string | null>(null);

  const isVerified = Boolean(authUser && authUser.emailVerified);

  // Combine persisted friendCode/visibility with instant live local stats so UI never flickers on stat changes
  const myProfile = useMemo<PublicProfile | null>(() => {
    if (!authUser || !authUser.emailVerified) return null;
    return {
      uid: authUser.uid,
      displayName: (player.name.trim() || authUser.displayName?.trim() || 'Sahabat Quran').slice(0, 24),
      friendCode: serverProfile?.friendCode ?? deriveFriendCode(authUser.uid),
      char: player.char,
      bot: player.bot,
      hat: player.hat,
      stars: player.stars,
      pd: player.pd,
      hd: player.hd,
      ok: player.ok,
      streak: getCurrentStreak(player),
      bc: player.bc,
      showInLeaderboard: serverProfile?.showInLeaderboard ?? true,
    };
  }, [authUser, player, serverProfile]);

  const manualRefresh = useCallback(async () => {
    const user = authUserRef.current;
    if (!user || !user.emailVerified) return;
    setLoading(true);
    setFeedback(null);
    try {
      const [synced, rels, global] = await Promise.all([
        syncPublicProfile(user, playerRef.current),
        loadFriendsAndRequests(user.uid),
        loadGlobalLeaderboard(),
      ]);
      setServerProfile(synced);
      setRelations(rels);
      setGlobalBoard(global);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(
          err,
          'Gagal memuat data pertemanan & kompetisi. Periksa koneksi internet.',
        ),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // Subscribe once per verified UID (never resets on player progress changes)
  useEffect(() => {
    setServerProfile(null);
    setRelations([]);
    setGlobalBoard([]);
    setMyDuels([]);
    setSearchResult(null);
    setFeedback(null);

    if (!isVerified || !authUser) return;

    let active = true;
    setLoading(true);

    void syncPublicProfile(authUser, playerRef.current)
      .then((synced) => {
        if (active) setServerProfile(synced);
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            type: 'err',
            text: formatFirestoreErrorMessage(
              err,
              'Gagal menyinkronkan profil publik. Periksa koneksi internet.',
            ),
          });
        }
      });

    let friendsReady = false;
    let globalReady = false;
    const checkDone = () => {
      if (active && friendsReady && globalReady) setLoading(false);
    };

    const unsubFriends = subscribeFriendsAndRequests(
      authUser.uid,
      (rels) => {
        if (!active) return;
        friendsReady = true;
        setRelations(rels);
        checkDone();
      },
      (err) => {
        if (!active) return;
        friendsReady = true;
        checkDone();
        setFeedback({
          type: 'err',
          text: formatFirestoreErrorMessage(err, 'Gagal memuat daftar teman dari database.'),
        });
      },
    );

    const unsubGlobal = subscribeGlobalLeaderboard(
      (profiles) => {
        if (!active) return;
        globalReady = true;
        setGlobalBoard(profiles);
        checkDone();
      },
      (err) => {
        if (!active) return;
        globalReady = true;
        checkDone();
        setFeedback({
          type: 'err',
          text: formatFirestoreErrorMessage(err, 'Gagal memuat papan peringkat dari database.'),
        });
      },
    );

    const unsubDuels = subscribeMyDuels(
      authUser.uid,
      (rooms) => {
        if (active) setMyDuels(rooms);
      },
      (err) => {
        if (active) {
          setFeedback({
            type: 'err',
            text: formatFirestoreErrorMessage(err, 'Gagal memuat tantangan duel dari database.'),
          });
        }
      },
    );

    return () => {
      active = false;
      unsubFriends();
      unsubGlobal();
      unsubDuels();
    };
  }, [isVerified, authUser?.uid]);

  // Handle ?add=FRIEND_CODE deep link
  useEffect(() => {
    if (!initialAddCode || !isVerified || !authUser) return;
    const clean = normalizeFriendCode(initialAddCode);
    if (clean.length < 6 || autoSearchedCodeRef.current === clean) return;
    autoSearchedCodeRef.current = clean;
    setCodeInput(clean);
    setSearchBusy(true);
    setFeedback(null);
    findUserByFriendCode(clean)
      .then((found) => {
        if (!found) {
          setFeedback({ type: 'err', text: `Kode teman "${clean}" tidak ditemukan.` });
        } else if (found.uid === authUser.uid) {
          setFeedback({ type: 'err', text: 'Itu adalah kode teman milikmu sendiri.' });
        } else {
          setSearchResult(found);
        }
        onClearInitialAddCode?.();
      })
      .catch(() => {
        setFeedback({ type: 'err', text: 'Gagal mencari kode teman.' });
      })
      .finally(() => setSearchBusy(false));
  }, [initialAddCode, isVerified, authUser, onClearInitialAddCode]);

  const incomingRequests = useMemo(
    () => relations.filter((r) => r.direction === 'incoming'),
    [relations],
  );
  const acceptedFriends = useMemo(
    () => relations.filter((r) => r.direction === 'accepted'),
    [relations],
  );
  const outgoingRequests = useMemo(
    () => relations.filter((r) => r.direction === 'outgoing'),
    [relations],
  );

  const relationByUid = useMemo(() => {
    const map = new Map<string, FriendRelation>();
    relations.forEach((r) => map.set(r.otherUid, r));
    return map;
  }, [relations]);

  const incomingDuelInvites = useMemo(() => {
    if (!authUser) return [];
    return myDuels.filter(
      (r) =>
        r.status === 'waiting' &&
        r.hostUid !== authUser.uid &&
        (r.invitedUid === authUser.uid || r.invitedUid === ''),
    );
  }, [myDuels, authUser]);

  const rankedEntries = useMemo(() => {
    const list: PublicProfile[] = [];
    if (scope === 'friends') {
      if (myProfile) list.push(myProfile);
      acceptedFriends.forEach((rel) => {
        if (rel.profile) list.push(rel.profile);
      });
    } else {
      const seen = new Set<string>();
      globalBoard.forEach((p) => {
        if (!seen.has(p.uid)) {
          seen.add(p.uid);
          // Use latest live profile for myself
          list.push(myProfile && p.uid === myProfile.uid ? myProfile : p);
        }
      });
      if (myProfile && myProfile.showInLeaderboard && !seen.has(myProfile.uid)) {
        list.push(myProfile);
      }
    }

    return [...list].sort((a, b) => {
      const diff = b[metric] - a[metric];
      if (diff !== 0) return diff;
      return b.stars - a.stars;
    });
  }, [scope, metric, myProfile, acceptedFriends, globalBoard]);

  const myRank = useMemo(() => {
    if (!authUser) return null;
    const idx = rankedEntries.findIndex((e) => e.uid === authUser.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [rankedEntries, authUser]);

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!myProfile) return;
    const text =
      kind === 'code'
        ? myProfile.friendCode
        : `${window.location.origin}${window.location.pathname}?add=${myProfile.friendCode}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 2000);
    } catch {
      setFeedback({ type: 'ok', text: `Kode teman Anda: ${myProfile.friendCode}` });
    }
  };

  const handleToggleLeaderboard = async () => {
    if (!authUser || !myProfile) return;
    setBusyId('toggle-lb');
    setFeedback(null);
    try {
      const updated = await syncPublicProfile(authUser, player, !myProfile.showInLeaderboard);
      setServerProfile(updated);
      setFeedback({
        type: 'ok',
        text: updated.showInLeaderboard
          ? 'Profil Anda kini tampil di kompetisi global.'
          : 'Profil disembunyikan dari kompetisi global.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err, 'Gagal mengubah pengaturan papan peringkat.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSearchCode = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSearchResult(null);

    const clean = normalizeFriendCode(codeInput);
    if (clean.length < 6) {
      setFeedback({ type: 'err', text: 'Masukkan kode teman minimal 6 karakter.' });
      return;
    }
    if (myProfile && clean === myProfile.friendCode) {
      setFeedback({ type: 'err', text: 'Itu adalah kode teman milikmu sendiri.' });
      return;
    }

    setSearchBusy(true);
    try {
      const found = await findUserByFriendCode(clean);
      if (!found) {
        setFeedback({ type: 'err', text: `Kode "${clean}" tidak ditemukan.` });
      } else if (authUser && found.uid === authUser.uid) {
        setFeedback({ type: 'err', text: 'Itu adalah kode teman milikmu sendiri.' });
      } else {
        setSearchResult(found);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err, 'Gagal mencari kode teman. Coba lagi.'),
      });
    } finally {
      setSearchBusy(false);
    }
  };

  const handleSendRequest = async (targetUid: string, targetName: string) => {
    if (!authUser) return;
    setBusyId(`send-${targetUid}`);
    setFeedback(null);
    try {
      const result = await sendFriendRequest(authUser.uid, targetUid);
      if (result === 'already_friends') {
        setFeedback({ type: 'ok', text: `Kamu sudah berteman dengan ${targetName}.` });
      } else if (result === 'already_pending') {
        setFeedback({ type: 'ok', text: `Permintaan teman ke ${targetName} masih menunggu konfirmasi.` });
      } else if (result === 'accepted_mutual') {
        setFeedback({ type: 'ok', text: `Berteman dengan ${targetName}!` });
      } else {
        setFeedback({ type: 'ok', text: `Undangan pertemanan dikirim ke ${targetName}.` });
      }
      setSearchResult(null);
      setCodeInput('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err, 'Gagal mengirim undangan pertemanan.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (rel: FriendRelation) => {
    if (!authUser) return;
    setBusyId(rel.requestId);
    setFeedback(null);
    try {
      await acceptFriendRequest(rel.requestId);
      setFeedback({
        type: 'ok',
        text: `${rel.profile?.displayName ?? 'Teman'} sekarang ada di daftar temanmu!`,
      });
      if (searchResult?.uid === rel.otherUid) {
        setSearchResult(null);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err, 'Gagal menerima permintaan teman.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveOrDecline = async (rel: FriendRelation) => {
    if (!authUser) return;
    setBusyId(rel.requestId);
    setFeedback(null);
    try {
      await removeOrDeclineFriend(rel.requestId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err, 'Gagal memperbarui daftar teman.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  if (!authUser || !authUser.emailVerified) {
    return (
      <section className="ac-card mx-auto w-full space-y-3 text-center !p-5 lg:max-w-[560px]">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--soft)]">
          <Trophy size={28} className="text-[var(--g)]" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold sm:text-xl">Pertemanan &amp; Kompetisi</h2>
          <p className="text-sm font-bold leading-relaxed opacity-80">
            {!authUser
              ? 'Masuk atau daftar akun terlebih dahulu untuk menambahkan teman dengan kode, ikut papan peringkat kompetisi, dan main Duel Qur’an.'
              : 'Verifikasi email akunmu di tab Profil agar fitur pertemanan, kompetisi, dan Duel Qur’an aktif.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToAccountTab}
          className="ac-btn w-full !min-h-[44px] !text-sm sm:!text-base"
        >
          <AppIcon name="user" size={17} />
          <span>{!authUser ? 'Masuk / Daftar di Profil' : 'Buka Verifikasi di Profil'}</span>
        </button>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-2xl border-2 px-3.5 py-2 text-center text-xs font-extrabold sm:text-sm lg:col-span-12 ${
            feedback.type === 'err'
              ? 'border-[#fca5a5] bg-[#fee2e2] text-[#991b1b]'
              : 'border-[#86efac] bg-[#dcfce7] text-[#166534]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Incoming Duel Challenges Banner */}
      {incomingDuelInvites.length > 0 && (
        <section className="ac-card space-y-2 border-2 border-[#fbbf24] lg:col-span-12">
          <b className="flex items-center gap-1.5 text-sm font-extrabold sm:text-base">
            <Swords size={18} className="text-[#f59e0b]" />
            <span>Tantangan Duel Qur’an Masuk ({incomingDuelInvites.length})</span>
          </b>
          <div className="grid gap-2 sm:grid-cols-2">
            {incomingDuelInvites.map((room) => (
              <div
                key={`duel-inv-${room.roomCode}`}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] p-2.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <BotAvatar
                    charIndex={room.hostChar}
                    colorIndex={room.hostBot}
                    hatIndex={room.hostHat}
                    uid={room.hostUid}
                    size={38}
                  />
                  <div className="min-w-0">
                    <b className="block truncate text-sm font-extrabold">{room.hostName}</b>
                    <small className="block truncate text-xs font-bold opacity-80">
                      {GAME_CATALOG.find((g) => g.id === room.gameType)?.title} ·{' '}
                      {formatScopeLabel(room.scope)}
                    </small>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {onOpenDuelRoom && (
                    <button
                      type="button"
                      onClick={() => onOpenDuelRoom(room.roomCode)}
                      className="ac-btn !min-h-9 !rounded-xl !px-3 !py-1 !text-xs"
                    >
                      Terima
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      if (room.invitedUid !== authUser.uid) return;
                      void cancelOrLeaveDuel(room.roomCode).catch((err) => {
                        setFeedback({
                          type: 'err',
                          text: formatFirestoreErrorMessage(err, 'Gagal menolak undangan duel.'),
                        });
                      });
                    }}
                    className="ac-btn ac-btn--red !min-h-9 !rounded-xl !px-2.5 !py-1 !text-xs"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="contents lg:order-none lg:col-span-5 lg:col-start-1 lg:flex lg:flex-col lg:gap-3">
        {/* My Friend Code & Competition Summary */}
        <section className="ac-card order-1 space-y-3 lg:order-none">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <BotAvatar
                charIndex={player.char}
                colorIndex={player.bot}
                hatIndex={player.hat}
                uid={authUser.uid}
                size={52}
              />
              <div className="min-w-0">
                <b className="block truncate text-base font-extrabold">
                  {myProfile?.displayName || player.name || 'Sahabat Quran'}
                </b>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-extrabold opacity-80 tabular-nums">
                  <span>{acceptedFriends.length} Teman</span>
                  {myRank !== null && (
                    <>
                      <span>·</span>
                      <span className="text-[var(--gd)] dark:text-[#9ee067]">
                        Peringkat #{myRank} ({scope === 'friends' ? 'Teman' : 'Global'})
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void manualRefresh()}
              aria-label="Muat ulang papan peringkat"
              className="ac-sq !h-10 !w-10 shrink-0"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>

          <div
            data-tour="prof-comp-code"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] px-3 py-2.5"
          >
            <div className="min-w-0">
              <span className="block text-xs font-bold opacity-75">Kode Teman Saya</span>
              <b className="font-mono text-lg font-extrabold tracking-wider">
                {myProfile?.friendCode ?? 'Memuat…'}
              </b>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={!myProfile}
                onClick={() => void handleCopy('code')}
                className="ac-btn ac-btn--blue !min-h-9 !rounded-xl !px-2.5 !py-1 !text-xs"
              >
                {copiedKind === 'code' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedKind === 'code' ? 'Tersalin' : 'Salin'}</span>
              </button>
              <button
                type="button"
                disabled={!myProfile}
                onClick={() => void handleCopy('link')}
                title="Salin link ajak teman"
                aria-label="Salin link ajak teman"
                className="ac-sq !h-9 !w-9 !rounded-xl"
              >
                {copiedKind === 'link' ? <Check size={15} className="text-[#16a34a]" /> : <Link2 size={15} />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs font-bold sm:text-sm">
            <span className="opacity-85">Ikut kompetisi papan peringkat global</span>
            <button
              type="button"
              role="switch"
              aria-checked={myProfile?.showInLeaderboard ?? true}
              disabled={busyId === 'toggle-lb' || !myProfile}
              onClick={() => void handleToggleLeaderboard()}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-extrabold transition ${
                myProfile?.showInLeaderboard !== false
                  ? 'bg-[var(--g)] text-white shadow-[0_2px_0_var(--gd)]'
                  : 'bg-black/10 text-[var(--ink)] dark:bg-white/15'
              }`}
            >
              {myProfile?.showInLeaderboard !== false ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>

          {onOpenDuelLobby && (
            <button
              type="button"
              onClick={onOpenDuelLobby}
              className="ac-btn ac-btn--orange w-full !min-h-11 !rounded-2xl !text-sm sm:!text-base"
            >
              <Swords size={18} />
              <span>Main Bareng (Duel Qur’an)</span>
            </button>
          )}
        </section>

        {/* Add Friend by Code */}
        <section data-tour="prof-comp-search" className="ac-card order-2 space-y-2.5 lg:order-none">
          <b className="flex items-center gap-1.5 text-sm font-extrabold sm:text-base">
            <UserPlus size={17} className="text-[var(--g)]" />
            <span>Tambah Teman</span>
          </b>

          <form onSubmit={(e) => void handleSearchCode(e)} className="flex gap-2">
            <input
              type="text"
              maxLength={10}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="Masukkan kode (misal FQ8A3B2C)"
              className="ac-srch min-w-0 flex-1 !py-2 !text-sm sm:!text-base uppercase"
            />
            <button
              type="submit"
              disabled={searchBusy}
              className="ac-btn shrink-0 !min-h-[42px] !rounded-2xl !px-3.5 !text-sm"
            >
              <Search size={16} />
              <span>{searchBusy ? '…' : 'Cari'}</span>
            </button>
          </form>

          {searchResult && (() => {
            const existingRel = relationByUid.get(searchResult.uid);
            return (
              <div className="flex items-center justify-between gap-2.5 rounded-2xl border-2 border-[var(--g)]/40 bg-[var(--soft)] p-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <BotAvatar
                    charIndex={searchResult.char}
                    colorIndex={searchResult.bot}
                    hatIndex={searchResult.hat}
                    uid={searchResult.uid}
                    size={42}
                  />
                  <div className="min-w-0">
                    <b className="block truncate text-sm font-extrabold">{searchResult.displayName}</b>
                    <small className="block text-xs font-bold opacity-75 tabular-nums">
                      {formatIdNumber(searchResult.stars)} Bintang · {searchResult.hd} Hal. Hafal
                    </small>
                  </div>
                </div>
                {existingRel?.direction === 'accepted' ? (
                  <span className="ac-pill shrink-0 !px-2.5 !py-1 !text-xs">Sudah Teman</span>
                ) : existingRel?.direction === 'outgoing' ? (
                  <span className="ac-pill shrink-0 !px-2.5 !py-1 !text-xs opacity-80">Menunggu</span>
                ) : existingRel?.direction === 'incoming' ? (
                  <button
                    type="button"
                    disabled={busyId === existingRel.requestId}
                    onClick={() => void handleAccept(existingRel)}
                    className="ac-btn !min-h-9 shrink-0 !rounded-xl !px-3 !py-1 !text-xs"
                  >
                    Terima
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === `send-${searchResult.uid}`}
                    onClick={() => void handleSendRequest(searchResult.uid, searchResult.displayName)}
                    className="ac-btn !min-h-9 shrink-0 !rounded-xl !px-3 !py-1 !text-xs"
                  >
                    {busyId === `send-${searchResult.uid}` ? '…' : '+ Undang'}
                  </button>
                )}
              </div>
            );
          })()}
        </section>

        {/* Incoming Friend Requests */}
        {incomingRequests.length > 0 && (
          <section className="ac-card order-3 space-y-2 lg:order-none">
            <b className="flex items-center gap-1.5 text-sm font-extrabold sm:text-base">
              <Users size={16} className="text-[#f59e0b]" />
              <span>Permintaan Pertemanan ({incomingRequests.length})</span>
            </b>
            <div className="space-y-2">
              {incomingRequests.map((rel) => (
                <div
                  key={rel.requestId}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <BotAvatar
                      charIndex={rel.profile?.char ?? 0}
                      colorIndex={rel.profile?.bot ?? 0}
                      hatIndex={rel.profile?.hat ?? 0}
                      uid={rel.otherUid}
                      size={38}
                    />
                    <div className="min-w-0">
                      <b className="block truncate text-sm font-extrabold">
                        {rel.profile?.displayName ?? 'Sahabat Quran'}
                      </b>
                      <small className="block text-xs font-bold opacity-75 tabular-nums">
                        {formatIdNumber(rel.profile?.stars ?? 0)} Bintang
                      </small>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === rel.requestId}
                      onClick={() => void handleAccept(rel)}
                      className="ac-btn !min-h-8 !rounded-xl !px-2.5 !py-1 !text-xs"
                    >
                      Terima
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rel.requestId}
                      onClick={() => void handleRemoveOrDecline(rel)}
                      className="ac-btn ac-btn--red !min-h-8 !rounded-xl !px-2.5 !py-1 !text-xs"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Friends & Outgoing Requests List */}
        {(acceptedFriends.length > 0 || outgoingRequests.length > 0) && (
          <section className="ac-card order-5 space-y-2 lg:order-none">
            <b className="flex items-center gap-1.5 text-sm font-extrabold sm:text-base">
              <Users size={16} className="text-[var(--g)]" />
              <span>Daftar Teman ({acceptedFriends.length})</span>
            </b>
            <div className="space-y-1.5">
              {acceptedFriends.map((rel) => (
                <div
                  key={rel.requestId}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--soft)] px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <BotAvatar
                      charIndex={rel.profile?.char ?? 0}
                      colorIndex={rel.profile?.bot ?? 0}
                      hatIndex={rel.profile?.hat ?? 0}
                      uid={rel.otherUid}
                      size={36}
                    />
                    <div className="min-w-0">
                      <b className="block truncate text-sm font-extrabold">
                        {rel.profile?.displayName ?? 'Teman'}
                      </b>
                      <small className="block text-xs font-bold opacity-75 tabular-nums">
                        {rel.profile?.friendCode ?? '—'} · {rel.profile?.streak ?? 0} hr streak
                      </small>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {onChallengeFriend && rel.profile && (
                      <button
                        type="button"
                        onClick={() => onChallengeFriend(rel.profile!)}
                        className="ac-btn ac-btn--orange !min-h-8 !rounded-xl !px-2.5 !py-1 !text-xs"
                        title={`Tantang ${rel.profile.displayName} Duel Qur'an`}
                      >
                        <Swords size={13} />
                        <span>Duel</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === rel.requestId}
                      onClick={() => void handleRemoveOrDecline(rel)}
                      className="cursor-pointer rounded-xl px-2 py-1 text-xs font-extrabold text-[#e5484d] hover:bg-[#fee2e2]"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}

              {outgoingRequests.map((rel) => (
                <div
                  key={rel.requestId}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--soft)]/70 px-2.5 py-2 opacity-85"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <BotAvatar
                      charIndex={rel.profile?.char ?? 0}
                      colorIndex={rel.profile?.bot ?? 0}
                      hatIndex={rel.profile?.hat ?? 0}
                      uid={rel.otherUid}
                      size={32}
                    />
                    <div className="min-w-0">
                      <b className="block truncate text-xs font-extrabold sm:text-sm">
                        {rel.profile?.displayName ?? 'Menunggu konfirmasi'}
                      </b>
                      <small className="block text-xs font-bold opacity-75">
                        Menunggu persetujuan…
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === rel.requestId}
                    onClick={() => void handleRemoveOrDecline(rel)}
                    className="cursor-pointer rounded-xl px-2.5 py-1 text-xs font-extrabold opacity-75 hover:opacity-100"
                  >
                    Batal
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Competition Leaderboard */}
      <section className="ac-card order-4 space-y-3 lg:order-none lg:col-span-7 lg:col-start-6">
        <div className="flex items-center justify-between gap-2">
          <b className="flex items-center gap-1.5 text-base font-extrabold sm:text-lg">
            <Trophy size={18} className="text-[#f59e0b]" />
            <span>Kompetisi Peringkat</span>
          </b>
          <span className="text-xs font-bold opacity-70">{rankedEntries.length} Peserta</span>
        </div>

        {/* Scope Toggle: Friends vs Global */}
        <div className="ac-seg">
          <button
            type="button"
            onClick={() => setScope('friends')}
            className={`ac-seg-btn !py-1.5 !text-xs sm:!text-sm ${scope === 'friends' ? 'on' : ''}`}
          >
            Kompetisi Teman
          </button>
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`ac-seg-btn !py-1.5 !text-xs sm:!text-sm ${scope === 'global' ? 'on' : ''}`}
          >
            Papan Global
          </button>
        </div>

        {/* Metric Selector */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'stars' as const, label: 'Bintang', icon: 'star' as const },
            { id: 'hd' as const, label: 'Hafalan', icon: 'book' as const },
            { id: 'streak' as const, label: 'Streak', icon: 'fire' as const },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMetric(m.id)}
              className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border-2 px-2 py-1.5 text-xs font-extrabold transition sm:text-sm ${
                metric === m.id
                  ? 'border-[var(--g)] bg-[var(--dn)] text-[var(--gd)] dark:text-[#b9f39a]'
                  : 'border-transparent bg-[var(--soft)] opacity-80'
              }`}
            >
              <AppIcon name={m.icon} size={15} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {/* Ranked List */}
        {loading && rankedEntries.length === 0 ? (
          <p className="py-4 text-center text-sm font-bold opacity-70">
            Memuat papan peringkat…
          </p>
        ) : rankedEntries.length === 0 ? (
          <p className="py-4 text-center text-sm font-bold opacity-75">
            Belum ada peserta di papan peringkat ini.
          </p>
        ) : (
          <div className="space-y-2">
            {rankedEntries.map((entry, idx) => {
              const rank = idx + 1;
              const isMe = entry.uid === authUser.uid;
              const rel = relationByUid.get(entry.uid);
              const medalStyle =
                rank === 1
                  ? 'bg-[#ffd84d] text-[#7c2d12] ring-2 ring-[#f59e0b]'
                  : rank === 2
                    ? 'bg-[#e2e8f0] text-[#334155] ring-2 ring-[#94a3b8]'
                    : rank === 3
                      ? 'bg-[#fed7aa] text-[#9a3412] ring-2 ring-[#ea580c]'
                      : 'bg-black/10 text-[var(--ink)] dark:bg-white/15';

              const metricValue =
                metric === 'stars'
                  ? formatIdNumber(entry.stars)
                  : metric === 'hd'
                    ? `${entry.hd} hal`
                    : `${entry.streak} hr`;

              return (
                <div
                  key={entry.uid}
                  className={`flex items-center gap-2.5 rounded-2xl p-2.5 ${
                    isMe
                      ? 'border-2 border-[var(--g)] bg-[var(--dn)]/65'
                      : 'bg-[var(--soft)]'
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold tabular-nums ${medalStyle}`}
                  >
                    {rank}
                  </span>

                  <BotAvatar
                    charIndex={entry.char}
                    colorIndex={entry.bot}
                    hatIndex={entry.hat}
                    uid={entry.uid}
                    size={36}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <b className="truncate text-sm font-extrabold sm:text-base">{entry.displayName}</b>
                      {isMe && (
                        <span className="rounded-full bg-[var(--g)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          Kamu
                        </span>
                      )}
                      {scope === 'global' && !isMe && rel?.direction === 'accepted' && (
                        <span className="rounded-full bg-[#dcfce7] px-1.5 py-0.5 text-[10px] font-extrabold text-[#166534]">
                          Teman
                        </span>
                      )}
                    </div>
                    <small className="block truncate text-xs font-bold opacity-75 tabular-nums">
                      {entry.hd} Hafal · {entry.pd} Selesai · x{entry.bc} Combo
                    </small>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="ac-pill !px-2.5 !py-0.5 !text-xs sm:!text-sm tabular-nums">
                      <AppIcon
                        name={metric === 'stars' ? 'star' : metric === 'hd' ? 'book' : 'fire'}
                        size={13}
                      />
                      <span>{metricValue}</span>
                    </span>

                    {scope === 'global' && !isMe && (
                      !rel ? (
                        <button
                          type="button"
                          disabled={busyId === `send-${entry.uid}`}
                          onClick={() => void handleSendRequest(entry.uid, entry.displayName)}
                          aria-label={`Tambah ${entry.displayName} sebagai teman`}
                          className="ac-sq !h-8 !w-8 !rounded-xl !text-xs"
                          title="Tambah Teman"
                        >
                          <UserPlus size={14} />
                        </button>
                      ) : rel.direction === 'outgoing' ? (
                        <span className="rounded-xl bg-black/8 px-2 py-1 text-[11px] font-extrabold opacity-75 dark:bg-white/12">
                          Menunggu
                        </span>
                      ) : rel.direction === 'incoming' ? (
                        <button
                          type="button"
                          disabled={busyId === rel.requestId}
                          onClick={() => void handleAccept(rel)}
                          className="ac-btn !min-h-8 !rounded-xl !px-2.5 !py-1 !text-[11px]"
                        >
                          Terima
                        </button>
                      ) : onChallengeFriend ? (
                        <button
                          type="button"
                          onClick={() => onChallengeFriend(entry)}
                          aria-label={`Tantang ${entry.displayName} duel`}
                          title="Tantang Duel Qur'an"
                          className="ac-sq !h-8 !w-8 !rounded-xl !bg-[#fff0b3] !text-[#9a3412]"
                        >
                          <Swords size={14} />
                        </button>
                      ) : null
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {scope === 'friends' && acceptedFriends.length === 0 && (
          <p className="rounded-xl bg-[var(--soft)] px-3 py-2 text-center text-xs font-bold opacity-80 sm:text-sm">
            Bagikan kode temanmu atau cari teman lewat Papan Global untuk bersaing bersama!
          </p>
        )}
      </section>
    </div>
  );
}
