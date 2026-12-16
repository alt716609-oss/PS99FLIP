import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type {
  ActivePage,
  ChatMessage,
  CoinSide,
  CoinflipGame,
  DiceRoom,
  JackpotEntry,
  JackpotRound,
  LeaderboardEntry,
  NotificationItem,
  PetItem,
  SiteConfig,
  TradeRequest,
  TransactionRecord,
  UserProfile,
} from './types';
import {
  DEFAULT_SITE_CONFIG,
  OWNER_EMAIL,
  OWNER_USERNAME,
  formatGems,
  isOwnerUser,
  sanitizePetForFirestore,
} from './data/mockData';
import { OperationType, auth, db, googleProvider, handleFirestoreError, testFirestoreConnection } from './firebase';
import {
  fetchDiscordAuthStatus,
  startDiscordOAuthPopup,
  type DiscordSessionPayload,
} from './lib/discordOAuth';
import { Navbar } from './components/Navbar';
import { LeftSidebar } from './components/LeftSidebar';
import { LiveChatSidebar } from './components/LiveChatSidebar';
import { HomeView } from './components/HomeView';
import { DiceDuelsView } from './components/DiceDuelsView';
import { CoinflipView } from './components/CoinflipView';
import { JackpotView } from './components/JackpotView';
import {
  FairnessView,
  RewardsView,
  WagerRaceView,
} from './components/OtherViews';
import { OwnerPanelView } from './components/OwnerPanelView';
import { WalletModal } from './components/modals/WalletModal';
import { DepositModal } from './components/modals/DepositModal';
import { WithdrawModal } from './components/modals/WithdrawModal';
import { ProfileModal } from './components/modals/ProfileModal';
import { DiceMatchModal } from './components/modals/DiceMatchModal';
import { CoinflipMatchModal } from './components/modals/CoinflipMatchModal';
import { PvPWagerModal } from './components/modals/PvPWagerModal';
import { AuthModal } from './components/modals/AuthModal';
import {
  ChatRulesModal,
  DiscordModal,
  SettingsModal,
  TransactionHistoryModal,
} from './components/modals/UtilityModals';

