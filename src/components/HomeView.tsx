import React from 'react';
import { ArrowRight, Crown, ExternalLink, Flame, LogIn, UserCheck } from 'lucide-react';
import type { ActivePage, UserProfile } from '../types';
import {
  GAME_COINFLIP_IMG,
  GAME_DICE_IMG,
  GAME_JACKPOT_IMG,
  HERO_BANNER_IMG,
  formatGems,
} from '../data/mockData';
import { AvatarImage, GemIcon } from './Icons';

interface HomeViewProps {
  user: UserProfile | null;
  isOwner: boolean;
  petRapTotal: number;
  avatars: Record<number, string>;
  onNavigate: (page: ActivePage) => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onOpenDiscordInfo: () => void;
}

export function HomeView({
  user,
  isOwner,
  petRapTotal,
  avatars,
  onNavigate,
  onOpenProfile,
  onOpenAuth,
  onOpenDiscordInfo,
}: HomeViewProps) {
  const avatarSrc = user ? user.avatarUrl || avatars[user.id] : undefined;

  return (
    <div className="max-w-5xl mx-auto p-5 lg:p-6 space-y-6">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-sky-500/30 bg-[#101c33] min-h-[190px] flex items-center">
        <img
          src={HERO_BANNER_IMG}
          alt="PS99Flip Community Discord Giveaways"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#080c14]/95 via-[#0e1e3d]/80 to-transparent"
        />
        <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6 w-full">
          <div className="max-w-xl">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight text-balance">
              PS99FLIP — LIVE RAP FLIPS, PRIZES &amp; GIVEAWAYS
            </h1>
            <p className="text-sm sm:text-base text-sky-100/85 mt-2">
              Real-Time Pet Simulator 99 PvP Duels with Live Big Games RAP
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDiscordInfo}
            className="inline-flex items-center gap-2.5 bg-[#4f6bf6] hover:bg-[#5f79ff] active:scale-[0.98] text-white font-semibold text-sm px-6 py-3 rounded-xl shadow-lg shadow-blue-950/50 transition-all cursor-pointer whitespace-nowrap shrink-0 self-start md:self-center"
          >
            <span>Join Discord!</span>
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Welcome Back Card */}
      <section className="rounded-2xl bg-[#101724] border border-slate-800/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        {user ? (
          <>
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <div className="relative shrink-0">
                <AvatarImage src={avatarSrc} username={user.username} sizeClass="w-16 h-16" />
              </div>
              <div className="min-w-0 flex-1 max-w-md">
                <p className="text-xs text-slate-400">Welcome to PS99Flip,</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <h2 className="font-display text-lg font-bold text-white truncate">
                    {user.username}
                  </h2>
                  {isOwner && (
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" aria-label="Site Owner" />
                  )}
                  {user.isVerified && (
                    <UserCheck className="w-4 h-4 text-sky-400 shrink-0" aria-label="Verified Roblox Account" />
                  )}
                </div>

                <div className="mt-2.5">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className={`font-semibold ${isOwner ? 'text-amber-400' : 'text-sky-400'}`}>
                      {isOwner ? 'Owner' : user.rank}
                    </span>
                    <span className="font-mono-num text-slate-300 font-semibold">
                      Lvl 0
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-400 transition-all duration-300"
                      style={{ width: '0%' }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1 font-mono-num">
                    <span>0% to Lvl 1</span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <GemIcon className="w-3 h-3" />
                      RAP: {formatGems(petRapTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center flex-wrap">
              {!user.robloxId && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Link Roblox</span>
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => onNavigate('owner-panel')}
                  className="inline-flex items-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>Owner Panel</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenProfile}
                className="bg-[#172133] hover:bg-[#1f2d45] border border-slate-700 text-slate-100 text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                View profile
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Sign in &amp; Link Roblox to Play PS99Flip
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Cloud-synced account with 2026 Roblox Bio &amp; Open Cloud verification.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 bg-[#e11d48] hover:bg-[#f43f5e] text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          </div>
        )}
      </section>

      {/* Top Games Grid */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Flame className="w-5 h-5 text-rose-500" />
          <h2 className="font-display text-lg font-bold text-white">PS99 Game Modes</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('dice-duels')}
            className="group text-left rounded-2xl overflow-hidden bg-[#101724] border border-slate-800 hover:border-rose-500/50 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
              <img
                src={GAME_DICE_IMG}
                alt="Dice Duels"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#101724] via-transparent to-transparent"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">Dice Duels</h3>
                <p className="text-xs text-slate-400 mt-0.5">Live 1v1 PvP PS99 Pet &amp; Gem Duels</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 group-hover:translate-x-0.5 transition-transform">
                Play <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('coinflip')}
            className="group text-left rounded-2xl overflow-hidden bg-[#101724] border border-slate-800 hover:border-sky-500/50 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
              <img
                src={GAME_COINFLIP_IMG}
                alt="Coinflip"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#101724] via-transparent to-transparent"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">Coinflip</h3>
                <p className="text-xs text-slate-400 mt-0.5">Live PvP 50/50 Ruby vs Sapphire</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 group-hover:translate-x-0.5 transition-transform">
                Play <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('jackpot')}
            className="group text-left rounded-2xl overflow-hidden bg-[#101724] border border-slate-800 hover:border-amber-500/50 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
              <img
                src={GAME_JACKPOT_IMG}
                alt="Jackpot Vault"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#101724] via-transparent to-transparent"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">Jackpot Vault</h3>
                <p className="text-xs text-slate-400 mt-0.5">Multi-player PvP Pet &amp; Gem pot</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 group-hover:translate-x-0.5 transition-transform">
                Play <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
}
