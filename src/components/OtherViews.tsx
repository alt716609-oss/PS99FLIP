import React, { useState } from 'react';
import { CheckCircle2, Gift, Loader2, ShieldCheck, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../types';
import { formatGems } from '../data/mockData';
import { AvatarImage } from './Icons';

const PRIZE_TIERS = [20_000_000_000, 12_000_000_000, 8_000_000_000, 4_500_000_000, 2_500_000_000, 1_500_000_000];

export function WagerRaceView({
  leaderboard,
  avatars,
}: {
  leaderboard: LeaderboardEntry[];
  avatars: Record<number, string>;
}) {
  return (
    <div className="max-w-4xl mx-auto p-5 lg:p-6 space-y-5">
      <div className="rounded-2xl bg-[#101724] border border-slate-800 p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h1 className="font-display text-xl font-bold text-white">Weekly Wager Race</h1>
              <p className="text-xs text-slate-400">Live player standings synced from cloud wagers</p>
            </div>
          </div>
          <span className="font-mono-num text-sm font-bold text-amber-400">Live Season</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-10 text-center">
            <Trophy className="w-7 h-7 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-white">No wagers recorded yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Play Dice Duels or Coinflip to climb the live PS99Flip leaderboard.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {leaderboard.map((row, idx) => {
              const rank = idx + 1;
              const prize = PRIZE_TIERS[idx] || 0;
              return (
                <div key={row.uid} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-7 text-center font-mono-num text-sm font-bold ${
                        rank === 1
                          ? 'text-amber-400'
                          : rank === 2
                            ? 'text-slate-200'
                            : rank === 3
                              ? 'text-orange-400'
                              : 'text-slate-500'
                      }`}
                    >
                      #{rank}
                    </span>
                    <AvatarImage
                      src={row.avatarUrl || avatars[row.robloxId]}
                      username={row.username}
                      sizeClass="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{row.username}</p>
                      <p className="text-xs text-slate-400 font-mono-num">Lvl 0</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 text-right font-mono-num">
                    <div>
                      <p className="text-[11px] text-slate-400">Wagered</p>
                      <p className="text-sm font-bold text-white">{formatGems(row.totalWagered)}</p>
                    </div>
                    {prize > 0 && (
                      <div>
                        <p className="text-[11px] text-slate-400">Prize</p>
                        <p className="text-sm font-bold text-emerald-400">{formatGems(prize)}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function FairnessView() {
  const [serverSeed, setServerSeed] = useState('');
  const [clientSeed, setClientSeed] = useState('');
  const [nonce, setNonce] = useState('1');
  const [hash, setHash] = useState('');

  const computeHash = async () => {
    if (!serverSeed.trim() || !clientSeed.trim()) return;
    const msg = `${serverSeed}:${clientSeed}:${nonce}`;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    setHash(hex);
  };

  return (
    <div className="max-w-3xl mx-auto p-5 lg:p-6 space-y-5">
      <div className="rounded-2xl bg-[#101724] border border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h1 className="font-display text-xl font-bold text-white">Provably Fair Verifier</h1>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Every Dice Duel, Coinflip, and Jackpot Vault round commits a SHA-256 server seed hash before outcomes are drawn. Verify any round outcome below using standard Web Crypto SHA-256.
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Server Seed</label>
            <input
              type="text"
              value={serverSeed}
              onChange={(e) => setServerSeed(e.target.value)}
              placeholder="Paste server seed..."
              className="w-full bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono-num text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Client Seed</label>
              <input
                type="text"
                value={clientSeed}
                onChange={(e) => setClientSeed(e.target.value)}
                placeholder="Paste client seed..."
                className="w-full bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono-num text-white focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Nonce</label>
              <input
                type="text"
                value={nonce}
                onChange={(e) => setNonce(e.target.value)}
                className="w-full bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono-num text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={computeHash}
            className="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-5 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            Compute SHA-256 Hash
          </button>
          {hash && (
            <div className="p-3 rounded-xl bg-[#080c14] border border-emerald-500/30 font-mono-num text-xs text-emerald-300 break-all">
              {hash}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function RewardsView({
  onRedeemCode,
}: {
  onRedeemCode: (code: string) => Promise<{ ok: boolean; message: string }>;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await onRedeemCode(code.trim());
      setFeedback(res);
      if (res.ok) setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-5 lg:p-6 space-y-5">
      <div className="rounded-2xl bg-[#101724] border border-slate-800 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Gift className="w-5 h-5 text-rose-400" />
          <h1 className="font-display text-xl font-bold text-white">Promo Codes &amp; Rewards</h1>
        </div>
        <p className="text-xs text-slate-400">
          Enter an active PS99Flip promo code created by the Owner to claim Gems directly to your cloud account.
        </p>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter promo code..."
            className="flex-1 bg-[#080c14] border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#e11d48] hover:bg-[#f43f5e] disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Redeem</span>
          </button>
        </form>
        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}
