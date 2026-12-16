import fs from 'node:fs';
import path from 'node:path';

export interface StoredPetItem {
  id: string;
  name: string;
  rarity: 'Titanic' | 'Huge' | 'Exclusive';
  value: number;
  imageUrl?: string;
  accentColor: string;
}

export interface DiscordLinkedProfile {
  discordId: string;
  discordUsername: string;
  discordDisplayName: string;
  discordAvatarUrl: string;
  firebaseUid?: string;
  robloxId: number;
  robloxUsername: string;
  displayName: string;
  avatarUrl: string;
  level: number;
  xpPercent: number;
  rank: 'Owner' | 'Player';
  gems: number;
  inventory: StoredPetItem[];
  totalWagered: number;
  netProfit: number;
  biggestWin: number;
  played: number;
  won: number;
  lost: number;
  isVerified: boolean;
  verificationMethod?: string;
  guildJoined: boolean;
  updatedAtMs: number;
}

export interface DiscordTicketTrade {
  id: string;
  uid: string;
  firebaseUid?: string;
  discordId: string;
  discordUsername: string;
  robloxId: number;
  robloxUsername: string;
  type: 'deposit' | 'withdraw_items' | 'withdraw_gems';
  note?: string;
  items: StoredPetItem[];
  gemAmount: number;
  status: 'pending' | 'in_trade' | 'completed' | 'declined';
  handledBy?: string;
  handledVia?: 'discord' | 'onsite';
  ticketChannelId?: string;
  ticketMessageId?: string;
  ticketUrl?: string;
  settledInFirebase: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DiscordStoredTransaction {
  id: string;
  discordId: string;
  type: string;
  description: string;
  amount: number;
  status: 'Confirmed' | 'Pending';
  createdAtMs: number;
}

export interface DiscordBotSettings {
  ownerOnlyTickets: boolean;
}

interface DiscordStoreData {
  profilesByDiscordId: Record<string, DiscordLinkedProfile>;
  tradesById: Record<string, DiscordTicketTrade>;
  transactionsByDiscordId: Record<string, DiscordStoredTransaction[]>;
  botSettings: DiscordBotSettings;
}

const DATA_DIR = path.resolve(process.cwd(), '.ps99flip-data');
const STORE_PATH = path.join(DATA_DIR, 'discord-store.json');

const DEFAULT_STORE: DiscordStoreData = {
  profilesByDiscordId: {},
  tradesById: {},
  transactionsByDiscordId: {},
  botSettings: {
    ownerOnlyTickets: true,
  },
};

function loadStoreFromDisk(): DiscordStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DiscordStoreData>;
    return {
      profilesByDiscordId: parsed.profilesByDiscordId || {},
      tradesById: parsed.tradesById || {},
      transactionsByDiscordId: parsed.transactionsByDiscordId || {},
      botSettings: {
        ownerOnlyTickets: parsed.botSettings?.ownerOnlyTickets !== false,
      },
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

const globalStoreRef = globalThis as typeof globalThis & {
  __ps99DiscordStore?: DiscordStoreData;
};

function getStore(): DiscordStoreData {
  if (!globalStoreRef.__ps99DiscordStore) {
    globalStoreRef.__ps99DiscordStore = loadStoreFromDisk();
  }
  return globalStoreRef.__ps99DiscordStore;
}

function persistStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(getStore(), null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist Discord store:', err);
  }
}

export function sanitizeStoredPet(pet: any): StoredPetItem {
  const out: StoredPetItem = {
    id: String(pet?.id || `pet-${Date.now()}`).slice(0, 128),
    name: String(pet?.name || 'PS99 Pet').slice(0, 64),
    rarity: pet?.rarity === 'Titanic' ? 'Titanic' : pet?.rarity === 'Exclusive' ? 'Exclusive' : 'Huge',
    value: Math.max(0, Math.round(Number(pet?.value) || 0)),
    accentColor: typeof pet?.accentColor === 'string' ? pet.accentColor.slice(0, 24) : '#38bdf8',
  };
  if (typeof pet?.imageUrl === 'string' && pet.imageUrl.trim()) {
    out.imageUrl = pet.imageUrl.trim().slice(0, 512);
  }
  return out;
}

export function getBotSettings(): DiscordBotSettings {
  return { ...getStore().botSettings };
}

export function updateBotSettings(next: Partial<DiscordBotSettings>): DiscordBotSettings {
  const store = getStore();
  if (typeof next.ownerOnlyTickets === 'boolean') {
    store.botSettings.ownerOnlyTickets = next.ownerOnlyTickets;
  }
  persistStore();
  return { ...store.botSettings };
}

export function getDiscordProfile(discordId: string): DiscordLinkedProfile | null {
  return getStore().profilesByDiscordId[discordId] || null;
}

export function upsertDiscordProfile(
  discordId: string,
  patch: Partial<DiscordLinkedProfile> & {
    discordUsername?: string;
    discordDisplayName?: string;
    discordAvatarUrl?: string;
  }
): DiscordLinkedProfile {
  const store = getStore();
  const existing = store.profilesByDiscordId[discordId];
  const next: DiscordLinkedProfile = {
    discordId,
    discordUsername: patch.discordUsername ?? existing?.discordUsername ?? 'discord_user',
    discordDisplayName:
      patch.discordDisplayName ?? existing?.discordDisplayName ?? patch.discordUsername ?? 'Player',
    discordAvatarUrl: patch.discordAvatarUrl ?? existing?.discordAvatarUrl ?? '',
    firebaseUid: patch.firebaseUid ?? existing?.firebaseUid,
    robloxId: patch.robloxId ?? existing?.robloxId ?? 0,
    robloxUsername: patch.robloxUsername ?? existing?.robloxUsername ?? patch.discordUsername ?? existing?.discordUsername ?? 'Player',
    displayName: patch.displayName ?? existing?.displayName ?? patch.discordDisplayName ?? 'Player',
    avatarUrl: patch.avatarUrl ?? existing?.avatarUrl ?? patch.discordAvatarUrl ?? '',
    level: 0,
    xpPercent: 0,
    rank: patch.rank ?? existing?.rank ?? 'Player',
    gems: typeof patch.gems === 'number' ? Math.max(0, Math.round(patch.gems)) : (existing?.gems ?? 0),
    inventory: Array.isArray(patch.inventory)
      ? patch.inventory.slice(0, 100).map(sanitizeStoredPet)
      : (existing?.inventory ?? []),
    totalWagered: patch.totalWagered ?? existing?.totalWagered ?? 0,
    netProfit: patch.netProfit ?? existing?.netProfit ?? 0,
    biggestWin: patch.biggestWin ?? existing?.biggestWin ?? 0,
    played: patch.played ?? existing?.played ?? 0,
    won: patch.won ?? existing?.won ?? 0,
    lost: patch.lost ?? existing?.lost ?? 0,
    isVerified: patch.isVerified ?? existing?.isVerified ?? false,
    verificationMethod: patch.verificationMethod ?? existing?.verificationMethod ?? 'Discord Verified',
    guildJoined: patch.guildJoined ?? existing?.guildJoined ?? false,
    updatedAtMs: Date.now(),
  };
  store.profilesByDiscordId[discordId] = next;
  persistStore();
  return next;
}

export function saveTradeTicket(trade: DiscordTicketTrade): DiscordTicketTrade {
  const store = getStore();
  store.tradesById[trade.id] = trade;
  persistStore();
  return trade;
}

export function getTradeTicket(tradeId: string): DiscordTicketTrade | null {
  return getStore().tradesById[tradeId] || null;
}

export function listTradesForDiscord(discordId: string): DiscordTicketTrade[] {
  const store = getStore();
  return Object.values(store.tradesById)
    .filter((t) => t.discordId === discordId)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 30);
}

