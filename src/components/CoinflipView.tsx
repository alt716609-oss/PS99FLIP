import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Coins,
  Eye,
  Filter,
  History,
  Plus,
  Trophy,
} from 'lucide-react';
import type { CoinflipGame } from '../types';
import { formatGems } from '../data/mockData';
import { AvatarImage, GemIcon, PetThumbnail } from './Icons';

interface CoinflipViewProps {
  games: CoinflipGame[];
  currentUid?: string;
  avatars: Record<number, string>;
  onCreateGame: () => void;
  onJoinGame: (game: CoinflipGame) => void;
  onCancelGame: (game: CoinflipGame) => void;
  onViewGame: (game: CoinflipGame) => void;
}

export function CoinflipView({
  games,
  currentUid,
  avatars,
  onCreateGame,
  onJoinGame,
  onCancelGame,
  onViewGame,
}: CoinflipViewProps) {
  const [tab, setTab] = useState<'active' | 'history' | 'top-wins'>('active');
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);

  const displayedGames = useMemo(() => {
    let list = [...games];
    if (tab === 'active') {
      list = list.filter((g) => g.status !== 'completed');
      if (waitingOnly) {
        list = list.filter((g) => g.status === 'waiting');
      }
    } else if (tab === 'history') {
      list = list.filter((g) => g.status === 'completed');
    } else if (tab === 'top-wins') {
      list = list
        .filter((g) => g.status === 'completed')
        .sort((a, b) => b.totalValue - a.totalValue);
      return list;
    }

    list.sort((a, b) => (sortDesc ? b.totalValue - a.totalValue : a.totalValue - b.totalValue));
    return list;
  }, [games, tab, waitingOnly, sortDesc]);

  const activeCount = games.filter((g) => g.status !== 'completed').length;
  const totalActiveValue = games
    .filter((g) => g.status !== 'completed')
    .reduce((acc, g) => acc + g.totalValue, 0);
  const totalItems = games
    .filter((g) => g.status !== 'completed')
    .reduce(
      (acc, g) => acc + g.leftPlayer.pets.length + (g.rightPlayer?.pets.length || 0),
      0
    );

  return (
    <div className="max-w-5xl mx-auto p-5 lg:p-6 space-y-5">
      {/* Live Flip Ticker Strip */}
      {games.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {games.slice(0, 4).map((game) => (
            <button
              key={`cf-ticker-${game.id}`}
              type="button"
              onClick={() => onViewGame(game)}
              className="rounded-xl bg-[#101724] hover:bg-[#172133] border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center -space-x-2 shrink-0">
                <AvatarImage
                  src={game.leftPlayer.avatarUrl || avatars[game.leftPlayer.userId]}
                  username={game.leftPlayer.username}
                  sizeClass="w-7 h-7"
                />
                {game.rightPlayer ? (
                  <AvatarImage
                    src={game.rightPlayer.avatarUrl || avatars[game.rightPlayer.userId]}
                    username={game.rightPlayer.username}
                    sizeClass="w-7 h-7"
                  />
                ) : (
                  <div
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center text-[11px] font-bold ${
                      game.creatorSide === 'Ruby'
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    ?
                  </div>
                )}
              </div>
              <div className="min-w-0 text-right">
                <div className="flex items-center justify-end gap-1">
                  <GemIcon className="w-3 h-3" />
                  <span className="font-mono-num text-xs font-bold text-white">
                    {formatGems(game.totalValue)}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-semibold ${
                    game.status === 'waiting' ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {game.status === 'waiting'
                    ? `Open (${game.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby'})`
                    : `${game.winnerSide} Won`}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCreateGame}
            className="inline-flex items-center gap-1.5 bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Coinflip</span>
          </button>
          <button
            type="button"
            onClick={() => setTab(tab === 'history' ? 'active' : 'history')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'history'
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
                : 'bg-[#101724] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
          </button>
          <button
            type="button"
            onClick={() => setTab(tab === 'top-wins' ? 'active' : 'top-wins')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'top-wins'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                : 'bg-[#101724] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Top Wins</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('active');
              setWaitingOnly((w) => !w);
            }}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
              waitingOnly
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-[#101724] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Waiting Only</span>
          </button>
          <button
            type="button"
            onClick={() => setSortDesc((s) => !s)}
            className="inline-flex items-center gap-1.5 bg-[#101724] border border-slate-800 hover:border-slate-700 text-slate-200 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-slate-400" />
            <span>{sortDesc ? 'Highest to Lowest' : 'Lowest to Highest'}</span>
          </button>
        </div>
      </div>

      {/* Stats Summary Line */}
      <div className="flex flex-wrap items-center gap-6 px-1 text-xs text-slate-400">
        <div className="flex items-center gap-1.5">
          <Coins className="w-4 h-4 text-sky-400" />
          <span className="font-mono-num font-bold text-white">{activeCount}</span>
          <span>Active Coinflips</span>
        </div>
        <div className="flex items-center gap-1.5">
          <GemIcon className="w-3.5 h-3.5" />
          <span className="font-mono-num font-bold text-white">{formatGems(totalActiveValue)}</span>
          <span>Total Value</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono-num font-bold text-white">{totalItems}</span>
          <span>Total Items</span>
        </div>
      </div>

      {/* Coinflip Lobby List */}
      <div className="space-y-3">
        {displayedGames.length === 0 ? (
          <div className="rounded-2xl bg-[#101724] border border-slate-800 p-12 text-center space-y-3">
            <Coins className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-white">
              {games.length === 0
                ? 'No PvP Coinflips open yet — post the first flip!'
                : 'No Coinflip games match this filter.'}
            </p>
            <p className="text-xs text-slate-400">
              Pick Ruby or Sapphire, wager PS99 Pets and/or Gems, and wait for a challenger.
            </p>
            <div>
              <button
                type="button"
                onClick={onCreateGame}
                className="inline-flex items-center gap-1.5 bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Coinflip</span>
              </button>
            </div>
          </div>
        ) : (
          displayedGames.map((game) => {
            const isCreator = Boolean(currentUid && game.createdByUid === currentUid);
            const oppositeSide = game.creatorSide === 'Ruby' ? 'Sapphire' : 'Ruby';
            const winnerName =
              game.winnerUid === game.leftPlayer.uid
                ? game.leftPlayer.username
                : game.rightPlayer?.username;

            return (
              <div
                key={game.id}
                className="rounded-2xl bg-[#101724] hover:bg-[#151e30] border border-slate-800/90 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
              >
                {/* Left: Players + Side Badges + Pets/Gems */}
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                      <AvatarImage
                        src={game.leftPlayer.avatarUrl || avatars[game.leftPlayer.userId]}
                        username={game.leftPlayer.username}
                        sizeClass="w-11 h-11"
                      />
                      <span
                        className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[#101724] ${
                          game.creatorSide === 'Ruby' ? 'bg-rose-500' : 'bg-sky-500'
                        }`}
                        title={`${game.creatorSide} Side`}
                      />
                    </div>

                    <span className="text-xs font-bold text-slate-500">VS</span>

                    {game.rightPlayer ? (
                      <div className="relative">
                        <AvatarImage
                          src={game.rightPlayer.avatarUrl || avatars[game.rightPlayer.userId]}
                          username={game.rightPlayer.username}
                          sizeClass="w-11 h-11"
                        />
                        <span
                          className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[#101724] ${
                            oppositeSide === 'Ruby' ? 'bg-rose-500' : 'bg-sky-500'
                          }`}
                          title={`${oppositeSide} Side`}
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-11 h-11 rounded-lg border border-dashed flex items-center justify-center text-xs font-bold ${
                          oppositeSide === 'Ruby'
                            ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                            : 'bg-sky-500/10 border-sky-500/40 text-sky-300'
                        }`}
                      >
                        {oppositeSide === 'Ruby' ? 'R' : 'S'}
                      </div>
                    )}
                  </div>

                  {/* Pet icons + Gem amount */}
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {game.leftPlayer.pets.slice(0, 3).map((pet, i) => (
                      <PetThumbnail key={`${game.id}-lp-${i}`} pet={pet} sizeClass="w-10 h-10" />
                    ))}
                    {game.leftPlayer.gemAmount > 0 && (
                      <div className="h-10 px-2.5 rounded-lg bg-[#080c14] border border-sky-500/30 flex items-center gap-1 shrink-0">
                        <GemIcon className="w-3.5 h-3.5" />
                        <span className="font-mono-num text-[11px] font-bold text-sky-300">
                          {formatGems(game.leftPlayer.gemAmount)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Value & Players */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <GemIcon className="w-4 h-4 shrink-0" />
                      <span className="font-mono-num text-base font-bold text-white">
                        {formatGems(game.totalValue)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {game.leftPlayer.username} ({game.creatorSide})
                      {game.rightPlayer
                        ? ` vs ${game.rightPlayer.username} (${oppositeSide})`
                        : ' · Waiting'}
                    </p>
                  </div>
                </div>

                {/* Right: Status & Action Buttons */}
                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <div className="text-left md:text-right">
                    <p className="text-xs font-bold text-slate-300 tracking-wide">
                      50 / 50 PVP
                    </p>
                    <p className="font-mono-num text-xs mt-0.5">
                      {game.status === 'waiting' ? (
                        <span className="text-slate-400">Open {oppositeSide} (±10%)</span>
                      ) : (
                        <span className="text-emerald-400 font-semibold">
                          {winnerName} won ({game.winnerSide})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {game.status === 'waiting' && !isCreator && (
                      <button
                        type="button"
                        onClick={() => onJoinGame(game)}
                        className={`text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                          oppositeSide === 'Ruby'
                            ? 'bg-[#e11d48] hover:bg-[#f43f5e]'
                            : 'bg-sky-600 hover:bg-sky-500'
                        }`}
                      >
                        Join {oppositeSide}
                      </button>
                    )}
                    {game.status === 'waiting' && isCreator && (
                      <button
                        type="button"
                        onClick={() => onCancelGame(game)}
                        className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onViewGame(game)}
                      className="inline-flex items-center gap-1.5 bg-[#172133] hover:bg-[#1f2d45] border border-slate-700 text-slate-200 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