function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof (ts as Timestamp)?.toDate === 'function') {
    return (ts as Timestamp).toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

function toMillis(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof (ts as Timestamp)?.toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

type WagerModalState =
  | null
  | { mode: 'create-duel' }
  | { mode: 'join-duel'; room: DiceRoom }
  | { mode: 'create-coinflip' }
  | { mode: 'join-coinflip'; game: CoinflipGame }
  | { mode: 'join-jackpot' };

const JACKPOT_COLORS = [
  '#f43f5e',
  '#38bdf8',
  '#f59e0b',
  '#10b981',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#f97316',
];

function randomHex64(): string {
  return Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatars, setAvatars] = useState<Record<number, string>>({});
  const [liveRapPets, setLiveRapPets] = useState<PetItem[]>([]);
  const [rapSource, setRapSource] = useState<'biggames' | 'fallback'>('fallback');
  const [selectedPetIds, setSelectedPetIds] = useState<string[]>([]);

  const [rooms, setRooms] = useState<DiceRoom[]>([]);
  const [coinflips, setCoinflips] = useState<CoinflipGame[]>([]);
  const [jackpots, setJackpots] = useState<JackpotRound[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [userTrades, setUserTrades] = useState<TradeRequest[]>([]);
  const [allTrades, setAllTrades] = useState<TradeRequest[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Layout & Modals State
  const [chatOpen, setChatOpen] = useState(true);
  const [walletOpen, setWalletOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [inspectedProfile, setInspectedProfile] = useState<UserProfile | null>(null);
  const [activeMatchRoomId, setActiveMatchRoomId] = useState<string | null>(null);
  const [activeCoinflipId, setActiveCoinflipId] = useState<string | null>(null);
  const [wagerModal, setWagerModal] = useState<WagerModalState>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [transactionsOpen, setTransactionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [discordOpen, setDiscordOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [discordSession, setDiscordSession] = useState<DiscordSessionPayload | null>(null);
  const [discordTickets, setDiscordTickets] = useState<TradeRequest[]>([]);

  const settledRoomIdsRef = useRef<Set<string>>(new Set());
  const settledCoinflipIdsRef = useRef<Set<string>>(new Set());
  const settledJackpotIdsRef = useRef<Set<string>>(new Set());
  const settledDiscordTradeIdsRef = useRef<Set<string>>(new Set());

  const isOwner = useMemo(
    () => isOwnerUser(user?.robloxUsername, fbUser?.email, user?.rank),
    [user?.robloxUsername, fbUser?.email, user?.rank]
  );

  const inventory = user?.inventory || [];
  const petRapTotal = useMemo(
    () => inventory.reduce((sum, pet) => sum + (Number(pet.value) || 0), 0),
    [inventory]
  );

  const activeMatchRoom = useMemo(
    () => rooms.find((r) => r.id === activeMatchRoomId) || null,
    [rooms, activeMatchRoomId]
  );

  const activeCoinflip = useMemo(
    () => coinflips.find((g) => g.id === activeCoinflipId) || null,
    [coinflips, activeCoinflipId]
  );

  const activeJackpot = useMemo(
    () => jackpots.find((j) => j.status === 'waiting') || null,
    [jackpots]
  );

  const recentJackpots = useMemo(
    () => jackpots.filter((j) => j.status === 'completed'),
    [jackpots]
  );

  const completedRooms = useMemo(
    () => rooms.filter((r) => r.status === 'completed'),
    [rooms]
  );

  const notify = (title: string, detail: string) => {
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title,
        detail,
        time: 'Just now',
        read: false,
      },
      ...prev.slice(0, 19),
    ]);
    setToastMsg(`${title}: ${detail}`);
    setTimeout(() => {
      setToastMsg((curr) => (curr === `${title}: ${detail}` ? null : curr));
    }, 4000);
  };

  // Test Firestore connectivity on boot
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Fetch live Big Games PS99 RAP catalog + real PNG images
  useEffect(() => {
    fetch('/api/ps99/rap')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.pets) && data.pets.length > 0) {
          const palette = ['#f43f5e', '#38bdf8', '#a855f7', '#f59e0b', '#10b981'];
          const mapped: PetItem[] = data.pets.map((p: any, idx: number) => ({
            id: String(p.id),
            name: String(p.name),
            rarity: p.rarity === 'Titanic' ? 'Titanic' : p.rarity === 'Exclusive' ? 'Exclusive' : 'Huge',
            value: Math.round(Number(p.value) || 0),
            imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl : undefined,
            accentColor: palette[idx % palette.length],
          }));
          setLiveRapPets(mapped);
          setRapSource(data.source === 'biggames' ? 'biggames' : 'fallback');
        }
      })
      .catch(() => {});
  }, []);

  // Sync live RAP & real Big Games PNGs onto user inventory if any pet lacks live imageUrl
  useEffect(() => {
    if (!user || liveRapPets.length === 0 || user.inventory.length === 0) return;
    const byName = new Map(liveRapPets.map((p) => [p.name.toLowerCase(), p]));
    let changed = false;
    const updatedInv = user.inventory.map((item) => {
      const liveMatch = byName.get(item.name.toLowerCase());
      if (!liveMatch) return item;
      const nextVal = liveMatch.value || item.value;
      const nextImg = liveMatch.imageUrl || item.imageUrl;
      if (nextVal !== item.value || nextImg !== item.imageUrl) {
        changed = true;
        return sanitizePetForFirestore({ ...item, value: nextVal, imageUrl: nextImg });
      }
      return item;
    });
    if (changed) {
      updateDoc(doc(db, 'users', user.uid), {
        inventory: updatedInv,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [liveRapPets, user]);

  // Helper to apply Discord-only session to UI state when Firebase Auth isn't signed in
  const applyDiscordSessionAsUser = (session: DiscordSessionPayload) => {
    if (!session.connected || !session.discordUser) return;
    const p = session.profile || {};
    const dUser = session.discordUser;
    const mappedUser: UserProfile = {
      uid: `discord_${dUser.id}`,
      id: Number(p.robloxId || 0),
      robloxId: Number(p.robloxId || 0),
      username: String(p.robloxUsername || dUser.username || 'Player'),
      robloxUsername: String(p.robloxUsername || dUser.username || 'Player'),
      displayName: String(p.displayName || dUser.globalName || dUser.username || 'Player'),
      level: 0,
      xpPercent: 0,
      rank: p.rank === 'Owner' ? 'Owner' : 'Player',
      avatarUrl: String(p.avatarUrl || dUser.avatarUrl || ''),
      gems: Math.max(0, Math.round(Number(p.gems) || 0)),
      inventory: Array.isArray(p.inventory) ? p.inventory : [],
      totalWagered: Math.max(0, Math.round(Number(p.totalWagered) || 0)),
      netProfit: Math.round(Number(p.netProfit) || 0),
      biggestWin: Math.max(0, Math.round(Number(p.biggestWin) || 0)),
      played: Math.max(0, Math.round(Number(p.played) || 0)),
      won: Math.max(0, Math.round(Number(p.won) || 0)),
      lost: Math.max(0, Math.round(Number(p.lost) || 0)),
      isVerified: Boolean(p.isVerified ?? true),
      verificationMethod: String(p.verificationMethod || 'Discord Verified'),
      discordId: dUser.id,
      discordUsername: dUser.username,
      discordAvatarUrl: dUser.avatarUrl,
      discordGuildJoined:
        session.guildJoinStatus === 'joined' ||
        session.guildJoinStatus === 'already_member' ||
        Boolean(p.guildJoined),
    };
    setUser(mappedUser);

    const mappedTrades: TradeRequest[] = Array.isArray(session.trades)
      ? session.trades.map((t: any) => ({
          id: String(t.id),
          uid: String(t.uid || mappedUser.uid),
          robloxId: Number(t.robloxId || 0),
          robloxUsername: String(t.robloxUsername || mappedUser.username),
          type: t.type,
          note: typeof t.note === 'string' ? t.note : undefined,
          items: Array.isArray(t.items) ? t.items : [],
          gemAmount: Math.max(0, Math.round(Number(t.gemAmount) || 0)),
          status: t.status || 'pending',
          handledBy: typeof t.handledBy === 'string' ? t.handledBy : undefined,
          handledVia: t.handledVia === 'discord' ? 'discord' : t.handledVia === 'onsite' ? 'onsite' : undefined,
          discordId: typeof t.discordId === 'string' ? t.discordId : dUser.id,
          discordUsername: typeof t.discordUsername === 'string' ? t.discordUsername : dUser.username,
          ticketChannelId: typeof t.ticketChannelId === 'string' ? t.ticketChannelId : undefined,
          ticketUrl: typeof t.ticketUrl === 'string' ? t.ticketUrl : undefined,
          createdAtText: t.createdAtMs
            ? new Date(Number(t.createdAtMs)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Just now',
        }))
      : [];
    setUserTrades(mappedTrades);

    const mappedTx: TransactionRecord[] = Array.isArray(session.transactions)
      ? session.transactions.map((tx: any) => ({
          id: String(tx.id),
          uid: mappedUser.uid,
          type: tx.type || 'deposit',
          description: String(tx.description || ''),
          amount: Math.round(Number(tx.amount) || 0),
          status: tx.status === 'Pending' ? 'Pending' : 'Confirmed',
          timestamp: tx.createdAtMs
            ? new Date(Number(tx.createdAtMs)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Just now',
        }))
      : [];
    setTransactions(mappedTx);
  };

  // Check Discord OAuth session on mount
  useEffect(() => {
    fetchDiscordAuthStatus()
      .then((status) => {
        if (status.connected) {
          setDiscordSession(status);
        }
      })
      .catch(() => {});
  }, []);

  // Poll Discord session status when logged in via Discord-only so Discord Owner confirmations update live
  useEffect(() => {
    if (fbUser || !discordSession?.connected) return;
    applyDiscordSessionAsUser(discordSession);
    const timer = window.setInterval(() => {
      fetchDiscordAuthStatus()
        .then((status) => {
          if (status.connected) {
            setDiscordSession(status);
            applyDiscordSessionAsUser(status);
          }
        })
        .catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [fbUser, discordSession?.connected, discordSession?.discordUser?.id]);

  // Listen to Firebase Auth state & auto-provision /users/{uid} + /siteConfig/main
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (current) => {
      setFbUser(current);
      if (!current) {
        setAllTrades([]);
        setAllUsers([]);
        setActivePage((prev) => (prev === 'owner-panel' ? 'home' : prev));
        const latestDiscord = await fetchDiscordAuthStatus().catch(() => ({ connected: false }));
        if (latestDiscord.connected) {
          setDiscordSession(latestDiscord);
          applyDiscordSessionAsUser(latestDiscord);
        } else {
          setUser(null);
          setUserTrades([]);
          setTransactions([]);
        }
        return;
      }

      try {
        const userRef = doc(db, 'users', current.uid);
        const snap = await getDoc(userRef);
        const isEmailOwner = current.email?.toLowerCase() === OWNER_EMAIL;

        if (!snap.exists()) {
          const initialUsername = isEmailOwner
            ? OWNER_USERNAME
            : current.displayName?.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || 'Player';
          await setDoc(userRef, {
            uid: current.uid,
            robloxId: 0,
            robloxUsername: initialUsername,
            displayName: current.displayName || initialUsername,
            avatarUrl: current.photoURL || '',
            level: 0,
            xpPercent: 0,
            rank: isEmailOwner ? 'Owner' : 'Player',
            gems: 0,
            inventory: [],
            totalWagered: 0,
            netProfit: 0,
            biggestWin: 0,
            played: 0,
            won: 0,
            lost: 0,
            isVerified: false,
            verificationMethod: 'Pending Roblox Link',
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'leaderboard', current.uid), {
            uid: current.uid,
            robloxId: 0,
            username: initialUsername,
            avatarUrl: current.photoURL || '',
            level: 0,
            totalWagered: 0,
            updatedAt: serverTimestamp(),
          });
        }

        if (isEmailOwner) {
          const cfgRef = doc(db, 'siteConfig', 'main');
          const cfgSnap = await getDoc(cfgRef);
          if (!cfgSnap.exists()) {
            await setDoc(cfgRef, {
              ...DEFAULT_SITE_CONFIG,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${current.uid}`);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to public SiteConfig, Live Rooms, and Live Chat
  useEffect(() => {
    const unsubConfig = onSnapshot(
      doc(db, 'siteConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setSiteConfig({
            holderRobloxUsername: String(d.holderRobloxUsername || OWNER_USERNAME),
            tradeServerUrl: typeof d.tradeServerUrl === 'string' ? d.tradeServerUrl : '',
            queueOpen: d.queueOpen !== false,
            showHolidayLights: d.showHolidayLights !== false,
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'siteConfig/main')
    );

    const roomsQuery = query(collection(db, 'rooms'), orderBy('createdAt', 'desc'), limit(40));
    const unsubRooms = onSnapshot(
      roomsQuery,
      (snap) => {
        const list: DiceRoom[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            createdByUid: String(d.createdByUid || ''),
            status: d.status || 'waiting',
            firstTo: Number(d.firstTo || 3),
            leftScore: Number(d.leftScore || 0),
            rightScore: Number(d.rightScore || 0),
            totalValue: Number(d.totalValue || 0),
            seedCommitment: String(d.seedCommitment || ''),
            clientSeed: String(d.clientSeed || ''),
            createdAtMs: toMillis(d.createdAt),
            leftPlayer: d.leftPlayer,
            rightPlayer: d.rightPlayer || null,
            rounds: Array.isArray(d.rounds) ? d.rounds : [],
          };
        });
        setRooms(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    const coinflipsQuery = query(
      collection(db, 'coinflips'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubCoinflips = onSnapshot(
      coinflipsQuery,
      (snap) => {
        const list: CoinflipGame[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            createdByUid: String(d.createdByUid || ''),
            status: d.status === 'completed' ? 'completed' : 'waiting',
            creatorSide: d.creatorSide === 'Sapphire' ? 'Sapphire' : 'Ruby',
            totalValue: Number(d.totalValue || 0),
            seedCommitment: String(d.seedCommitment || ''),
            clientSeed: String(d.clientSeed || ''),
            leftPlayer: d.leftPlayer,
            rightPlayer: d.rightPlayer || null,
            winnerSide: d.winnerSide || null,
            winnerUid: d.winnerUid || null,
            createdAtMs: toMillis(d.createdAt),
          };
        });
        setCoinflips(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'coinflips')
    );

    const jackpotsQuery = query(
      collection(db, 'jackpots'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const unsubJackpots = onSnapshot(
      jackpotsQuery,
      (snap) => {
        const list: JackpotRound[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            status: d.status === 'completed' ? 'completed' : 'waiting',
            totalValue: Number(d.totalValue || 0),
            endsAtMs: Number(d.endsAtMs || 0),
            seedCommitment: String(d.seedCommitment || ''),
            entries: Array.isArray(d.entries) ? d.entries : [],
            winnerUid: d.winnerUid || null,
            winnerUsername: d.winnerUsername || null,
            createdAtMs: toMillis(d.createdAt),
          };
        });
        setJackpots(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'jackpots')
    );

    const chatQuery = query(collection(db, 'chat'), orderBy('createdAt', 'desc'), limit(60));
    const unsubChat = onSnapshot(
      chatQuery,
      (snap) => {
        const msgs: ChatMessage[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              uid: String(d.uid || ''),
              userId: Number(d.robloxId || 0),
              username: String(d.username || 'Player'),
              level: 0,
              rankColor: String(d.rankColor || '#38bdf8'),
              avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
              text: String(d.text || ''),
              timestamp: formatTimestamp(d.createdAt),
              isOwner: Boolean(d.isOwner),
              isAnnouncement: Boolean(d.isAnnouncement),
              replyTo: d.replyTo || null,
            };
          })
          .reverse();
        setChatMessages(msgs);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chat')
    );

    return () => {
      unsubConfig();
      unsubRooms();
      unsubCoinflips();
      unsubJackpots();
      unsubChat();
    };
  }, []);

  // Subscribe to signed-in user's profile, trades, transactions, and leaderboard
  useEffect(() => {
    if (!fbUser) return;

    const unsubUser = onSnapshot(
      doc(db, 'users', fbUser.uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const profile: UserProfile = {
          uid: snap.id,
          id: Number(d.robloxId || 0),
          robloxId: Number(d.robloxId || 0),
          username: String(d.robloxUsername || 'Player'),
          robloxUsername: String(d.robloxUsername || 'Player'),
          displayName: String(d.displayName || d.robloxUsername || 'Player'),
          level: 0,
          xpPercent: 0,
          rank: d.rank === 'Owner' ? 'Owner' : 'Player',
          avatarUrl: String(d.avatarUrl || ''),
          gems: Math.max(0, Math.round(Number(d.gems) || 0)),
          inventory: Array.isArray(d.inventory) ? d.inventory : [],
          totalWagered: Math.max(0, Math.round(Number(d.totalWagered) || 0)),
          netProfit: Math.round(Number(d.netProfit) || 0),
          biggestWin: Math.max(0, Math.round(Number(d.biggestWin) || 0)),
          played: Math.max(0, Math.round(Number(d.played) || 0)),
          won: Math.max(0, Math.round(Number(d.won) || 0)),
          lost: Math.max(0, Math.round(Number(d.lost) || 0)),
          isVerified: Boolean(d.isVerified),
          verificationMethod: typeof d.verificationMethod === 'string' ? d.verificationMethod : undefined,
          discordId: typeof d.discordId === 'string' ? d.discordId : undefined,
          discordUsername: typeof d.discordUsername === 'string' ? d.discordUsername : undefined,
          discordAvatarUrl: typeof d.discordAvatarUrl === 'string' ? d.discordAvatarUrl : undefined,
          discordGuildJoined: typeof d.discordGuildJoined === 'boolean' ? d.discordGuildJoined : undefined,
        };
        setUser(profile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`)
    );

    const myTradesQ = query(
      collection(db, 'trades'),
      where('uid', '==', fbUser.uid),
      limit(25)
    );
    const unsubMyTrades = onSnapshot(
      myTradesQ,
      (snap) => {
        const list = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              uid: String(d.uid),
              robloxId: Number(d.robloxId || 0),
              robloxUsername: String(d.robloxUsername || ''),
              type: d.type,
              note: typeof d.note === 'string' ? d.note : undefined,
              items: Array.isArray(d.items) ? d.items : [],
              gemAmount: Number(d.gemAmount || 0),
              status: d.status,
              handledBy: typeof d.handledBy === 'string' ? d.handledBy : undefined,
              handledVia: (d.handledVia === 'discord' ? 'discord' : d.handledVia === 'onsite' ? 'onsite' : undefined) as 'discord' | 'onsite' | undefined,
              discordId: typeof d.discordId === 'string' ? d.discordId : undefined,
              discordUsername: typeof d.discordUsername === 'string' ? d.discordUsername : undefined,
              ticketChannelId: typeof d.ticketChannelId === 'string' ? d.ticketChannelId : undefined,
              ticketUrl: typeof d.ticketUrl === 'string' ? d.ticketUrl : undefined,
              createdAtText: formatTimestamp(d.createdAt),
              _ms: toMillis(d.createdAt),
            };
          })
          .sort((a, b) => b._ms - a._ms)
          .map(({ _ms, ...rest }) => rest);
        setUserTrades(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trades')
    );

    const myTxQ = query(
      collection(db, 'transactions'),
      where('uid', '==', fbUser.uid),
      limit(30)
    );
    const unsubTx = onSnapshot(
      myTxQ,
      (snap) => {
        const list = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              uid: String(d.uid),
              type: d.type,
              description: String(d.description || ''),
              amount: Number(d.amount || 0),
              status: d.status || 'Confirmed',
              timestamp: formatTimestamp(d.createdAt),
              _ms: toMillis(d.createdAt),
            };
          })
          .sort((a, b) => b._ms - a._ms)
          .map(({ _ms, ...rest }) => rest);
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    const lbQuery = query(collection(db, 'leaderboard'), orderBy('totalWagered', 'desc'), limit(20));
    const unsubLb = onSnapshot(
      lbQuery,
      (snap) => {
        const rows: LeaderboardEntry[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: docSnap.id,
            robloxId: Number(d.robloxId || 0),
            username: String(d.username || 'Player'),
            avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : undefined,
            level: 0,
            totalWagered: Math.max(0, Math.round(Number(d.totalWagered) || 0)),
          };
        });
        setLeaderboard(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'leaderboard')
    );

    return () => {
      unsubUser();
      unsubMyTrades();
      unsubTx();
      unsubLb();
    };
  }, [fbUser]);

  // Owner-only real-time subscriptions for allTrades & allUsers
  useEffect(() => {
    if (!fbUser || !isOwner) return;

    const allTradesQ = query(collection(db, 'trades'), orderBy('createdAt', 'desc'), limit(50));
    const unsubAllTrades = onSnapshot(
      allTradesQ,
      (snap) => {
        const list: TradeRequest[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            uid: String(d.uid),
            robloxId: Number(d.robloxId || 0),
            robloxUsername: String(d.robloxUsername || ''),
            type: d.type,
            note: typeof d.note === 'string' ? d.note : undefined,
            items: Array.isArray(d.items) ? d.items : [],
            gemAmount: Number(d.gemAmount || 0),
            status: d.status,
            handledBy: typeof d.handledBy === 'string' ? d.handledBy : undefined,
            handledVia: (d.handledVia === 'discord' ? 'discord' : d.handledVia === 'onsite' ? 'onsite' : undefined) as 'discord' | 'onsite' | undefined,
            discordId: typeof d.discordId === 'string' ? d.discordId : undefined,
            discordUsername: typeof d.discordUsername === 'string' ? d.discordUsername : undefined,
            ticketChannelId: typeof d.ticketChannelId === 'string' ? d.ticketChannelId : undefined,
            ticketUrl: typeof d.ticketUrl === 'string' ? d.ticketUrl : undefined,
            createdAtText: formatTimestamp(d.createdAt),
          };
        });
        setAllTrades(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trades/all')
    );

    const allUsersQ = query(collection(db, 'users'), limit(50));
    const unsubAllUsers = onSnapshot(
      allUsersQ,
      (snap) => {
        const list: UserProfile[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: docSnap.id,
            id: Number(d.robloxId || 0),
            robloxId: Number(d.robloxId || 0),
            username: String(d.robloxUsername || 'Player'),
            robloxUsername: String(d.robloxUsername || 'Player'),
            displayName: String(d.displayName || d.robloxUsername || 'Player'),
            level: 0,
            xpPercent: 0,
            rank: d.rank === 'Owner' ? 'Owner' : 'Player',
            avatarUrl: String(d.avatarUrl || ''),
            gems: Math.max(0, Math.round(Number(d.gems) || 0)),
            inventory: Array.isArray(d.inventory) ? d.inventory : [],
            totalWagered: Math.max(0, Math.round(Number(d.totalWagered) || 0)),
            netProfit: Math.round(Number(d.netProfit) || 0),
            biggestWin: Math.max(0, Math.round(Number(d.biggestWin) || 0)),
            played: Math.max(0, Math.round(Number(d.played) || 0)),
            won: Math.max(0, Math.round(Number(d.won) || 0)),
            lost: Math.max(0, Math.round(Number(d.lost) || 0)),
            isVerified: Boolean(d.isVerified),
            verificationMethod: typeof d.verificationMethod === 'string' ? d.verificationMethod : undefined,
            discordId: typeof d.discordId === 'string' ? d.discordId : undefined,
            discordUsername: typeof d.discordUsername === 'string' ? d.discordUsername : undefined,
            discordAvatarUrl: typeof d.discordAvatarUrl === 'string' ? d.discordAvatarUrl : undefined,
            discordGuildJoined: typeof d.discordGuildJoined === 'boolean' ? d.discordGuildJoined : undefined,
          };
        });
        setAllUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users/all')
    );

    return () => {
      unsubAllTrades();
      unsubAllUsers();
    };
  }, [fbUser, isOwner]);

  // Keep Firebase profile synced with Discord OAuth session & backup progress for Discord-only login
  useEffect(() => {
    if (!fbUser || !user || !discordSession?.connected || !discordSession.discordUser) return;
    const dUser = discordSession.discordUser;
    const joined =
      discordSession.guildJoinStatus === 'joined' ||
      discordSession.guildJoinStatus === 'already_member' ||
      Boolean(discordSession.profile?.guildJoined);

    if (user.discordId !== dUser.id || user.discordUsername !== dUser.username) {
      updateDoc(doc(db, 'users', fbUser.uid), {
        discordId: dUser.id,
        discordUsername: dUser.username,
        discordAvatarUrl: dUser.avatarUrl,
        discordGuildJoined: joined,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    let cancelled = false;
    (async () => {
      try {
        const idToken = await fbUser.getIdToken();
        if (cancelled) return;
        await fetch('/api/discord/sync-profile', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            robloxId: user.robloxId,
            robloxUsername: user.robloxUsername,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            gems: user.gems,
            inventory: user.inventory,
            totalWagered: user.totalWagered,
            netProfit: user.netProfit,
            biggestWin: user.biggestWin,
            played: user.played,
            won: user.won,
            lost: user.lost,
            isVerified: user.isVerified,
            verificationMethod: user.verificationMethod,
            forceOverwrite: true,
          }),
        });
      } catch {
        // Ignore transient sync errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    fbUser,
    user?.uid,
    user?.robloxId,
    user?.robloxUsername,
    user?.gems,
    user?.inventory.length,
    user?.totalWagered,
    user?.played,
    user?.discordId,
    discordSession?.connected,
    discordSession?.discordUser?.id,
  ]);

  // Owner-only polling & reconciliation for Discord-confirmed tickets
  useEffect(() => {
    if (!fbUser || !isOwner) return;

    const reconcileDiscordTickets = async () => {
      try {
        const idToken = await fbUser.getIdToken();
        const res = await fetch('/api/discord/admin/tickets', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const rawTickets: any[] = Array.isArray(data?.tickets) ? data.tickets : [];

        setDiscordTickets(
          rawTickets.map((t) => ({
            id: String(t.id),
            uid: String(t.firebaseUid || t.uid),
            robloxId: Number(t.robloxId || 0),
            robloxUsername: String(t.robloxUsername || ''),
            type: t.type,
            note: typeof t.note === 'string' ? t.note : undefined,
            items: Array.isArray(t.items) ? t.items : [],
            gemAmount: Math.max(0, Math.round(Number(t.gemAmount) || 0)),
            status: t.status || 'pending',
            handledBy: typeof t.handledBy === 'string' ? t.handledBy : undefined,
            handledVia: t.handledVia === 'discord' ? 'discord' : t.handledVia === 'onsite' ? 'onsite' : undefined,
            discordId: typeof t.discordId === 'string' ? t.discordId : undefined,
            discordUsername: typeof t.discordUsername === 'string' ? t.discordUsername : undefined,
            ticketChannelId: typeof t.ticketChannelId === 'string' ? t.ticketChannelId : undefined,
            ticketUrl: typeof t.ticketUrl === 'string' ? t.ticketUrl : undefined,
            createdAtText: t.createdAtMs
              ? new Date(Number(t.createdAtMs)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Just now',
          }))
        );

        for (const t of rawTickets) {
          if (
            (t.status !== 'completed' && t.status !== 'declined') ||
            t.settledInFirebase ||
            !t.firebaseUid ||
            settledDiscordTradeIdsRef.current.has(t.id)
          ) {
            continue;
          }

          settledDiscordTradeIdsRef.current.add(t.id);
          const targetUid = String(t.firebaseUid);
          const txId = `tx_${targetUid}_disc_${t.id}`.slice(0, 128);

          try {
            const existingTx = await getDoc(doc(db, 'transactions', txId));
            if (!existingTx.exists()) {
              await runTransaction(db, async (tx) => {
                const tRef = doc(db, 'trades', t.id);
                const tSnap = await tx.get(tRef);
                const uRef = doc(db, 'users', targetUid);
                const uSnap = await tx.get(uRef);

                const alreadyDone =
                  tSnap.exists() &&
                  (tSnap.data().status === 'completed' || tSnap.data().status === 'declined');

                if (!alreadyDone && uSnap.exists()) {
                  const ud = uSnap.data();
                  const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
                  const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];

                  if (t.status === 'completed' && t.type === 'deposit') {
                    const added = (Array.isArray(t.items) ? t.items : []).map((p: any, idx: number) =>
                      sanitizePetForFirestore({
                        ...p,
                        id: `${p.id}-dep-${Date.now()}-${idx}`,
                      })
                    );
                    const totalPetRap = added.reduce((a: number, p: PetItem) => a + p.value, 0);
                    const addedGems = Math.max(0, Math.round(Number(t.gemAmount) || 0));

                    tx.update(uRef, {
                      gems: curGems + addedGems,
                      inventory: [...added, ...curInv].slice(0, 100),
                      updatedAt: serverTimestamp(),
                    });

                    const parts: string[] = [];
                    if (added.length > 0) parts.push(`${added.length} pet(s)`);
                    if (addedGems > 0) parts.push(`${formatGems(addedGems)} Gems`);

                    tx.set(doc(db, 'transactions', txId), {
                      uid: targetUid,
                      type: 'deposit',
                      description: `PS99 Deposit Confirmed in Discord (${parts.join(' + ') || 'Custom'})`,
                      amount: totalPetRap + addedGems,
                      status: 'Confirmed',
                      createdAt: serverTimestamp(),
                    });
                  } else if (t.status === 'declined') {
                    if (t.type === 'withdraw_gems' && t.gemAmount > 0) {
                      tx.update(uRef, {
                        gems: curGems + Math.round(Number(t.gemAmount) || 0),
                        updatedAt: serverTimestamp(),
                      });
                    } else if (t.type === 'withdraw_items' && Array.isArray(t.items) && t.items.length > 0) {
                      tx.update(uRef, {
                        inventory: [...t.items.map(sanitizePetForFirestore), ...curInv].slice(0, 100),
                        updatedAt: serverTimestamp(),
                      });
                    }
                    tx.set(doc(db, 'transactions', txId), {
                      uid: targetUid,
                      type: t.type,
                      description: `Request declined in Discord`,
                      amount: 0,
                      status: 'Confirmed',
                      createdAt: serverTimestamp(),
                    });
                  }
                }

                if (tSnap.exists()) {
                  tx.update(tRef, {
                    status: t.status,
                    handledBy: String(t.handledBy || 'Discord Owner').slice(0, 32),
                    handledVia: 'discord',
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  tx.set(tRef, {
                    uid: targetUid,
                    robloxId: Math.round(Number(t.robloxId) || 0),
                    robloxUsername: String(t.robloxUsername || 'Player').slice(0, 32),
                    type: t.type,
                    note: typeof t.note === 'string' ? t.note.slice(0, 200) : '',
                    items: Array.isArray(t.items) ? t.items.map(sanitizePetForFirestore) : [],
                    gemAmount: Math.max(0, Math.round(Number(t.gemAmount) || 0)),
                    status: t.status,
                    handledBy: String(t.handledBy || 'Discord Owner').slice(0, 32),
                    handledVia: 'discord',
                    discordId: String(t.discordId || ''),
                    discordUsername: String(t.discordUsername || ''),
                    ticketChannelId: String(t.ticketChannelId || ''),
                    ticketUrl: String(t.ticketUrl || ''),
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                }
              });
            }

            await fetch('/api/discord/tickets/mark-settled', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({ tradeId: t.id }),
            });
          } catch (err) {
            console.error('Failed to reconcile Discord ticket into Firestore:', err);
            settledDiscordTradeIdsRef.current.delete(t.id);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    void reconcileDiscordTickets();
    const timer = window.setInterval(() => {
      void reconcileDiscordTickets();
    }, 12000);
    return () => window.clearInterval(timer);
  }, [fbUser, isOwner, activePage]);

  // Fetch Roblox avatar headshots for visible players
  useEffect(() => {
    const idSet = new Set<number>();
    if (user?.robloxId && user.robloxId > 0) idSet.add(user.robloxId);
    for (const r of rooms) {
      if (r.leftPlayer.userId > 0) idSet.add(r.leftPlayer.userId);
      if (r.rightPlayer && r.rightPlayer.userId > 0) idSet.add(r.rightPlayer.userId);
    }
    for (const c of coinflips) {
      if (c.leftPlayer.userId > 0) idSet.add(c.leftPlayer.userId);
      if (c.rightPlayer && c.rightPlayer.userId > 0) idSet.add(c.rightPlayer.userId);
    }
    for (const j of jackpots) {
      for (const e of j.entries) {
        if (e.userId > 0) idSet.add(e.userId);
      }
    }
    for (const m of chatMessages) {
      if (m.userId > 0) idSet.add(m.userId);
    }
    for (const l of leaderboard) {
      if (l.robloxId > 0) idSet.add(l.robloxId);
    }
    const missing = Array.from(idSet).filter((id) => !avatars[id]);
    if (missing.length === 0) return;

    fetch(`/api/roblox/avatars?userIds=${missing.slice(0, 30).join(',')}`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.avatars) {
          setAvatars((prev) => ({ ...prev, ...data.avatars }));
        }
      })
      .catch(() => {});
  }, [user?.robloxId, rooms, coinflips, jackpots, chatMessages, leaderboard, avatars]);

  // Settle completed Dice Duels atomically per user once
  useEffect(() => {
    if (!user || !fbUser) return;
    for (const room of rooms) {
      if (room.status !== 'completed') continue;
      const isLeft = room.leftPlayer.uid === user.uid;
      const isRight = room.rightPlayer?.uid === user.uid;
      if (!isLeft && !isRight) continue;
      if (settledRoomIdsRef.current.has(room.id)) continue;

      settledRoomIdsRef.current.add(room.id);
      const txId = `tx_${user.uid}_duel_${room.id}`.slice(0, 128);

      (async () => {
        try {
          const txRef = doc(db, 'transactions', txId);
          const existingTx = await getDoc(txRef);
          if (existingTx.exists()) return;

          const userWon =
            (isLeft && room.leftScore > room.rightScore) ||
            (isRight && room.rightScore > room.leftScore);
          const myWager = isLeft
            ? room.leftPlayer.wagerValue
            : room.rightPlayer?.wagerValue || 0;
          const oppWager = isLeft
            ? room.rightPlayer?.wagerValue || 0
            : room.leftPlayer.wagerValue;

          const myPets = isLeft ? room.leftPlayer.pets : room.rightPlayer?.pets || [];
          const oppPets = isLeft ? room.rightPlayer?.pets || [] : room.leftPlayer.pets;
          const myGemBet = isLeft
            ? room.leftPlayer.gemAmount ?? (myPets.length === 0 ? myWager : 0)
            : room.rightPlayer?.gemAmount ?? (myPets.length === 0 ? myWager : 0);
          const oppGemBet = isLeft
            ? room.rightPlayer?.gemAmount ?? (oppPets.length === 0 ? oppWager : 0)
            : room.leftPlayer.gemAmount ?? (oppPets.length === 0 ? oppWager : 0);

          await runTransaction(db, async (tx) => {
            const uRef = doc(db, 'users', user.uid);
            const uSnap = await tx.get(uRef);
            if (!uSnap.exists()) return;
            const ud = uSnap.data();

            const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
            const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
            const curWagered = Math.max(0, Math.round(Number(ud.totalWagered) || 0));
            const curNet = Math.round(Number(ud.netProfit) || 0);
            const curBest = Math.max(0, Math.round(Number(ud.biggestWin) || 0));
            const curPlayed = Math.max(0, Math.round(Number(ud.played) || 0));
            const curWon = Math.max(0, Math.round(Number(ud.won) || 0));
            const curLost = Math.max(0, Math.round(Number(ud.lost) || 0));

            let nextGems = curGems;
            let nextInv = [...curInv];
            if (userWon) {
              const wonPets = [...myPets, ...oppPets].map((p, idx) =>
                sanitizePetForFirestore({
                  ...p,
                  id: `${p.id}-win-${Date.now()}-${idx}`,
                })
              );
              if (wonPets.length > 0) {
                nextInv = [...wonPets, ...nextInv].slice(0, 100);
              }
              nextGems += Math.round(myGemBet + oppGemBet);
            }

            const deltaNet = userWon ? oppWager : -myWager;
            const nextWagered = curWagered + myWager;

            tx.update(uRef, {
              gems: Math.max(0, Math.round(nextGems)),
              inventory: nextInv,
              totalWagered: Math.round(nextWagered),
              netProfit: Math.round(curNet + deltaNet),
              biggestWin: userWon ? Math.max(curBest, oppWager) : curBest,
              played: curPlayed + 1,
              won: userWon ? curWon + 1 : curWon,
              lost: userWon ? curLost : curLost + 1,
              updatedAt: serverTimestamp(),
            });

            tx.set(txRef, {
              uid: user.uid,
              type: userWon ? 'duel_win' : 'duel_loss',
              description: `Dice Duel ${userWon ? 'Win' : 'Loss'} (${formatGems(myWager)})`,
              amount: Math.round(deltaNet),
              status: 'Confirmed',
              createdAt: serverTimestamp(),
            });

            tx.set(doc(db, 'leaderboard', user.uid), {
              uid: user.uid,
              robloxId: Number(ud.robloxId || 0),
              username: String(ud.robloxUsername || user.username),
              avatarUrl: String(ud.avatarUrl || ''),
              level: 0,
              totalWagered: Math.round(nextWagered),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          console.error('Duel settlement error:', err);
        }
      })();
    }
  }, [rooms, user, fbUser]);

  // Settle completed PvP Coinflips atomically per user once
  useEffect(() => {
    if (!user || !fbUser) return;
    for (const flip of coinflips) {
      if (flip.status !== 'completed' || !flip.rightPlayer) continue;
      const isLeft = flip.leftPlayer.uid === user.uid;
      const isRight = flip.rightPlayer.uid === user.uid;
      if (!isLeft && !isRight) continue;
      if (settledCoinflipIdsRef.current.has(flip.id)) continue;

      settledCoinflipIdsRef.current.add(flip.id);
      const txId = `tx_${user.uid}_cf_${flip.id}`.slice(0, 128);

      (async () => {
        try {
          const txRef = doc(db, 'transactions', txId);
          const existingTx = await getDoc(txRef);
          if (existingTx.exists()) return;

          const userWon = flip.winnerUid === user.uid;
          const myWager = isLeft ? flip.leftPlayer.wagerValue : flip.rightPlayer!.wagerValue;
          const oppWager = isLeft ? flip.rightPlayer!.wagerValue : flip.leftPlayer.wagerValue;
          const totalGemPot =
            Math.round(flip.leftPlayer.gemAmount || 0) +
            Math.round(flip.rightPlayer!.gemAmount || 0);
          const allPetPot = [...flip.leftPlayer.pets, ...flip.rightPlayer!.pets];

          await runTransaction(db, async (tx) => {
            const uRef = doc(db, 'users', user.uid);
            const uSnap = await tx.get(uRef);
            if (!uSnap.exists()) return;
            const ud = uSnap.data();

            const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
            const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
            const curWagered = Math.max(0, Math.round(Number(ud.totalWagered) || 0));
            const curNet = Math.round(Number(ud.netProfit) || 0);
            const curBest = Math.max(0, Math.round(Number(ud.biggestWin) || 0));
            const curPlayed = Math.max(0, Math.round(Number(ud.played) || 0));
            const curWon = Math.max(0, Math.round(Number(ud.won) || 0));
            const curLost = Math.max(0, Math.round(Number(ud.lost) || 0));

            let nextGems = curGems;
            let nextInv = [...curInv];
            if (userWon) {
              const wonPets = allPetPot.map((p, idx) =>
                sanitizePetForFirestore({
                  ...p,
                  id: `${p.id}-cf-${Date.now()}-${idx}`,
                })
              );
              if (wonPets.length > 0) {
                nextInv = [...wonPets, ...nextInv].slice(0, 100);
              }
              nextGems += totalGemPot;
            }

            const deltaNet = userWon ? oppWager : -myWager;
            const nextWagered = curWagered + myWager;

            tx.update(uRef, {
              gems: Math.max(0, Math.round(nextGems)),
              inventory: nextInv,
              totalWagered: Math.round(nextWagered),
              netProfit: Math.round(curNet + deltaNet),
              biggestWin: userWon ? Math.max(curBest, oppWager) : curBest,
              played: curPlayed + 1,
              won: userWon ? curWon + 1 : curWon,
              lost: userWon ? curLost : curLost + 1,
              updatedAt: serverTimestamp(),
            });

            tx.set(txRef, {
              uid: user.uid,
              type: userWon ? 'coinflip_win' : 'coinflip_loss',
              description: `Coinflip ${userWon ? 'Win' : 'Loss'} (${flip.winnerSide})`,
              amount: Math.round(deltaNet),
              status: 'Confirmed',
              createdAt: serverTimestamp(),
            });

            tx.set(doc(db, 'leaderboard', user.uid), {
              uid: user.uid,
              robloxId: Number(ud.robloxId || 0),
              username: String(ud.robloxUsername || user.username),
              avatarUrl: String(ud.avatarUrl || ''),
              level: 0,
              totalWagered: Math.round(nextWagered),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          console.error('Coinflip settlement error:', err);
        }
      })();
    }
  }, [coinflips, user, fbUser]);

  // Settle completed Jackpot rounds atomically per participant once
  useEffect(() => {
    if (!user || !fbUser) return;
    for (const jp of jackpots) {
      if (jp.status !== 'completed') continue;
      const myEntries = jp.entries.filter((e) => e.uid === user.uid);
      if (myEntries.length === 0) continue;
      if (settledJackpotIdsRef.current.has(jp.id)) continue;

      settledJackpotIdsRef.current.add(jp.id);
      const txId = `tx_${user.uid}_jp_${jp.id}`.slice(0, 128);

      (async () => {
        try {
          const txRef = doc(db, 'transactions', txId);
          const existingTx = await getDoc(txRef);
          if (existingTx.exists()) return;

          const myWager = myEntries.reduce((acc, e) => acc + e.wagerValue, 0);
          const userWon = jp.winnerUid === user.uid;
          const allPetPot = jp.entries.flatMap((e) => e.pets || []);
          const totalGemPot = jp.entries.reduce(
            (acc, e) => acc + Math.round(Number(e.gemAmount) || 0),
            0
          );
          const oppValue = Math.max(0, jp.totalValue - myWager);

          await runTransaction(db, async (tx) => {
            const uRef = doc(db, 'users', user.uid);
            const uSnap = await tx.get(uRef);
            if (!uSnap.exists()) return;
            const ud = uSnap.data();

            const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
            const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
            const curWagered = Math.max(0, Math.round(Number(ud.totalWagered) || 0));
            const curNet = Math.round(Number(ud.netProfit) || 0);
            const curBest = Math.max(0, Math.round(Number(ud.biggestWin) || 0));
            const curPlayed = Math.max(0, Math.round(Number(ud.played) || 0));
            const curWon = Math.max(0, Math.round(Number(ud.won) || 0));
            const curLost = Math.max(0, Math.round(Number(ud.lost) || 0));

            let nextGems = curGems;
            let nextInv = [...curInv];
            if (userWon) {
              const wonPets = allPetPot.map((p, idx) =>
                sanitizePetForFirestore({
                  ...p,
                  id: `${p.id}-jp-${Date.now()}-${idx}`,
                })
              );
              if (wonPets.length > 0) {
                nextInv = [...wonPets, ...nextInv].slice(0, 100);
              }
              nextGems += totalGemPot;
            }

            const deltaNet = userWon ? oppValue : -myWager;
            const nextWagered = curWagered + myWager;

            tx.update(uRef, {
              gems: Math.max(0, Math.round(nextGems)),
              inventory: nextInv,
              totalWagered: Math.round(nextWagered),
              netProfit: Math.round(curNet + deltaNet),
              biggestWin: userWon ? Math.max(curBest, oppValue) : curBest,
              played: curPlayed + 1,
              won: userWon ? curWon + 1 : curWon,
              lost: userWon ? curLost : curLost + 1,
              updatedAt: serverTimestamp(),
            });

            tx.set(txRef, {
              uid: user.uid,
              type: userWon ? 'jackpot_win' : 'jackpot_loss',
              description: `Jackpot Vault ${userWon ? 'Win' : 'Entry'} (${formatGems(jp.totalValue)} Pot)`,
              amount: Math.round(deltaNet),
              status: 'Confirmed',
              createdAt: serverTimestamp(),
            });

            tx.set(doc(db, 'leaderboard', user.uid), {
              uid: user.uid,
              robloxId: Number(ud.robloxId || 0),
              username: String(ud.robloxUsername || user.username),
              avatarUrl: String(ud.avatarUrl || ''),
              level: 0,
              totalWagered: Math.round(nextWagered),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          console.error('Jackpot settlement error:', err);
        }
      })();
    }
  }, [jackpots, user, fbUser]);

  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleDiscordSignIn = async () => {
    const status = await startDiscordOAuthPopup();
    setDiscordSession(status);
    if (!status.connected || !status.discordUser) return;

    const dUser = status.discordUser;
    const joined =
      status.guildJoinStatus === 'joined' ||
      status.guildJoinStatus === 'already_member' ||
      Boolean(status.profile?.guildJoined);

    if (fbUser) {
      await updateDoc(doc(db, 'users', fbUser.uid), {
        discordId: dUser.id,
        discordUsername: dUser.username,
        discordAvatarUrl: dUser.avatarUrl,
        discordGuildJoined: joined,
        updatedAt: serverTimestamp(),
      });
    } else {
      applyDiscordSessionAsUser(status);
    }

    const joinNote =
      status.guildJoinStatus === 'joined'
        ? 'Added to our Discord server!'
        : status.guildJoinStatus === 'already_member'
          ? 'Already in our Discord server!'
          : 'Discord verified!';
    notify('Discord Linked', `@${dUser.username} · ${joinNote}`);
  };

  const handleLinkRoblox = async (data: {
    robloxId: number;
    robloxUsername: string;
    displayName: string;
    avatarUrl: string;
    isVerified: boolean;
    verificationMethod: string;
  }) => {
    if (fbUser) {
      try {
        await updateDoc(doc(db, 'users', fbUser.uid), {
          robloxId: Math.round(data.robloxId),
          robloxUsername: data.robloxUsername,
          displayName: data.displayName,
          avatarUrl: data.avatarUrl,
          isVerified: data.isVerified,
          verificationMethod: data.verificationMethod,
          updatedAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'leaderboard', fbUser.uid), {
          uid: fbUser.uid,
          robloxId: Math.round(data.robloxId),
          username: data.robloxUsername,
          avatarUrl: data.avatarUrl,
          level: 0,
          totalWagered: user?.totalWagered || 0,
          updatedAt: serverTimestamp(),
        });
        notify('Roblox Linked', `@${data.robloxUsername} verified & synced.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${fbUser.uid}`);
      }
      return;
    }

    if (discordSession?.connected) {
      const res = await fetch('/api/discord/link-roblox', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to link Roblox account.');
      }
      const latest = await fetchDiscordAuthStatus();
      setDiscordSession(latest);
      applyDiscordSessionAsUser(latest);
      notify('Roblox Linked', `@${data.robloxUsername} linked to your Discord profile.`);
    }
  };

  const handleAdjustUserGemsByOwner = async (
    targetUid: string,
    delta: number,
    reason: string
  ) => {
    if (!isOwner) return;
    const roundedDelta = Math.round(delta);
    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', targetUid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const curGems = Math.max(0, Math.round(Number(uSnap.data().gems) || 0));
        tx.update(uRef, {
          gems: Math.max(0, curGems + roundedDelta),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(collection(db, 'transactions')), {
          uid: targetUid,
          type: 'owner_grant',
          description: reason,
          amount: roundedDelta,
          status: 'Confirmed',
          createdAt: serverTimestamp(),
        });
      });
      notify('Owner Economy', `Adjusted Gems by ${formatGems(roundedDelta, true)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleSpawnPetForUser = async (targetUid: string, pet: PetItem) => {
    if (!isOwner) return;
    const uniquePet = sanitizePetForFirestore({
      ...pet,
      id: `${pet.id}-spawn-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    });
    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', targetUid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const curInv: PetItem[] = Array.isArray(uSnap.data().inventory) ? uSnap.data().inventory : [];
        tx.update(uRef, {
          inventory: [uniquePet, ...curInv].slice(0, 100),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(collection(db, 'transactions')), {
          uid: targetUid,
          type: 'owner_grant',
          description: `Owner Spawned ${uniquePet.name}`,
          amount: uniquePet.value,
          status: 'Confirmed',
          createdAt: serverTimestamp(),
        });
      });
      notify('Pet Spawned', `${uniquePet.name} (${formatGems(uniquePet.value)} RAP) added.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleSendChat = async (
    text: string,
    replyTo?: { username: string; snippet: string }
  ) => {
    if (!user || !fbUser) return;
    try {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        robloxId: user.robloxId,
        username: user.username,
        level: 0,
        rankColor: isOwner ? '#fbbf24' : '#38bdf8',
        text: text.slice(0, 200),
        isOwner: Boolean(isOwner),
        isAnnouncement: false,
        replyTo: replyTo || null,
        createdAt: serverTimestamp(),
      };
      const avatarSrc = user.avatarUrl || avatars[user.robloxId];
      if (avatarSrc) payload.avatarUrl = avatarSrc;
      await addDoc(collection(db, 'chat'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'chat');
    }
  };

  const handleBroadcastChat = async (text: string) => {
    if (!user || !isOwner) return;
    try {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        robloxId: user.robloxId,
        username: user.username,
        level: 0,
        rankColor: '#fbbf24',
        text: text.slice(0, 200),
        isOwner: true,
        isAnnouncement: true,
        replyTo: null,
        createdAt: serverTimestamp(),
      };
      if (user.avatarUrl) payload.avatarUrl = user.avatarUrl;
      await addDoc(collection(db, 'chat'), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'chat');
    }
  };

  const handleClearChat = async () => {
    if (!isOwner) return;
    try {
      const snap = await getDocs(query(collection(db, 'chat'), limit(60)));
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      notify('Chat Cleared', 'All chat messages removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'chat');
    }
  };

  const handleInspectPlayer = (
    username: string,
    targetUid: string,
    userId: number,
    targetIsOwner?: boolean
  ) => {
    if (user && (targetUid === user.uid || username === user.username)) {
      setInspectedProfile(user);
      return;
    }
    const lbEntry = leaderboard.find((l) => l.uid === targetUid);
    setInspectedProfile({
      uid: targetUid,
      id: userId,
      robloxId: userId,
      username,
      robloxUsername: username,
      displayName: username,
      level: 0,
      xpPercent: 0,
      rank: targetIsOwner ? 'Owner' : 'Player',
      avatarUrl: avatars[userId] || lbEntry?.avatarUrl || '',
      gems: 0,
      inventory: [],
      totalWagered: lbEntry?.totalWagered || 0,
      netProfit: 0,
      biggestWin: 0,
      played: 0,
      won: 0,
      lost: 0,
      isVerified: true,
    });
  };

  const handleCreateDepositRequest = async (
    items: PetItem[],
    gemAmount: number,
    note: string
  ): Promise<{ ticketUrl?: string | null; ticketError?: string | null }> => {
    if (!user) return {};
    const cleanItems = items.map(sanitizePetForFirestore);
    const roundedGems = Math.max(0, Math.round(Number(gemAmount) || 0));
    const tradeId = `tr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    let ticketChannelId: string | null = null;
    let ticketUrl: string | null = null;
    let ticketError: string | null = null;

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (fbUser) {
        headers['Authorization'] = `Bearer ${await fbUser.getIdToken()}`;
      }
      const ticketRes = await fetch('/api/discord/tickets/create', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          tradeId,
          type: 'deposit',
          items: cleanItems,
          gemAmount: roundedGems,
          note: note.slice(0, 200),
          robloxId: user.robloxId,
          robloxUsername: user.username,
          discordId: user.discordId,
          discordUsername: user.discordUsername,
          holderRobloxUsername: siteConfig.holderRobloxUsername,
        }),
      });
      const ticketData = await ticketRes.json().catch(() => ({}));
      ticketChannelId = typeof ticketData?.ticketChannelId === 'string' ? ticketData.ticketChannelId : null;
      ticketUrl = typeof ticketData?.ticketUrl === 'string' ? ticketData.ticketUrl : null;
      ticketError = typeof ticketData?.ticketError === 'string' ? ticketData.ticketError : null;
    } catch {
      ticketError = 'Could not reach Discord ticket service.';
    }

    if (fbUser) {
      try {
        const payload: Record<string, unknown> = {
          uid: user.uid,
          robloxId: user.robloxId,
          robloxUsername: user.username,
          type: 'deposit',
          items: cleanItems,
          gemAmount: roundedGems,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (note) payload.note = note.slice(0, 200);
        if (user.discordId) payload.discordId = user.discordId;
        if (user.discordUsername) payload.discordUsername = user.discordUsername;
        if (ticketChannelId) payload.ticketChannelId = ticketChannelId;
        if (ticketUrl) payload.ticketUrl = ticketUrl;
        await setDoc(doc(db, 'trades', tradeId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `trades/${tradeId}`);
      }
    } else if (discordSession?.connected) {
      const latest = await fetchDiscordAuthStatus().catch(() => null);
      if (latest?.connected) {
        setDiscordSession(latest);
        applyDiscordSessionAsUser(latest);
      }
    }

    notify(
      'Deposit Ticket Opened',
      ticketUrl
        ? `Private Discord ticket opened for @${siteConfig.holderRobloxUsername}.`
        : `Trade or PS99 Mail @${siteConfig.holderRobloxUsername} to confirm.`
    );
    return { ticketUrl, ticketError };
  };

  const handleCancelTrade = async (tradeId: string) => {
    try {
      if (fbUser) {
        await updateDoc(doc(db, 'trades', tradeId), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (fbUser) {
        headers['Authorization'] = `Bearer ${await fbUser.getIdToken()}`;
      }
      await fetch('/api/discord/tickets/cancel', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ tradeId }),
      }).catch(() => {});

      if (!fbUser && discordSession?.connected) {
        const latest = await fetchDiscordAuthStatus().catch(() => null);
        if (latest?.connected) {
          setDiscordSession(latest);
          applyDiscordSessionAsUser(latest);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `trades/${tradeId}`);
    }
  };

  const handleWithdrawGems = async (amount: number) => {
    if (!user || amount <= 0 || amount > user.gems) return;
    const rounded = Math.round(amount);
    const tradeId = `tr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    if (!fbUser && discordSession?.connected) {
      const res = await fetch('/api/discord/tickets/create', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tradeId,
          type: 'withdraw_gems',
          items: [],
          gemAmount: rounded,
          robloxId: user.robloxId,
          robloxUsername: user.username,
          holderRobloxUsername: siteConfig.holderRobloxUsername,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('Withdraw Failed', err.error || 'Could not queue withdrawal.');
        return;
      }
      const latest = await fetchDiscordAuthStatus().catch(() => null);
      if (latest?.connected) {
        setDiscordSession(latest);
        applyDiscordSessionAsUser(latest);
      }
      notify('Withdrawal Queued', `Private ticket opened for ${formatGems(rounded)} Gems.`);
      return;
    }

    if (!fbUser) return;

    let ticketChannelId: string | null = null;
    let ticketUrl: string | null = null;
    if (user.discordId) {
      try {
        const idToken = await fbUser.getIdToken();
        const ticketRes = await fetch('/api/discord/tickets/create', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            tradeId,
            type: 'withdraw_gems',
            items: [],
            gemAmount: rounded,
            robloxId: user.robloxId,
            robloxUsername: user.username,
            discordId: user.discordId,
            discordUsername: user.discordUsername,
            holderRobloxUsername: siteConfig.holderRobloxUsername,
          }),
        });
        const td = await ticketRes.json().catch(() => ({}));
        ticketChannelId = td?.ticketChannelId || null;
        ticketUrl = td?.ticketUrl || null;
      } catch {
        // Non-blocking
      }
    }

    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const curGems = Math.max(0, Math.round(Number(uSnap.data().gems) || 0));
        if (curGems < rounded) throw new Error('Insufficient Gems balance.');
        tx.update(uRef, {
          gems: curGems - rounded,
          updatedAt: serverTimestamp(),
        });
        const tradeDoc: Record<string, unknown> = {
          uid: user.uid,
          robloxId: user.robloxId,
          robloxUsername: user.username,
          type: 'withdraw_gems',
          items: [],
          gemAmount: rounded,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.discordId) tradeDoc.discordId = user.discordId;
        if (user.discordUsername) tradeDoc.discordUsername = user.discordUsername;
        if (ticketChannelId) tradeDoc.ticketChannelId = ticketChannelId;
        if (ticketUrl) tradeDoc.ticketUrl = ticketUrl;

        tx.set(doc(db, 'trades', tradeId), tradeDoc);
        tx.set(doc(collection(db, 'transactions')), {
          uid: user.uid,
          type: 'withdraw_gems',
          description: `Queued Gem Withdrawal (${formatGems(rounded)})`,
          amount: -rounded,
          status: 'Pending',
          createdAt: serverTimestamp(),
        });
      });
      notify('Withdrawal Queued', `Requested ${formatGems(rounded)} Gems from @${siteConfig.holderRobloxUsername}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'trades');
    }
  };

  const handleWithdrawPets = async (petIds: string[]) => {
    if (!user || petIds.length === 0) return;
    const withdrawn = user.inventory.filter((p) => petIds.includes(p.id)).map(sanitizePetForFirestore);
    if (withdrawn.length === 0) return;
    const val = withdrawn.reduce((a, p) => a + p.value, 0);
    const tradeId = `tr-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    if (!fbUser && discordSession?.connected) {
      const res = await fetch('/api/discord/tickets/create', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tradeId,
          type: 'withdraw_items',
          items: withdrawn,
          gemAmount: 0,
          robloxId: user.robloxId,
          robloxUsername: user.username,
          holderRobloxUsername: siteConfig.holderRobloxUsername,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('Withdraw Failed', err.error || 'Could not queue withdrawal.');
        return;
      }
      setSelectedPetIds([]);
      const latest = await fetchDiscordAuthStatus().catch(() => null);
      if (latest?.connected) {
        setDiscordSession(latest);
        applyDiscordSessionAsUser(latest);
      }
      notify('Pet Withdrawal Queued', `Private ticket opened for ${withdrawn.length} pet(s).`);
      return;
    }

    if (!fbUser) return;

    let ticketChannelId: string | null = null;
    let ticketUrl: string | null = null;
    if (user.discordId) {
      try {
        const idToken = await fbUser.getIdToken();
        const ticketRes = await fetch('/api/discord/tickets/create', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            tradeId,
            type: 'withdraw_items',
            items: withdrawn,
            gemAmount: 0,
            robloxId: user.robloxId,
            robloxUsername: user.username,
            discordId: user.discordId,
            discordUsername: user.discordUsername,
            holderRobloxUsername: siteConfig.holderRobloxUsername,
          }),
        });
        const td = await ticketRes.json().catch(() => ({}));
        ticketChannelId = td?.ticketChannelId || null;
        ticketUrl = td?.ticketUrl || null;
      } catch {
        // Non-blocking
      }
    }

    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const curInv: PetItem[] = Array.isArray(uSnap.data().inventory) ? uSnap.data().inventory : [];
        const remaining = curInv.filter((p) => !petIds.includes(p.id));
        tx.update(uRef, {
          inventory: remaining,
          updatedAt: serverTimestamp(),
        });
        const tradeDoc: Record<string, unknown> = {
          uid: user.uid,
          robloxId: user.robloxId,
          robloxUsername: user.username,
          type: 'withdraw_items',
          items: withdrawn,
          gemAmount: 0,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (user.discordId) tradeDoc.discordId = user.discordId;
        if (user.discordUsername) tradeDoc.discordUsername = user.discordUsername;
        if (ticketChannelId) tradeDoc.ticketChannelId = ticketChannelId;
        if (ticketUrl) tradeDoc.ticketUrl = ticketUrl;

        tx.set(doc(db, 'trades', tradeId), tradeDoc);
        tx.set(doc(collection(db, 'transactions')), {
          uid: user.uid,
          type: 'withdraw_items',
          description: `Queued Item Withdrawal (${withdrawn.length} PS99 pets)`,
          amount: -val,
          status: 'Pending',
          createdAt: serverTimestamp(),
        });
      });
      setSelectedPetIds([]);
      notify('Pet Withdrawal Queued', `Trade @${siteConfig.holderRobloxUsername} in PS99 to claim.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'trades');
    }
  };

  const handleProcessTradeByOwner = async (
    trade: TradeRequest,
    action: 'in_trade' | 'completed' | 'declined'
  ) => {
    if (!isOwner || !user || !fbUser) return;
    try {
      const idToken = await fbUser.getIdToken();
      if (!trade.uid.startsWith('discord_')) {
        await runTransaction(db, async (tx) => {
          const tRef = doc(db, 'trades', trade.id);
          const tSnap = await tx.get(tRef);
          if (!tSnap.exists()) return;
          const curStatus = tSnap.data().status;
          if (curStatus === 'completed' || curStatus === 'declined') return;

          const uRef = doc(db, 'users', trade.uid);
          const uSnap = await tx.get(uRef);

          if (action === 'completed' && uSnap.exists() && trade.type === 'deposit') {
            const ud = uSnap.data();
            const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
            const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
            const added = trade.items.map((p, idx) =>
              sanitizePetForFirestore({
                ...p,
                id: `${p.id}-dep-${Date.now()}-${idx}`,
              })
            );
            const totalPetRap = added.reduce((a, p) => a + p.value, 0);
            const addedGems = Math.max(0, Math.round(Number(trade.gemAmount) || 0));

            tx.update(uRef, {
              gems: curGems + addedGems,
              inventory: [...added, ...curInv].slice(0, 100),
              updatedAt: serverTimestamp(),
            });

            const parts: string[] = [];
            if (added.length > 0) parts.push(`${added.length} pet(s)`);
            if (addedGems > 0) parts.push(`${formatGems(addedGems)} Gems`);

            tx.set(doc(collection(db, 'transactions')), {
              uid: trade.uid,
              type: 'deposit',
              description: `PS99 Deposit Confirmed (${parts.join(' + ') || 'Custom'})`,
              amount: totalPetRap + addedGems,
              status: 'Confirmed',
              createdAt: serverTimestamp(),
            });
          }

          // Refund reserved items/gems if Owner declines a withdrawal
          if (action === 'declined' && uSnap.exists()) {
            if (trade.type === 'withdraw_gems' && trade.gemAmount > 0) {
              const curGems = Math.max(0, Math.round(Number(uSnap.data().gems) || 0));
              tx.update(uRef, {
                gems: curGems + trade.gemAmount,
                updatedAt: serverTimestamp(),
              });
            } else if (trade.type === 'withdraw_items' && trade.items.length > 0) {
              const curInv: PetItem[] = Array.isArray(uSnap.data().inventory)
                ? uSnap.data().inventory
                : [];
              tx.update(uRef, {
                inventory: [...trade.items.map(sanitizePetForFirestore), ...curInv].slice(0, 100),
                updatedAt: serverTimestamp(),
              });
            }
          }

          tx.update(tRef, {
            status: action,
            handledBy: user.username,
            handledVia: 'onsite',
            updatedAt: serverTimestamp(),
          });
        });
      }

      // Sync onsite approval/decline back to the live Discord ticket embed
      await fetch('/api/discord/tickets/sync-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          tradeId: trade.id,
          action,
          handledBy: user.username,
          holderRobloxUsername: siteConfig.holderRobloxUsername,
        }),
      }).catch(() => {});

      // Refresh admin tickets list immediately
      const ticketRefresh = await fetch('/api/discord/admin/tickets', {
        headers: { Authorization: `Bearer ${idToken}` },
      }).catch(() => null);
      if (ticketRefresh?.ok) {
        const td = await ticketRefresh.json().catch(() => null);
        if (Array.isArray(td?.tickets)) {
          setDiscordTickets(
            td.tickets.map((t: any) => ({
              id: String(t.id),
              uid: String(t.firebaseUid || t.uid),
              robloxId: Number(t.robloxId || 0),
              robloxUsername: String(t.robloxUsername || ''),
              type: t.type,
              note: typeof t.note === 'string' ? t.note : undefined,
              items: Array.isArray(t.items) ? t.items : [],
              gemAmount: Math.max(0, Math.round(Number(t.gemAmount) || 0)),
              status: t.status || 'pending',
              handledBy: typeof t.handledBy === 'string' ? t.handledBy : undefined,
              handledVia: t.handledVia,
              discordId: t.discordId,
              discordUsername: t.discordUsername,
              ticketChannelId: t.ticketChannelId,
              ticketUrl: t.ticketUrl,
              createdAtText: t.createdAtMs
                ? new Date(Number(t.createdAtMs)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Just now',
            }))
          );
        }
      }

      notify('Trade Updated', `@${trade.robloxUsername} request marked ${action.replace('_', ' ')}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `trades/${trade.id}`);
    }
  };

  const handleUpdateSiteConfig = async (next: SiteConfig) => {
    if (!isOwner) return;
    try {
      await setDoc(doc(db, 'siteConfig', 'main'), {
        holderRobloxUsername: next.holderRobloxUsername.trim() || OWNER_USERNAME,
        tradeServerUrl: next.tradeServerUrl.trim(),
        queueOpen: next.queueOpen,
        showHolidayLights: next.showHolidayLights,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'siteConfig/main');
    }
  };

  const handleOpenJoinDuel = (room: DiceRoom) => {
    if (!user || !fbUser) {
      setAuthOpen(true);
      return;
    }
    if (room.status !== 'waiting' || room.createdByUid === user.uid) {
      setActiveMatchRoomId(room.id);
      return;
    }
    setWagerModal({ mode: 'join-duel', room });
  };

  const handleCreateDuel = async (payload: {
    pets: PetItem[];
    gemAmount: number;
    firstTo: 3 | 5;
  }) => {
    if (!user || !fbUser) {
      setAuthOpen(true);
      return;
    }
    const cleanPets = payload.pets.map(sanitizePetForFirestore);
    const gemBet = Math.max(0, Math.round(payload.gemAmount));
    const petsValue = cleanPets.reduce((a, p) => a + p.value, 0);
    const wagerValue = Math.round(petsValue + gemBet);
    if (wagerValue <= 0) return;

    const petIdsToLock = new Set(cleanPets.map((p) => p.id));
    const roomId = `room-${Date.now()}-${Math.floor(Math.random() * 9999)}`;

    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const ud = uSnap.data();
        const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
        const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
        const remaining = curInv.filter((p) => !petIdsToLock.has(p.id));
        if (cleanPets.length > 0 && curInv.length - remaining.length !== cleanPets.length) {
          throw new Error('Selected pets are no longer in your vault.');
        }
        if (curGems < gemBet) {
          throw new Error('Insufficient Gems balance.');
        }

        tx.update(uRef, {
          gems: curGems - gemBet,
          inventory: remaining,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'rooms', roomId), {
          id: roomId,
          createdByUid: user.uid,
          status: 'waiting',
          firstTo: payload.firstTo === 5 ? 5 : 3,
          leftScore: 0,
          rightScore: 0,
          totalValue: wagerValue,
          seedCommitment: randomHex64(),
          clientSeed: `ps99flip-${Math.floor(Math.random() * 99999)}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          leftPlayer: {
            uid: user.uid,
            userId: user.robloxId,
            username: user.username,
            level: 0,
            rank: isOwner ? 'Owner' : 'Player',
            avatarUrl: user.avatarUrl || avatars[user.robloxId] || '',
            colors: ['Red', 'Green'],
            wagerValue,
            pets: cleanPets,
            gemAmount: gemBet,
          },
          rightPlayer: null,
          rounds: [],
        });
      });

      setActiveMatchRoomId(roomId);
      notify('Duel Created', `Room opened for ${formatGems(wagerValue)} — waiting for opponent.`);
    } catch (err) {
      notify('Cannot Create Duel', err instanceof Error ? err.message : 'Unable to create room.');
    }
  };

  const handleJoinDuel = async (
    room: DiceRoom,
    payload: { pets: PetItem[]; gemAmount: number }
  ) => {
    if (!user || !fbUser) return;
    const cleanPets = payload.pets.map(sanitizePetForFirestore);
    const gemBet = Math.max(0, Math.round(payload.gemAmount));
    const totalWager = Math.round(cleanPets.reduce((a, p) => a + p.value, 0) + gemBet);
    const petIdsToLock = new Set(cleanPets.map((p) => p.id));

    try {
      await runTransaction(db, async (tx) => {
        const rRef = doc(db, 'rooms', room.id);
        const rSnap = await tx.get(rRef);
        if (!rSnap.exists()) throw new Error('Room no longer exists.');
        const rd = rSnap.data();
        if (rd.status !== 'waiting') throw new Error('Room already started.');
        if (rd.createdByUid === user.uid) throw new Error('You cannot join your own room.');

        const target = Number(rd.leftPlayer?.wagerValue || 0);
        const minReq = Math.max(1, Math.floor(target * 0.9));
        const maxReq = Math.ceil(target * 1.1);
        if (totalWager < minReq || totalWager > maxReq) {
          throw new Error('Wager must be within ±10% of the room value.');
        }

        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const ud = uSnap.data();
        const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
        const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
        const remaining = curInv.filter((p) => !petIdsToLock.has(p.id));
        if (cleanPets.length > 0 && curInv.length - remaining.length !== cleanPets.length) {
          throw new Error('Selected pets are no longer in your vault.');
        }
        if (curGems < gemBet) throw new Error('Insufficient Gems balance.');

        tx.update(uRef, {
          gems: curGems - gemBet,
          inventory: remaining,
          updatedAt: serverTimestamp(),
        });

        tx.update(rRef, {
          status: 'live',
          totalValue: Math.round(target + totalWager),
          rightPlayer: {
            uid: user.uid,
            userId: user.robloxId,
            username: user.username,
            level: 0,
            rank: isOwner ? 'Owner' : 'Player',
            avatarUrl: user.avatarUrl || avatars[user.robloxId] || '',
            colors: ['Purple', 'Blue'],
            wagerValue: totalWager,
            pets: cleanPets,
            gemAmount: gemBet,
          },
          updatedAt: serverTimestamp(),
        });
      });

      setActiveMatchRoomId(room.id);
    } catch (err) {
      notify('Cannot Join Duel', err instanceof Error ? err.message : 'Unable to join room.');
    }
  };

  const handleCancelDuel = async (room: DiceRoom) => {
    if (!user || !fbUser) return;
    try {
      await runTransaction(db, async (tx) => {
        const rRef = doc(db, 'rooms', room.id);
        const rSnap = await tx.get(rRef);
        if (!rSnap.exists()) return;
        const rd = rSnap.data();
        if (rd.status !== 'waiting' || rd.createdByUid !== user.uid) {
          throw new Error('Room can no longer be canceled.');
        }

        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (uSnap.exists()) {
          const ud = uSnap.data();
          const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
          const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
          const lp = rd.leftPlayer;
          const refundPets: PetItem[] = Array.isArray(lp?.pets)
            ? lp.pets.map(sanitizePetForFirestore)
            : [];
          const refundGems = Math.max(
            0,
            Math.round(Number(lp?.gemAmount ?? (refundPets.length === 0 ? lp?.wagerValue : 0)) || 0)
          );

          tx.update(uRef, {
            gems: curGems + refundGems,
            inventory: [...refundPets, ...curInv].slice(0, 100),
            updatedAt: serverTimestamp(),
          });
        }

        tx.delete(rRef);
      });
      if (activeMatchRoomId === room.id) setActiveMatchRoomId(null);
      notify('Duel Canceled', 'Your wagered Pets & Gems were returned.');
    } catch (err) {
      notify('Cannot Cancel', err instanceof Error ? err.message : 'Unable to cancel duel.');
    }
  };

  const handleUpdateRoom = async (updated: DiceRoom) => {
    try {
      await updateDoc(doc(db, 'rooms', updated.id), {
        leftScore: Math.round(updated.leftScore),
        rightScore: Math.round(updated.rightScore),
        status: updated.status,
        rounds: updated.rounds,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${updated.id}`);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!isOwner) return;
    try {
      await deleteDoc(doc(db, 'rooms', roomId));
      if (activeMatchRoomId === roomId) setActiveMatchRoomId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rooms/${roomId}`);
    }
  };

  const handleCreateCoinflip = async (payload: {
    pets: PetItem[];
    gemAmount: number;
    side: CoinSide;
  }) => {
    if (!user || !fbUser) {
      setAuthOpen(true);
      return;
    }
    const cleanPets = payload.pets.map(sanitizePetForFirestore);
    const gemBet = Math.max(0, Math.round(payload.gemAmount));
    const wagerValue = Math.round(cleanPets.reduce((a, p) => a + p.value, 0) + gemBet);
    if (wagerValue <= 0) return;

    const petIdsToLock = new Set(cleanPets.map((p) => p.id));
    const flipId = `cf-${Date.now()}-${Math.floor(Math.random() * 9999)}`;

    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const ud = uSnap.data();
        const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
        const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
        const remaining = curInv.filter((p) => !petIdsToLock.has(p.id));
        if (cleanPets.length > 0 && curInv.length - remaining.length !== cleanPets.length) {
          throw new Error('Selected pets are no longer in your vault.');
        }
        if (curGems < gemBet) throw new Error('Insufficient Gems balance.');

        tx.update(uRef, {
          gems: curGems - gemBet,
          inventory: remaining,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'coinflips', flipId), {
          id: flipId,
          createdByUid: user.uid,
          status: 'waiting',
          creatorSide: payload.side,
          totalValue: wagerValue,
          seedCommitment: randomHex64(),
          clientSeed: `ps99cf-${Math.floor(Math.random() * 99999)}`,
          leftPlayer: {
            uid: user.uid,
            userId: user.robloxId,
            username: user.username,
            level: 0,
            rank: isOwner ? 'Owner' : 'Player',
            avatarUrl: user.avatarUrl || avatars[user.robloxId] || '',
            side: payload.side,
            wagerValue,
            pets: cleanPets,
            gemAmount: gemBet,
          },
          rightPlayer: null,
          winnerSide: null,
          winnerUid: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      setActiveCoinflipId(flipId);
      notify(
        'Coinflip Posted',
        `Waiting on ${payload.side} side for ${formatGems(wagerValue)}.`
      );
    } catch (err) {
      notify('Cannot Create Coinflip', err instanceof Error ? err.message : 'Unable to post.');
    }
  };

  const handleJoinCoinflip = async (
    game: CoinflipGame,
    payload: { pets: PetItem[]; gemAmount: number }
  ) => {
    if (!user || !fbUser) return;
    const cleanPets = payload.pets.map(sanitizePetForFirestore);
    const gemBet = Math.max(0, Math.round(payload.gemAmount));
    const totalWager = Math.round(cleanPets.reduce((a, p) => a + p.value, 0) + gemBet);
    const petIdsToLock = new Set(cleanPets.map((p) => p.id));

    try {
      await runTransaction(db, async (tx) => {
        const fRef = doc(db, 'coinflips', game.id);
        const fSnap = await tx.get(fRef);
        if (!fSnap.exists()) throw new Error('Coinflip no longer exists.');
        const fd = fSnap.data();
        if (fd.status !== 'waiting') throw new Error('Coinflip already completed.');
        if (fd.createdByUid === user.uid) throw new Error('You cannot join your own flip.');

        const target = Number(fd.leftPlayer?.wagerValue || 0);
        const minReq = Math.max(1, Math.floor(target * 0.9));
        const maxReq = Math.ceil(target * 1.1);
        if (totalWager < minReq || totalWager > maxReq) {
          throw new Error('Wager must be within ±10% of the posted flip.');
        }

        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const ud = uSnap.data();
        const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
        const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
        const remaining = curInv.filter((p) => !petIdsToLock.has(p.id));
        if (cleanPets.length > 0 && curInv.length - remaining.length !== cleanPets.length) {
          throw new Error('Selected pets are no longer in your vault.');
        }
        if (curGems < gemBet) throw new Error('Insufficient Gems balance.');

        const oppSide: CoinSide = fd.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby';
        const winnerSide: CoinSide = Math.random() < 0.5 ? 'Ruby' : 'Sapphire';
        const winnerUid = winnerSide === fd.creatorSide ? String(fd.createdByUid) : user.uid;

        tx.update(uRef, {
          gems: curGems - gemBet,
          inventory: remaining,
          updatedAt: serverTimestamp(),
        });

        tx.update(fRef, {
          status: 'completed',
          totalValue: Math.round(target + totalWager),
          rightPlayer: {
            uid: user.uid,
            userId: user.robloxId,
            username: user.username,
            level: 0,
            rank: isOwner ? 'Owner' : 'Player',
            avatarUrl: user.avatarUrl || avatars[user.robloxId] || '',
            side: oppSide,
            wagerValue: totalWager,
            pets: cleanPets,
            gemAmount: gemBet,
          },
          winnerSide,
          winnerUid,
          updatedAt: serverTimestamp(),
        });
      });

      setActiveCoinflipId(game.id);
    } catch (err) {
      notify('Cannot Join Coinflip', err instanceof Error ? err.message : 'Unable to join.');
    }
  };

  const handleCancelCoinflip = async (game: CoinflipGame) => {
    if (!user || !fbUser) return;
    try {
      await runTransaction(db, async (tx) => {
        const fRef = doc(db, 'coinflips', game.id);
        const fSnap = await tx.get(fRef);
        if (!fSnap.exists()) return;
        const fd = fSnap.data();
        if (fd.status !== 'waiting' || fd.createdByUid !== user.uid) {
          throw new Error('Coinflip can no longer be canceled.');
        }

        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (uSnap.exists()) {
          const ud = uSnap.data();
          const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
          const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
          const lp = fd.leftPlayer;
          const refundPets: PetItem[] = Array.isArray(lp?.pets)
            ? lp.pets.map(sanitizePetForFirestore)
            : [];
          const refundGems = Math.max(0, Math.round(Number(lp?.gemAmount) || 0));

          tx.update(uRef, {
            gems: curGems + refundGems,
            inventory: [...refundPets, ...curInv].slice(0, 100),
            updatedAt: serverTimestamp(),
          });
        }

        tx.delete(fRef);
      });
      if (activeCoinflipId === game.id) setActiveCoinflipId(null);
      notify('Coinflip Canceled', 'Your wagered Pets & Gems were returned.');
    } catch (err) {
      notify('Cannot Cancel', err instanceof Error ? err.message : 'Unable to cancel flip.');
    }
  };

  const handleJoinJackpot = async (payload: { pets: PetItem[]; gemAmount: number }) => {
    if (!user || !fbUser) {
      setAuthOpen(true);
      return;
    }
    const cleanPets = payload.pets.map(sanitizePetForFirestore);
    const gemBet = Math.max(0, Math.round(payload.gemAmount));
    const totalWager = Math.round(cleanPets.reduce((a, p) => a + p.value, 0) + gemBet);
    if (totalWager <= 0) return;

    const petIdsToLock = new Set(cleanPets.map((p) => p.id));
    const existingRoundId = activeJackpot?.id;
    const roundId = existingRoundId || `jp-${Date.now()}-${Math.floor(Math.random() * 9999)}`;

    try {
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const ud = uSnap.data();
        const curGems = Math.max(0, Math.round(Number(ud.gems) || 0));
        const curInv: PetItem[] = Array.isArray(ud.inventory) ? ud.inventory : [];
        const remaining = curInv.filter((p) => !petIdsToLock.has(p.id));
        if (cleanPets.length > 0 && curInv.length - remaining.length !== cleanPets.length) {
          throw new Error('Selected pets are no longer in your vault.');
        }
        if (curGems < gemBet) throw new Error('Insufficient Gems balance.');

        const jRef = doc(db, 'jackpots', roundId);
        const jSnap = existingRoundId ? await tx.get(jRef) : null;

        if (jSnap && jSnap.exists() && jSnap.data().status === 'waiting') {
          const jd = jSnap.data();
          const curEntries: JackpotEntry[] = Array.isArray(jd.entries) ? jd.entries : [];
          if (curEntries.length >= 50) throw new Error('Current Jackpot pot is full.');

          const existingUserEntry = curEntries.find((e) => e.uid === user.uid);
          const color =
            existingUserEntry?.color ||
            JACKPOT_COLORS[new Set(curEntries.map((e) => e.uid)).size % JACKPOT_COLORS.length];

          const newEntry: JackpotEntry = {
            uid: user.uid,
            userId: user.robloxId,
            username: user.username,
            avatarUrl: user.avatarUrl || avatars[user.robloxId] || '',
            color,
            wagerValue: totalWager,
            pets: cleanPets,
            gemAmount: gemBet,
          };

          const nextEntries = [...curEntries, newEntry];
          const uniqueUids = new Set(nextEntries.map((e) => e.uid));
          const curEndsAtMs = Number(jd.endsAtMs || 0);
          const nextEndsAtMs =
            uniqueUids.size >= 2 && curEndsAtMs === 0 ? Math.round(Date.now() + 20000) : curEndsAtMs;

          tx.update(uRef, {
            gems: curGems - gemBet,
            inventory: remaining,
            updatedAt: serverTimestamp(),
          });

          tx.update(jRef, {
            entries: nextEntries,
            totalValue: Math.round(Number(jd.totalValue || 0) + totalWager),
            endsAtMs: nextEndsAtMs,
            updatedAt: serverTimestamp(),
          });
        } else {
          const fallbackRoundId = `jp-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
          const newEntry: JackpotEntry = {
            uid: user.uid,
            userId: user.robloxId,
            username: user.username,
            avatarUrl: user.avatarUrl || avatars[user.robloxId] || '',
            color: JACKPOT_COLORS[0],
            wagerValue: totalWager,
            pets: cleanPets,
            gemAmount: gemBet,
          };

          tx.update(uRef, {
            gems: curGems - gemBet,
            inventory: remaining,
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'jackpots', fallbackRoundId), {
            id: fallbackRoundId,
            status: 'waiting',
            totalValue: totalWager,
            endsAtMs: 0,
            seedCommitment: randomHex64(),
            entries: [newEntry],
            winnerUid: null,
            winnerUsername: null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });

      notify('Entered Jackpot Pot', `Added ${formatGems(totalWager)} to the live vault pot!`);
    } catch (err) {
      notify('Cannot Join Pot', err instanceof Error ? err.message : 'Unable to join Jackpot.');
    }
  };

  const handleFinalizeJackpot = async (round: JackpotRound) => {
    if (!fbUser) return;
    try {
      await runTransaction(db, async (tx) => {
        const jRef = doc(db, 'jackpots', round.id);
        const jSnap = await tx.get(jRef);
        if (!jSnap.exists()) return;
        const jd = jSnap.data();
        if (jd.status !== 'waiting') return;
        const entries: JackpotEntry[] = Array.isArray(jd.entries) ? jd.entries : [];
        if (entries.length < 2) return;

        const total = entries.reduce((acc, e) => acc + e.wagerValue, 0);
        let ticket = Math.random() * total;
        let winner = entries[entries.length - 1];
        for (const e of entries) {
          ticket -= e.wagerValue;
          if (ticket <= 0) {
            winner = e;
            break;
          }
        }

        tx.update(jRef, {
          status: 'completed',
          winnerUid: winner.uid,
          winnerUsername: winner.username,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      console.error('Jackpot finalize error:', err);
    }
  };

  const handleAddPromoCode = async (code: string, amount: number) => {
    if (!isOwner) return;
    try {
      await setDoc(doc(db, 'promoCodes', code), {
        code,
        amount: Math.round(amount),
        active: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `promoCodes/${code}`);
    }
  };

  const handleRedeemCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!user || !fbUser) {
      setAuthOpen(true);
      return { ok: false, message: 'Please sign in first to redeem promo codes.' };
    }
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) return { ok: false, message: 'Enter a valid promo code.' };

    try {
      const promoSnap = await getDoc(doc(db, 'promoCodes', code));
      if (!promoSnap.exists() || !promoSnap.data().active) {
        return { ok: false, message: 'Invalid or expired promo code.' };
      }

      const redemptionId = `${user.uid}_${code}`;
      const redRef = doc(db, 'promoRedemptions', redemptionId);
      const redSnap = await getDoc(redRef);
      if (redSnap.exists()) {
        return { ok: false, message: 'You already redeemed this promo code.' };
      }

      const reward = Math.round(Number(promoSnap.data().amount) || 0);
      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'users', user.uid);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) return;
        const curGems = Math.max(0, Math.round(Number(uSnap.data().gems) || 0));

        tx.set(redRef, {
          uid: user.uid,
          code,
          createdAt: serverTimestamp(),
        });
        tx.update(uRef, {
          gems: curGems + reward,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(collection(db, 'transactions')), {
          uid: user.uid,
          type: 'promo',
          description: `Promo Code "${code}" Redeemed`,
          amount: reward,
          status: 'Confirmed',
          createdAt: serverTimestamp(),
        });
      });

      return { ok: true, message: `Claimed +${formatGems(reward)} Gems!` };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to redeem promo code.',
      };
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#080c14] text-slate-100">
      {/* Top Bar */}
      <Navbar
        user={user}
        isOwner={isOwner}
        petRapTotal={petRapTotal}
        petCount={inventory.length}
        avatars={avatars}
        notifications={notifications}
        showHolidayLights={siteConfig.showHolidayLights}
        onGoHome={() => setActivePage('home')}
        onOpenWallet={() => setWalletOpen(true)}
        onOpenProfile={() => setInspectedProfile(user)}
        onOpenTransactions={() => setTransactionsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenOwnerPanel={() => setActivePage('owner-panel')}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={() => {
          signOut(auth).catch(() => {});
          fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
          setDiscordSession(null);
          setUser(null);
          setUserTrades([]);
          setTransactions([]);
          if (activePage === 'owner-panel') setActivePage('home');
        }}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
      />

      {toastMsg && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#101724] border border-sky-500/50 text-xs font-semibold text-white shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* 3-Column Website Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LeftSidebar
          activePage={activePage}
          isOwner={isOwner}
          onSelectPage={setActivePage}
          chatOpen={chatOpen}
          onToggleChat={() => setChatOpen((s) => !s)}
        />

        {/* Scrollable Center Viewport */}
        <main className="flex-1 min-w-0 overflow-y-auto bg-[#080c14]">
          {activePage === 'home' && (
            <HomeView
              user={user}
              isOwner={isOwner}
              petRapTotal={petRapTotal}
              avatars={avatars}
              onNavigate={setActivePage}
              onOpenProfile={() => setInspectedProfile(user)}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenDiscordInfo={() => setDiscordOpen(true)}
            />
          )}

          {activePage === 'dice-duels' && (
            <DiceDuelsView
              rooms={rooms}
              currentUid={user?.uid}
              avatars={avatars}
              onCreateRoom={() =>
                fbUser ? setWagerModal({ mode: 'create-duel' }) : setAuthOpen(true)
              }
              onJoinRoom={handleOpenJoinDuel}
              onCancelRoom={handleCancelDuel}
              onViewRoom={(room) => setActiveMatchRoomId(room.id)}
            />
          )}

          {activePage === 'coinflip' && (
            <CoinflipView
              games={coinflips}
              currentUid={user?.uid}
              avatars={avatars}
              onCreateGame={() =>
                fbUser ? setWagerModal({ mode: 'create-coinflip' }) : setAuthOpen(true)
              }
              onJoinGame={(game) =>
                fbUser ? setWagerModal({ mode: 'join-coinflip', game }) : setAuthOpen(true)
              }
              onCancelGame={handleCancelCoinflip}
              onViewGame={(game) => setActiveCoinflipId(game.id)}
            />
          )}

          {activePage === 'jackpot' && (
            <JackpotView
              activeRound={activeJackpot}
              recentRounds={recentJackpots}
              user={user}
              avatars={avatars}
              onJoinPot={() =>
                fbUser ? setWagerModal({ mode: 'join-jackpot' }) : setAuthOpen(true)
              }
              onFinalizeRound={handleFinalizeJackpot}
            />
          )}

          {activePage === 'wager-race' && (
            <WagerRaceView leaderboard={leaderboard} avatars={avatars} />
          )}

          {activePage === 'fairness' && <FairnessView />}

          {activePage === 'rewards' && <RewardsView onRedeemCode={handleRedeemCode} />}

          {activePage === 'owner-panel' && user && isOwner && (
            <OwnerPanelView
              user={user}
              petRapTotal={petRapTotal}
              liveRapPets={liveRapPets}
              rapSource={rapSource}
              rooms={rooms}
              allUsers={allUsers}
              allTrades={[
                ...allTrades,
                ...discordTickets.filter(
                  (dt) => !allTrades.some((at) => at.id === dt.id)
                ),
              ]}
              siteConfig={siteConfig}
              getFirebaseToken={async () => (fbUser ? fbUser.getIdToken() : null)}
              onUpdateSiteConfig={handleUpdateSiteConfig}
              onProcessTrade={handleProcessTradeByOwner}
              onAdjustUserGems={handleAdjustUserGemsByOwner}
              onSpawnPetForUser={handleSpawnPetForUser}
              onBroadcastChat={handleBroadcastChat}
              onClearChat={handleClearChat}
              onDeleteRoom={handleDeleteRoom}
              onAddPromoCode={handleAddPromoCode}
            />
          )}
        </main>

        {/* Right Live Chat Sidebar */}
        {chatOpen && (
          <div className="hidden lg:flex h-full">
            <LiveChatSidebar
              messages={chatMessages}
              user={user}
              avatars={avatars}
              onSendMessage={handleSendChat}
              onInspectPlayer={handleInspectPlayer}
              onOpenRules={() => setRulesOpen(true)}
              onOpenAuth={() => setAuthOpen(true)}
            />
          </div>
        )}
      </div>

      {/* Modals */}
      <WalletModal
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        inventory={inventory}
        gemsAvailable={user?.gems || 0}
        selectedIds={selectedPetIds}
        activeTrades={userTrades}
        onToggleSelect={(id) =>
          setSelectedPetIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
          )
        }
        onSelectAll={() =>
          setSelectedPetIds((prev) =>
            prev.length === inventory.length ? [] : inventory.map((p) => p.id)
          )
        }
        onOpenDeposit={() => {
          setWalletOpen(false);
          setDepositOpen(true);
        }}
        onOpenWithdraw={() => {
          setWalletOpen(false);
          setWithdrawOpen(true);
        }}
      />

      <DepositModal
        open={depositOpen}
        onClose={() => setDepositOpen(false)}
        siteConfig={siteConfig}
        robloxUsername={user?.robloxUsername || ''}
        discordId={user?.discordId || discordSession?.discordUser?.id}
        discordUsername={user?.discordUsername || discordSession?.discordUser?.username}
        discordGuildJoined={
          user?.discordGuildJoined ||
          discordSession?.guildJoinStatus === 'joined' ||
          discordSession?.guildJoinStatus === 'already_member'
        }
        liveRapPets={liveRapPets}
        userTrades={userTrades}
        onVerifyDiscord={handleDiscordSignIn}
        onCreateDepositRequest={handleCreateDepositRequest}
        onCancelTrade={handleCancelTrade}
      />

      <WithdrawModal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        siteConfig={siteConfig}
        gemsAvailable={user?.gems || 0}
        selectedPets={inventory.filter((p) => selectedPetIds.includes(p.id))}
        onWithdrawGems={handleWithdrawGems}
        onWithdrawPets={handleWithdrawPets}
      />

      <ProfileModal
        open={Boolean(inspectedProfile)}
        onClose={() => setInspectedProfile(null)}
        profile={inspectedProfile}
        completedMatches={completedRooms}
        avatars={avatars}
        onViewMatch={(room) => setActiveMatchRoomId(room.id)}
      />

      <DiceMatchModal
        open={Boolean(activeMatchRoom)}
        onClose={() => setActiveMatchRoomId(null)}
        room={activeMatchRoom}
        currentUid={user?.uid}
        isOwner={isOwner}
        avatars={avatars}
        onUpdateRoom={handleUpdateRoom}
      />

      <CoinflipMatchModal
        open={Boolean(activeCoinflip)}
        onClose={() => setActiveCoinflipId(null)}
        game={activeCoinflip}
        avatars={avatars}
      />

      <PvPWagerModal
        open={Boolean(wagerModal)}
        onClose={() => setWagerModal(null)}
        title={
          wagerModal?.mode === 'create-duel'
            ? 'Create PvP Dice Duel'
            : wagerModal?.mode === 'join-duel'
              ? 'Join Dice Duel'
              : wagerModal?.mode === 'create-coinflip'
                ? 'Create PvP Coinflip'
                : wagerModal?.mode === 'join-coinflip'
                  ? 'Join PvP Coinflip'
                  : 'Join Jackpot Vault Pot'
        }
        subtitle={
          wagerModal?.mode === 'join-duel' || wagerModal?.mode === 'join-coinflip'
            ? 'Match the opponent wager (±10%) with PS99 Pets and/or Gems.'
            : wagerModal?.mode === 'join-jackpot'
              ? 'Deposit PS99 Pets and/or Gems into the live multi-player pot.'
              : 'Wager PS99 Pets and/or Gems — other players can join live.'
        }
        submitLabel={
          wagerModal?.mode === 'create-duel'
            ? 'Post Duel Room'
            : wagerModal?.mode === 'join-duel'
              ? 'Join & Start Duel'
              : wagerModal?.mode === 'create-coinflip'
                ? 'Post Coinflip'
                : wagerModal?.mode === 'join-coinflip'
                  ? 'Join & Flip Coin'
                  : 'Deposit Into Pot'
        }
        inventory={inventory}
        gemsAvailable={user?.gems || 0}
        showMatchTarget={wagerModal?.mode === 'create-duel'}
        showSideSelector={wagerModal?.mode === 'create-coinflip'}
        lockedSide={
          wagerModal?.mode === 'join-coinflip'
            ? wagerModal.game.creatorSide === 'Ruby'
              ? 'Sapphire'
              : 'Ruby'
            : undefined
        }
        requiredWager={
          wagerModal?.mode === 'join-duel'
            ? wagerModal.room.leftPlayer.wagerValue
            : wagerModal?.mode === 'join-coinflip'
              ? wagerModal.game.leftPlayer.wagerValue
              : undefined
        }
        onOpenDeposit={() => setDepositOpen(true)}
        onSubmit={async (payload) => {
          if (!wagerModal) return;
          if (wagerModal.mode === 'create-duel') {
            await handleCreateDuel(payload);
          } else if (wagerModal.mode === 'join-duel') {
            await handleJoinDuel(wagerModal.room, payload);
          } else if (wagerModal.mode === 'create-coinflip') {
            await handleCreateCoinflip(payload);
          } else if (wagerModal.mode === 'join-coinflip') {
            await handleJoinCoinflip(wagerModal.game, payload);
          } else if (wagerModal.mode === 'join-jackpot') {
            await handleJoinJackpot(payload);
          }
        }}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        isSignedIn={Boolean(fbUser || discordSession?.connected)}
        firebaseEmail={fbUser?.email}
        discordUsername={user?.discordUsername || discordSession?.discordUser?.username}
        discordGuildJoined={
          user?.discordGuildJoined ||
          discordSession?.guildJoinStatus === 'joined' ||
          discordSession?.guildJoinStatus === 'already_member'
        }
        onGoogleSignIn={handleGoogleSignIn}
        onDiscordSignIn={handleDiscordSignIn}
        onLinkRoblox={handleLinkRoblox}
      />

      <TransactionHistoryModal
        open={transactionsOpen}
        onClose={() => setTransactionsOpen(false)}
        transactions={transactions}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        isOwner={isOwner}
        showHolidayLights={siteConfig.showHolidayLights}
        onToggleHolidayLights={() =>
          handleUpdateSiteConfig({
            ...siteConfig,
            showHolidayLights: !siteConfig.showHolidayLights,
          })
        }
        chatOpen={chatOpen}
        onToggleChat={() => setChatOpen((s) => !s)}
      />

      <ChatRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      <DiscordModal open={discordOpen} onClose={() => setDiscordOpen(false)} />
    </div>
  );
}