export function listAllTicketTrades(): DiscordTicketTrade[] {
  const store = getStore();
  return Object.values(store.tradesById)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 100);
}

export function appendDiscordTransaction(
  discordId: string,
  tx: Omit<DiscordStoredTransaction, 'discordId'>
): void {
  const store = getStore();
  const list = store.transactionsByDiscordId[discordId] || [];
  list.unshift({ ...tx, discordId });
  store.transactionsByDiscordId[discordId] = list.slice(0, 50);
  persistStore();
}

export function listDiscordTransactions(discordId: string): DiscordStoredTransaction[] {
  return getStore().transactionsByDiscordId[discordId] || [];
}

export function applyTradeStatusChange(
  tradeId: string,
  nextStatus: 'in_trade' | 'completed' | 'declined',
  handledBy: string,
  handledVia: 'discord' | 'onsite'
): DiscordTicketTrade | null {
  const store = getStore();
  const trade = store.tradesById[tradeId];
  if (!trade) return null;
  if (trade.status === 'completed' || trade.status === 'declined') {
    return trade;
  }

  trade.status = nextStatus;
  trade.handledBy = handledBy;
  trade.handledVia = handledVia;
  trade.updatedAtMs = Date.now();
  if (handledVia === 'onsite') {
    trade.settledInFirebase = true;
  }

  // Update the stored Discord-linked profile so Discord-only login reflects the credit/refund immediately
  const profile = store.profilesByDiscordId[trade.discordId];
  if (profile) {
    if (nextStatus === 'completed' && trade.type === 'deposit') {
      const addedPets = trade.items.map((p, idx) =>
        sanitizeStoredPet({
          ...p,
          id: `${p.id}-dep-${Date.now()}-${idx}`,
        })
      );
      const addedGems = Math.max(0, Math.round(Number(trade.gemAmount) || 0));
      const petVal = addedPets.reduce((a, p) => a + p.value, 0);

      // Only credit Discord store if this wasn't already synced from onsite profile
      if (handledVia === 'discord') {
        profile.gems = Math.max(0, profile.gems + addedGems);
        profile.inventory = [...addedPets, ...profile.inventory].slice(0, 100);
        profile.updatedAtMs = Date.now();

        const parts: string[] = [];
        if (addedPets.length > 0) parts.push(`${addedPets.length} pet(s)`);
        if (addedGems > 0) parts.push(`${addedGems.toLocaleString()} Gems`);
        appendDiscordTransaction(trade.discordId, {
          id: `dtx-${trade.id}`,
          type: 'deposit',
          description: `PS99 Deposit Confirmed in Discord (${parts.join(' + ') || 'Custom'})`,
          amount: petVal + addedGems,
          status: 'Confirmed',
          createdAtMs: Date.now(),
        });
      }
    } else if (nextStatus === 'declined' && handledVia === 'discord') {
      if (trade.type === 'withdraw_gems' && trade.gemAmount > 0) {
        profile.gems = Math.max(0, profile.gems + trade.gemAmount);
        profile.updatedAtMs = Date.now();
      } else if (trade.type === 'withdraw_items' && trade.items.length > 0) {
        profile.inventory = [...trade.items.map(sanitizeStoredPet), ...profile.inventory].slice(0, 100);
        profile.updatedAtMs = Date.now();
      }
    }
  }

  store.tradesById[tradeId] = trade;
  persistStore();
  return trade;
}

export function markTradeSettledInFirebase(tradeId: string): DiscordTicketTrade | null {
  const store = getStore();
  const trade = store.tradesById[tradeId];
  if (!trade) return null;
  trade.settledInFirebase = true;
  trade.updatedAtMs = Date.now();
  persistStore();
  return trade;
}
