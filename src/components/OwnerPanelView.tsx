import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  Crown,
  ExternalLink,
  Eye,
  Gift,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  DiceRoom,
  DiscordBotStatus,
  PetItem,
  SiteConfig,
  TradeRequest,
  UserProfile,
} from '../types';
import { formatGems } from '../data/mockData';
import { GemIcon, PetThumbnail } from './Icons';

interface OwnerPanelViewProps {
  user: UserProfile;
  petRapTotal: number;
  liveRapPets: PetItem[];
  rapSource: 'biggames' | 'fallback';
  rooms: DiceRoom[];
  allUsers: UserProfile[];
  allTrades: TradeRequest[];
  siteConfig: SiteConfig;
  getFirebaseToken?: () => Promise<string | null>;
  onUpdateSiteConfig: (next: SiteConfig) => Promise<void>;
  onProcessTrade: (trade: TradeRequest, action: 'in_trade' | 'completed' | 'declined') => Promise<void>;
  onAdjustUserGems: (targetUid: string, delta: number, reason: string) => Promise<void>;
  onSpawnPetForUser: (targetUid: string, pet: PetItem) => Promise<void>;
  onBroadcastChat: (text: string) => Promise<void>;
  onClearChat: () => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onAddPromoCode: (code: string, amount: number) => Promise<void>;
}

