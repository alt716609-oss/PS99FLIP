import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, X } from 'lucide-react';
import type { CoinflipGame } from '../../types';
import { formatGems } from '../../data/mockData';
import { AvatarImage, GemIcon, PetThumbnail } from '../Icons';
import { ModalShell } from './ModalShell';

interface CoinflipMatchModalProps {
  open: boolean;
  onClose: () => void;
  game: CoinflipGame | null;
  avatars: Record<number, string>;
}

export function CoinflipMatchModal({
  open,
  onClose,
  game,
  avatars,
}: CoinflipMatchModalProps) {
  const [animating, setAnimating] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!open || !game) {
      setAnimating(false);
      setRevealed(false);
      return;
    }

    if (game.status === 'completed') {
      setAnimating(true);
      setRevealed(false);
      const timer = setTimeout(() => {
        setAnimating(false);
        setRevealed(true);
      }, 2400);
      return () => clearTimeout(timer);
    } else {
      setAnimating(false);
      setRevealed(false);
    }
  }, [open, game?.id, game?.status]);

  if (!game) return null;

  const oppositeSide = game.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby';
  const coinDisplaySide =
    revealed && game.winnerSide
      ? game.winnerSide
      : animating
        ? game.winnerSide || game.creatorSide
        : game.creatorSide;

  const winnerName =
    game.winnerUid === game.leftPlayer.uid
      ? game.leftPlayer.username
      : game.rightPlayer?.username;

  return (
    <ModalShell open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close coinflip modal"
          className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Animated 3D PvP Coin */}
        <div className="pt-2 flex flex-col items-center justify-center">
          <div
            key={animating ? `spin-${game.id}` : `idle-${game.id}`}
            className={`w-28 h-28 rounded-full border-4 flex flex-col items-center justify-center shadow-2xl ${
              animating ? 'animate-coin-flip' : ''
            } ${
              coinDisplaySide === 'Ruby'
                ? 'bg-gradient-to-br from-rose-500/30 via-rose-600/20 to-red-950 border-rose-500 text-rose-200 shadow-rose-950/60'
                : 'bg-gradient-to-br from-sky-400/30 via-sky-600/20 to-blue-950 border-sky-400 text-sky-200 shadow-sky-950/60'
            }`}
          >
            <span className="font-display text-lg font-extrabold tracking-wide">
              {coinDisplaySide}
            </span>
            <span className="text-[10px] uppercase tracking-widest opacity-80 font-bold">
              {game.status === 'waiting' ? 'Waiting' : animating ? 'Flipping' : 'Winner'}
            </span>
          </div>

          <div className="mt-4 text-center">
            {game.status === 'waiting' ? (
              <p className="text-xs font-semibold text-slate-400">
                Waiting for a player to join <strong className="text-white">{oppositeSide}</strong> side...
              </p>
            ) : animating ? (
              <p className="text-sm font-bold text-amber-300 animate-pulse">
                Flipping coin for {formatGems(game.totalValue)} Pot...
              </p>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-sm font-bold">
                <Sparkles className="w-4 h-4" />
                <span>
                  {winnerName} won {formatGems(game.totalValue)} ({game.winnerSide})!
                </span>
              </div>
            )}
          </div>
        </div>

        {/* VS Players Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left Player */}
          <div
            className={`rounded-xl bg-[#080c14] border p-4 space-y-3 ${
              revealed && game.winnerUid === game.leftPlayer.uid
                ? 'border-emerald-500/70'
                : 'border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <AvatarImage
                  src={game.leftPlayer.avatarUrl || avatars[game.leftPlayer.userId]}
                  username={game.leftPlayer.username}
                  sizeClass="w-10 h-10"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {game.leftPlayer.username}
                  </p>
                  <span
                    className={`text-[11px] font-bold ${
                      game.leftPlayer.side === 'Ruby' ? 'text-rose-400' : 'text-sky-400'
                    }`}
                  >
                    {game.leftPlayer.side} Side
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-white shrink-0">
                <GemIcon className="w-3.5 h-3.5" />
                <span>{formatGems(game.leftPlayer.wagerValue)}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              {game.leftPlayer.pets.map((pet, idx) => (
                <div
                  key={`cf-l-${idx}`}
                  className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PetThumbnail pet={pet} sizeClass="w-7 h-7" />
                    <span className="text-xs text-white truncate">{pet.name}</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-sky-400 shrink-0">
                    {formatGems(pet.value)}
                  </span>
                </div>
              ))}
              {game.leftPlayer.gemAmount > 0 && (
                <div className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800 text-xs">
                  <span className="text-slate-300">Gems Wager</span>
                  <span className="font-mono-num text-sky-400 font-bold">
                    {formatGems(game.leftPlayer.gemAmount)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Player */}
          <div
            className={`rounded-xl bg-[#080c14] border p-4 space-y-3 ${
              revealed && game.rightPlayer && game.winnerUid === game.rightPlayer.uid
                ? 'border-emerald-500/70'
                : 'border-slate-800'
            }`}
          >
            {game.rightPlayer ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarImage
                      src={game.rightPlayer.avatarUrl || avatars[game.rightPlayer.userId]}
                      username={game.rightPlayer.username}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {game.rightPlayer.username}
                      </p>
                      <span
                        className={`text-[11px] font-bold ${
                          game.rightPlayer.side === 'Ruby' ? 'text-rose-400' : 'text-sky-400'
                        }`}
                      >
                        {game.rightPlayer.side} Side
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-white shrink-0">
                    <GemIcon className="w-3.5 h-3.5" />
                    <span>{formatGems(game.rightPlayer.wagerValue)}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {game.rightPlayer.pets.map((pet, idx) => (
                    <div
                      key={`cf-r-${idx}`}
                      className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PetThumbnail pet={pet} sizeClass="w-7 h-7" />
                        <span className="text-xs text-white truncate">{pet.name}</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-sky-400 shrink-0">
                        {formatGems(pet.value)}
                      </span>
                    </div>
                  ))}
                  {game.rightPlayer.gemAmount > 0 && (
                    <div className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-1.5 border border-slate-800 text-xs">
                      <span className="text-slate-300">Gems Wager</span>
                      <span className="font-mono-num text-sky-400 font-bold">
                        {formatGems(game.rightPlayer.gemAmount)}
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center py-6 text-center">
                <div className="w-10 h-10 rounded-lg bg-slate-800 border border-dashed border-slate-700 flex items-center justify-center text-slate-500 font-bold mb-2">
                  ?
                </div>
                <p className="text-xs font-semibold text-slate-300">Open {oppositeSide} Seat</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Waiting for challenger</p>
              </div>
            )}
          </div>
        </div>

        {/* Seed Commitment */}
        <div className="px-3.5 py-2.5 rounded-xl bg-[#080c14] border border-slate-800 flex items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400 shrink-0">Seed commitment:</span>
            <span className="font-mono-num text-slate-300 truncate">{game.seedCommitment}</span>
          </div>
          <span className="text-emerald-400 font-semibold shrink-0">Locked</span>
        </div>
      </div>
    </ModalShell>
  );
}
