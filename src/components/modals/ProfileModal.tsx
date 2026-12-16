import React from 'react';
import type { DiceRoom, UserProfile } from '../../types';
import { formatGems } from '../../data/mockData';
import { AvatarImage, GemIcon } from '../Icons';
import { ModalShell } from './ModalShell';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  completedMatches: DiceRoom[];
  avatars: Record<number, string>;
  onViewMatch: (room: DiceRoom) => void;
}

export function ProfileModal({
  open,
  onClose,
  profile,
  completedMatches,
  avatars,
  onViewMatch,
}: ProfileModalProps) {
  if (!profile) return null;

  const avatarSrc = profile.avatarUrl || avatars[profile.id];

  const userMatches = completedMatches
    .filter(
      (r) =>
        r.leftPlayer.uid === profile.uid ||
        r.rightPlayer?.uid === profile.uid ||
        r.leftPlayer.username === profile.username ||
        r.rightPlayer?.username === profile.username
    )
    .slice(0, 10);

  return (
    <ModalShell open={open} onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="p-6 space-y-5">
        {/* Header with Avatar, Username, Level & Rank */}
        <div className="flex items-center justify-between gap-4 pr-6">
          <div className="flex items-center gap-3.5">
            <AvatarImage src={avatarSrc} username={profile.username} sizeClass="w-14 h-14" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">{profile.username}</h2>
              <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
                Lvl 0 ·{' '}
                <span
                  className={`font-semibold ${
                    profile.rank === 'Owner' ? 'text-amber-400' : 'text-sky-400'
                  }`}
                >
                  {profile.rank}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-400 hover:text-white px-3 py-1.5 rounded-lg bg-slate-800/80 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* 6-Stat Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-400">Total wagered</p>
            <div className="flex items-center gap-1.5 mt-1">
              <GemIcon className="w-3.5 h-3.5" />
              <span className="font-mono-num text-base font-bold text-white">
                {formatGems(profile.totalWagered)}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-400">Net profit</p>
            <div className="flex items-center gap-1.5 mt-1">
              <GemIcon className="w-3.5 h-3.5" />
              <span
                className={`font-mono-num text-base font-bold ${
                  profile.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatGems(profile.netProfit, true)}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-400">Biggest win</p>
            <div className="flex items-center gap-1.5 mt-1">
              <GemIcon className="w-3.5 h-3.5" />
              <span className="font-mono-num text-base font-bold text-emerald-400">
                {formatGems(profile.biggestWin, true)}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-400">Played</p>
            <p className="font-mono-num text-base font-bold text-white mt-1">{profile.played}</p>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-400">Won</p>
            <p className="font-mono-num text-base font-bold text-emerald-400 mt-1">
              {profile.won}
            </p>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-400">Lost</p>
            <p className="font-mono-num text-base font-bold text-rose-400 mt-1">{profile.lost}</p>
          </div>
        </div>

        {/* Real Completed Matches List */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-sm font-bold text-white">Recent matches</h3>
            <span className="text-xs text-slate-400">Live completed wagers</span>
          </div>

          {userMatches.length === 0 ? (
            <div className="rounded-xl bg-[#080c14] border border-slate-800 p-6 text-center text-xs text-slate-400">
              No completed matches yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {userMatches.map((match) => {
                const isLeft =
                  match.leftPlayer.uid === profile.uid ||
                  match.leftPlayer.username === profile.username;
                const opponent = isLeft ? match.rightPlayer : match.leftPlayer;
                const won = isLeft
                  ? match.leftScore > match.rightScore
                  : match.rightScore > match.leftScore;
                const wager = isLeft
                  ? match.leftPlayer.wagerValue
                  : match.rightPlayer?.wagerValue || 0;
                const netResult = won ? wager : -wager;

                return (
                  <div
                    key={match.id}
                    className="rounded-xl bg-[#080c14] border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarImage
                        src={opponent?.avatarUrl || (opponent ? avatars[opponent.userId] : undefined)}
                        username={opponent?.username || 'Opponent'}
                        sizeClass="w-9 h-9"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          vs <span className="text-sky-400">@{opponent?.username || 'Opponent'}</span>
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                          Wager {formatGems(wager)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {match.rounds.map((rd, i) => {
                        const roundWon = isLeft
                          ? rd.roundWinner === 'left'
                          : rd.roundWinner === 'right';
                        return (
                          <span
                            key={i}
                            title={roundWon ? 'Round Won' : 'Round Lost'}
                            className={`w-2.5 h-2.5 rounded-full ${
                              roundWon ? 'bg-emerald-400' : 'bg-rose-500'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono-num">
                        <p
                          className={`text-[10px] font-bold uppercase ${
                            netResult >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {netResult >= 0 ? 'Profit' : 'Loss'}
                        </p>
                        <p
                          className={`text-xs font-bold ${
                            netResult >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {formatGems(netResult, true)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewMatch(match);
                        }}
                        className="bg-[#172133] hover:bg-[#1f2d45] border border-slate-700 text-xs font-semibold text-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        View
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