export function OwnerPanelView({
  user,
  petRapTotal,
  liveRapPets,
  rapSource,
  rooms,
  allUsers,
  allTrades,
  siteConfig,
  getFirebaseToken,
  onUpdateSiteConfig,
  onProcessTrade,
  onAdjustUserGems,
  onSpawnPetForUser,
  onBroadcastChat,
  onClearChat,
  onDeleteRoom,
  onAddPromoCode,
}: OwnerPanelViewProps) {
  const [targetUid, setTargetUid] = useState(user.uid);
  const [customGems, setCustomGems] = useState('1000000000');
  const [petSearch, setPetSearch] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoAmount, setPromoAmount] = useState('250000000');
  const [promoNotice, setPromoNotice] = useState<string | null>(null);
  const [holderInput, setHolderInput] = useState(siteConfig.holderRobloxUsername);
  const [serverUrlInput, setServerUrlInput] = useState(siteConfig.tradeServerUrl);
  const [configSavedNotice, setConfigSavedNotice] = useState<string | null>(null);
  const [robloxConfig, setRobloxConfig] = useState<{
    openCloudConfigured: boolean;
    cookieConfigured: boolean;
  } | null>(null);
  const [botStatus, setBotStatus] = useState<DiscordBotStatus | null>(null);
  const [botLoading, setBotLoading] = useState(false);
  const [botUpdating, setBotUpdating] = useState(false);

  const loadDiscordBotStatus = useCallback(async () => {
    if (!getFirebaseToken) return;
    setBotLoading(true);
    try {
      const token = await getFirebaseToken();
      if (!token) return;
      const res = await fetch('/api/discord/bot-status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as DiscordBotStatus;
        setBotStatus(data);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setBotLoading(false);
    }
  }, [getFirebaseToken]);

  useEffect(() => {
    setHolderInput(siteConfig.holderRobloxUsername);
    setServerUrlInput(siteConfig.tradeServerUrl);
  }, [siteConfig.holderRobloxUsername, siteConfig.tradeServerUrl]);

  useEffect(() => {
    fetch('/api/roblox/config-status')
      .then((r) => r.json())
      .then((d) => setRobloxConfig(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    void loadDiscordBotStatus();
  }, [loadDiscordBotStatus]);

  const handleToggleTicketVisibility = async () => {
    if (!getFirebaseToken || !botStatus) return;
    setBotUpdating(true);
    try {
      const token = await getFirebaseToken();
      if (!token) return;
      const nextOwnerOnly = !botStatus.ownerOnlyTickets;
      const res = await fetch('/api/discord/bot-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ownerOnlyTickets: nextOwnerOnly }),
      });
      if (res.ok) {
        setBotStatus((prev) => (prev ? { ...prev, ownerOnlyTickets: nextOwnerOnly } : prev));
      }
    } catch {
      // Ignore transient errors
    } finally {
      setBotUpdating(false);
    }
  };

  const filteredPets = useMemo(() => {
    const q = petSearch.trim().toLowerCase();
    return liveRapPets
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.rarity.toLowerCase().includes(q))
      .slice(0, 16);
  }, [liveRapPets, petSearch]);

  const activeQueueTrades = allTrades.filter(
    (t) => t.status === 'pending' || t.status === 'in_trade'
  );

  const selectedTarget = allUsers.find((u) => u.uid === targetUid) || user;

  const handleCustomGemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.round(Number(customGems));
    if (!Number.isFinite(val) || val === 0) return;
    await onAdjustUserGems(targetUid, val, 'Owner Panel Gem Adjustment');
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcement.trim()) return;
    await onBroadcastChat(announcement.trim());
    setAnnouncement('');
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const amt = Math.round(Number(promoAmount));
    if (!code || !Number.isFinite(amt) || amt <= 0) return;
    await onAddPromoCode(code, amt);
    setPromoNotice(`Promo code "${code}" active for ${formatGems(amt)} Gems.`);
    setPromoCode('');
  };

  const handleSaveHolderConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHolder = holderInput.trim();
    if (cleanHolder.length < 3) return;
    await onUpdateSiteConfig({
      ...siteConfig,
      holderRobloxUsername: cleanHolder,
      tradeServerUrl: serverUrlInput.trim(),
    });
    setConfigSavedNotice('Trade queue settings saved.');
    setTimeout(() => setConfigSavedNotice(null), 2500);
  };

  return (
    <div className="max-w-5xl mx-auto p-5 lg:p-6 space-y-6">
      {/* Owner Header */}
      <div className="rounded-2xl bg-[#101724] border border-amber-500/40 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
            <Crown className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              PS99Flip Owner Panel
            </h1>
            <p className="text-xs text-slate-400">
              Signed in as <strong className="text-amber-300">@{user.username}</strong> · Level 0
              · Live Cloud Economy &amp; Trade Queue
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-right font-mono-num">
          <div>
            <p className="text-[10px] uppercase text-amber-400 font-bold">Your Pet RAP</p>
            <p className="text-sm font-bold text-white">{formatGems(petRapTotal)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-sky-400 font-bold">Your Gems</p>
            <p className="text-sm font-bold text-white">{formatGems(user.gems)}</p>
          </div>
        </div>
      </div>

      {/* API & Secrets Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#101724] border border-slate-800 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Server className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <p className="text-xs font-bold text-white">Big Games PS99 RAP &amp; Images</p>
              <p className="text-[11px] text-slate-400">
                {rapSource === 'biggames'
                  ? `Connected (${liveRapPets.length} live pets + PNG icons)`
                  : 'Using fallback RAP feed'}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-400">Live</span>
        </div>

        <div className="rounded-2xl bg-[#101724] border border-slate-800 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-white">Roblox 2026 Bio API Secrets</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Open Cloud Key:{' '}
              <span
                className={
                  robloxConfig?.openCloudConfigured ? 'text-emerald-400' : 'text-amber-400'
                }
              >
                {robloxConfig?.openCloudConfigured ? 'Configured' : 'Not set'}
              </span>{' '}
              · Cookie:{' '}
              <span
                className={robloxConfig?.cookieConfigured ? 'text-emerald-400' : 'text-amber-400'}
              >
                {robloxConfig?.cookieConfigured ? 'Configured' : 'Not set'}
              </span>
            </p>
          </div>
          <CheckCircle2
            className={`w-5 h-5 shrink-0 ${
              robloxConfig?.openCloudConfigured || robloxConfig?.cookieConfigured
                ? 'text-emerald-400'
                : 'text-slate-500'
            }`}
          />
        </div>
      </div>

      {/* Discord Bot & Private Tickets Management */}
      <div className="rounded-2xl bg-[#101724] border border-[#5865F2]/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#5865F2]/15 border border-[#5865F2]/40 flex items-center justify-center">
              <Bot className="w-5 h-5 text-[#8ea1ff]" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Discord Bot &amp; Private Tickets
              </h2>
              <p className="text-xs text-slate-400">
                Auto-joins verified players, opens private deposit/withdraw tickets, and syncs Confirmations two ways.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDiscordBotStatus()}
              disabled={botLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#080c14] border border-slate-700 text-xs font-semibold text-slate-200 hover:border-slate-500 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${botLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {botStatus?.botInviteUrl && (
              <a
                href={botStatus.botInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5865F2] hover:bg-[#4752c4] text-xs font-semibold text-white transition-colors"
              >
                <span>Add Bot to Discord Server</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">OAuth2</p>
            <p className={`text-xs font-bold mt-1 ${botStatus?.oauthConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
              {botStatus?.oauthConfigured ? 'Configured' : 'Missing Secret'}
            </p>
          </div>
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Bot Token</p>
            <p className={`text-xs font-bold mt-1 ${botStatus?.botConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
              {botStatus?.botConfigured ? 'Configured' : 'Missing Secret'}
            </p>
          </div>
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Server ID</p>
            <p className={`text-xs font-bold mt-1 truncate ${botStatus?.guildConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
              {botStatus?.guildName || (botStatus?.guildConfigured ? botStatus.guildId : 'Missing ID')}
            </p>
          </div>
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Bot Status</p>
            <p className={`text-xs font-bold mt-1 truncate ${botStatus?.botOnline ? 'text-emerald-400' : 'text-amber-400'}`}>
              {botStatus?.botOnline ? `Online (${botStatus.botTag || 'Bot'})` : 'Offline'}
            </p>
          </div>
        </div>

        {botStatus?.error && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-200">
            {botStatus.error}
          </div>
        )}

        <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-white flex items-center gap-1.5">
              {botStatus?.ownerOnlyTickets ?? true ? (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-sky-400" />
              )}
              <span>Ticket Channel Visibility</span>
            </p>
            <p className="text-[11px] text-slate-400">
              {botStatus?.ownerOnlyTickets ?? true
                ? 'Owners Only — hidden from @everyone and hidden from players; only Owners/Staff can view and confirm.'
                : 'Owners + Depositor — hidden from @everyone, visible to Owners/Staff and the depositing player.'}
            </p>
          </div>

          <button
            type="button"
            disabled={!botStatus || botUpdating}
            onClick={() => void handleToggleTicketVisibility()}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
              botStatus?.ownerOnlyTickets ?? true
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                : 'bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25'
            }`}
          >
            {botStatus?.ownerOnlyTickets ?? true
              ? 'Mode: Owners Only'
              : 'Mode: Owners + Depositor'}
          </button>
        </div>
      </div>

      {/* Live Owner-Managed Trade Queue */}
      <div className="rounded-2xl bg-[#101724] border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-rose-400" />
            <h2 className="font-display text-base font-bold text-white">
              Owner Trade Queue ({activeQueueTrades.length} Active)
            </h2>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateSiteConfig({ ...siteConfig, queueOpen: !siteConfig.queueOpen })
            }
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
              siteConfig.queueOpen
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            Queue Status: {siteConfig.queueOpen ? 'OPEN' : 'PAUSED'}
          </button>
        </div>

        {/* Holder Config Form */}
        <form onSubmit={handleSaveHolderConfig} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={holderInput}
            onChange={(e) => setHolderInput(e.target.value)}
            placeholder="Roblox Holder Username"
            className="bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
          />
          <input
            type="url"
            value={serverUrlInput}
            onChange={(e) => setServerUrlInput(e.target.value)}
            placeholder="Optional Private Server Join URL..."
            className="bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
          >
            Save Holder Settings
          </button>
        </form>
        {configSavedNotice && <p className="text-xs text-emerald-400">{configSavedNotice}</p>}

        {/* Active Requests */}
        {activeQueueTrades.length === 0 ? (
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-6 text-center text-xs text-slate-400">
            No pending deposit or withdrawal requests in the trade queue right now.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {activeQueueTrades.map((trade) => (
              <div
                key={trade.id}
                className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-white">@{trade.robloxUsername}</span>
                    {trade.discordUsername && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#5865F2]/20 text-[#9aa9ff]">
                        Discord: @{trade.discordUsername}
                      </span>
                    )}
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">
                      {trade.type.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                      {trade.status.replace('_', ' ')}
                    </span>
                    {trade.handledVia && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                        {trade.handledVia === 'discord' ? 'Handled via Discord' : 'Onsite'}
                      </span>
                    )}
                    {trade.ticketUrl && (
                      <a
                        href={trade.ticketUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 transition-colors"
                      >
                        <span>Open Ticket</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-slate-300">
                    {[
                      trade.items.length > 0
                        ? trade.items.map((p) => `${p.name} (${formatGems(p.value)})`).join(', ')
                        : null,
                      trade.gemAmount > 0 ? `${formatGems(trade.gemAmount)} Gems` : null,
                    ]
                      .filter(Boolean)
                      .join(' + ') || 'Custom Request'}
                  </p>
                  {trade.note && <p className="text-[11px] text-slate-400">Note: {trade.note}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {trade.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => onProcessTrade(trade, 'in_trade')}
                      className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      Start Trade
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onProcessTrade(trade, 'completed')}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    Approve &amp; Complete
                  </button>
                  <button
                    type="button"
                    onClick={() => onProcessTrade(trade, 'declined')}
                    className="bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Gems & Live Pet Spawner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Gem Controls */}
        <div className="rounded-2xl bg-[#101724] border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GemIcon className="w-4 h-4" />
              <h2 className="font-display text-base font-bold text-white">
                Owner Gem Controls
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Users className="w-3.5 h-3.5" />
              <span>{allUsers.length} user(s)</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Target Player Account
            </label>
            <select
              value={targetUid}
              onChange={(e) => setTargetUid(e.target.value)}
              className="w-full bg-[#080c14] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
            >
              {allUsers.length === 0 ? (
                <option value={user.uid}>@{user.username} (You)</option>
              ) : (
                allUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    @{u.username} — {formatGems(u.gems)} Gems ({u.inventory.length} pets)
                  </option>
                ))
              )}
            </select>
            <p className="text-[11px] text-slate-400 mt-1 font-mono-num">
              Selected: @{selectedTarget.username} · {formatGems(selectedTarget.gems)} Gems
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: '+100M', val: 100_000_000 },
              { label: '+1B', val: 1_000_000_000 },
              { label: '+10B', val: 10_000_000_000 },
              { label: '+100B', val: 100_000_000_000 },
              { label: '-100M', val: -100_000_000 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => onAdjustUserGems(targetUid, btn.val, `Owner Gem ${btn.label}`)}
                className={`px-3 py-2 rounded-xl text-xs font-mono-num font-bold border cursor-pointer transition-colors ${
                  btn.val >= 0
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleCustomGemSubmit} className="flex gap-2">
            <input
              type="number"
              value={customGems}
              onChange={(e) => setCustomGems(e.target.value)}
              placeholder="Custom Gem amount..."
              className="flex-1 bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono-num text-white focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
            >
              Apply Gems
            </button>
          </form>

          {/* Promo Code Creator */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-rose-400" />
              <h3 className="text-xs font-bold text-white">Create Cloud Promo Code</h3>
            </div>
            <form onSubmit={handleCreatePromo} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder="CODE (e.g. CHIMP)"
                className="bg-[#080c14] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
              />
              <input
                type="number"
                value={promoAmount}
                onChange={(e) => setPromoAmount(e.target.value)}
                placeholder="Gems"
                className="bg-[#080c14] border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono-num text-white focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-3 py-2 rounded-xl cursor-pointer"
              >
                Create Code
              </button>
            </form>
            {promoNotice && <p className="text-[11px] text-emerald-400">{promoNotice}</p>}
          </div>
        </div>

        {/* Live PS99 Pet Spawner */}
        <div className="rounded-2xl bg-[#101724] border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white">
              Spawn PS99 Pets → @{selectedTarget.username}
            </h2>
            <span className="text-[11px] text-slate-400">Real Big Games PNGs</span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={petSearch}
              onChange={(e) => setPetSearch(e.target.value)}
              placeholder="Search Huge or Titanic pet..."
              className="w-full bg-[#080c14] border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {filteredPets.map((pet) => (
              <div
                key={pet.id}
                className="flex items-center justify-between gap-2 bg-[#080c14] border border-slate-800 rounded-xl px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PetThumbnail pet={pet} sizeClass="w-8 h-8" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{pet.name}</p>
                    <p className="font-mono-num text-[11px] text-amber-300">
                      {formatGems(pet.value)} RAP
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSpawnPetForUser(targetUid, pet)}
                  className="inline-flex items-center gap-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Spawn</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Chat Broadcast & Active Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#101724] border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-base font-bold text-white">
                Chat &amp; Broadcast
              </h2>
            </div>
            <button
              type="button"
              onClick={onClearChat}
              className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Chat</span>
            </button>
          </div>

          <form onSubmit={handleBroadcast} className="flex gap-2">
            <input
              type="text"
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              placeholder="Send highlighted Owner announcement..."
              className="flex-1 bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold px-4 py-2 rounded-xl cursor-pointer"
            >
              Broadcast
            </button>
          </form>
        </div>

        <div className="rounded-2xl bg-[#101724] border border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <h2 className="font-display text-base font-bold text-white">
              Live Dice Duel Rooms ({rooms.length})
            </h2>
          </div>

          {rooms.length === 0 ? (
            <p className="text-xs text-slate-400">No rooms created yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {rooms.slice(0, 10).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between bg-[#080c14] border border-slate-800 rounded-lg px-3 py-1.5 text-xs"
                >
                  <span className="text-slate-300 truncate">
                    {r.leftPlayer.username} ({formatGems(r.leftPlayer.wagerValue)}) · {r.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteRoom(r.id)}
                    className="text-rose-400 hover:text-rose-300 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
