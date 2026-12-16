import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Play, X } from 'lucide-react';
import type { DiceColor, DiceRoom, DuelRound } from '../../types';
import { formatGems } from '../../data/mockData';
import { AvatarImage, GemIcon, PetThumbnail } from '../Icons';
import { ModalShell } from './ModalShell';

interface DiceMatchModalProps {
  open: boolean;
  onClose: () => void;
  room: DiceRoom | null;
  currentUid?: string;
  isOwner: boolean;
  avatars: Record<number, string>;
  onUpdateRoom: (updated: DiceRoom) => Promise<void>;
}

const COLOR_STYLES: Record<DiceColor, string> = {
  Red: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  Green: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  Purple: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  Blue: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  Gold: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  Cyan: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
};

const DIE_BG: Record<DiceColor, string> = {
  Red: 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/40',
  Green: 'bg-gradient-to-br from-emerald-500 to-green-700 border-emerald-300/40',
  Purple: 'bg-gradient-to-br from-purple-500 to-violet-700 border-purple-300/40',
  Blue: 'bg-gradient-to-br from-sky-500 to-blue-700 border-sky-300/40',
  Gold: 'bg-gradient-to-br from-amber-400 to-orange-600 border-amber-200/40',
  Cyan: 'bg-gradient-to-br from-cyan-400 to-teal-700 border-cyan-200/40',
};

function DiceFace({ value, color, rolling }: { value: number | null; color: DiceColor; rolling: boolean }) {
  return (
    <div
      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center shadow-xl ${DIE_BG[color]} ${
        rolling ? 'animate-dice-roll' : ''
      }`}
    >
      {value === null ? (
        <span className="text-2xl font-bold text-white/90 select-none">❄</span>
      ) : (
        <span className="font-mono-num text-2xl sm:text-3xl font-extrabold text-white drop-shadow">
          {value}
        </span>
      )}
    </div>
  );
}

export function DiceMatchModal({
  open,
  onClose,
  room,
  currentUid,
  isOwner,
  avatars,
  onUpdateRoom,
}: DiceMatchModalProps) {
  const [rolling, setRolling] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);

  if (!room) return null;

  const latestRound = room.rounds[room.rounds.length - 1];
  const latestRoll = latestRound?.rolls[latestRound.rolls.length - 1];

  const totalRolls = room.rounds.reduce((acc, r) => acc + r.rolls.length, 0);
  const currentRoundNumber =
    room.status === 'completed'
      ? room.rounds.length
      : Math.min(room.firstTo * 2, room.rounds.length + 1);

  const canRoll =
    Boolean(currentUid) &&
    (room.leftPlayer.uid === currentUid || room.rightPlayer?.uid === currentUid || isOwner);

  const handleRollRound = () => {
    if (rolling || room.status === 'completed' || !room.rightPlayer || !canRoll) return;
    setRolling(true);

    setTimeout(async () => {
      const l1 = Math.floor(Math.random() * 6) + 1;
      const l2 = Math.floor(Math.random() * 6) + 1;
      const r1 = Math.floor(Math.random() * 6) + 1;
      const r2 = Math.floor(Math.random() * 6) + 1;
      const leftSum = l1 + l2;
      const rightSum = r1 + r2;

      const winner: 'left' | 'right' = leftSum >= rightSum ? 'left' : 'right';
      const newLeftScore = room.leftScore + (winner === 'left' ? 1 : 0);
      const newRightScore = room.rightScore + (winner === 'right' ? 1 : 0);

      const newRound: DuelRound = {
        roundNumber: room.rounds.length + 1,
        rolls: [
          {
            rollNumber: 1,
            leftValues: [l1, l2],
            rightValues: [r1, r2],
            winner,
          },
        ],
        roundWinner: winner,
      };

      const completed = newLeftScore >= room.firstTo || newRightScore >= room.firstTo;

      try {
        await onUpdateRoom({
          ...room,
          leftScore: newLeftScore,
          rightScore: newRightScore,
          status: completed ? 'completed' : 'live',
          rounds: [...room.rounds, newRound],
        });
      } finally {
        setRolling(false);
      }
    }, 550);
  };

  const leftColors = room.leftPlayer.colors;
  const rightColors: [DiceColor, DiceColor] = room.rightPlayer?.colors || ['Purple', 'Blue'];

  return (
    <ModalShell open={open} onClose={onClose} maxWidthClass="max-w-3xl">
      <div className="p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close match modal"
          className="absolute right-4 top-4 w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top 4 Dice Slots + Scoreboard */}
        <div className="pt-2 flex flex-col items-center">
          <div className="flex items-center gap-3 sm:gap-4">
            <DiceFace
              value={latestRoll ? latestRoll.leftValues[0] : null}
              color={leftColors[0]}
              rolling={rolling}
            />
            <DiceFace
              value={latestRoll ? latestRoll.leftValues[1] : null}
              color={leftColors[1]}
              rolling={rolling}
            />
            <div className="w-3" />
            <DiceFace
              value={latestRoll ? latestRoll.rightValues[0] : null}
              color={rightColors[0]}
              rolling={rolling}
            />
            <DiceFace
              value={latestRoll ? latestRoll.rightValues[1] : null}
              color={rightColors[1]}
              rolling={rolling}
            />
          </div>

          <p className="text-[11px] font-bold tracking-wider text-slate-400 mt-4">
            FIRST TO {room.firstTo} · ROUND {currentRoundNumber}
          </p>

          <div className="flex items-center gap-4 mt-1 font-mono-num text-3xl font-extrabold text-white">
            <span className={room.leftScore > room.rightScore ? 'text-emerald-400' : ''}>
              {room.leftScore}
            </span>
            <span className="text-slate-600">-</span>
            <span className={room.rightScore > room.leftScore ? 'text-emerald-400' : ''}>
              {room.rightScore}
            </span>
          </div>
        </div>

        {/* Left & Right Players Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-4 bg-[#080c14] border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <AvatarImage
              src={room.leftPlayer.avatarUrl || avatars[room.leftPlayer.userId]}
              username={room.leftPlayer.username}
              sizeClass="w-12 h-12"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{room.leftPlayer.username}</p>
              <div className="flex items-center gap-1.5 mt-1">
                {leftColors.map((c) => (
                  <span
                    key={c}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${COLOR_STYLES[c]}`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center">
            {room.status === 'completed' ? (
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider text-center">
                {room.leftScore >= room.firstTo
                  ? `${room.leftPlayer.username} Won!`
                  : `${room.rightPlayer?.username} Won!`}
              </span>
            ) : room.rightPlayer ? (
              canRoll ? (
                <button
                  type="button"
                  onClick={handleRollRound}
                  disabled={rolling}
                  className="inline-flex items-center gap-2 bg-[#e11d48] hover:bg-[#f43f5e] disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{rolling ? 'Rolling...' : 'Roll Next Round'}</span>
                </button>
              ) : (
                <span className="text-xs text-sky-400 font-semibold">Live Match in Progress</span>
              )
            ) : (
              <span className="text-xs text-slate-400">Waiting for opponent...</span>
            )}
          </div>

          <div className="flex items-center sm:justify-end gap-3">
            <div className="min-w-0 sm:text-right">
              <p className="text-sm font-bold text-white truncate">
                {room.rightPlayer ? room.rightPlayer.username : 'Open Seat'}
              </p>
              <div className="flex items-center sm:justify-end gap-1.5 mt-1">
                {rightColors.map((c) => (
                  <span
                    key={c}
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${COLOR_STYLES[c]}`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
            {room.rightPlayer ? (
              <AvatarImage
                src={room.rightPlayer.avatarUrl || avatars[room.rightPlayer.userId]}
                username={room.rightPlayer.username}
                sizeClass="w-12 h-12"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-slate-800 border border-dashed border-slate-700 flex items-center justify-center text-slate-500 font-bold">
                ?
              </div>
            )}
          </div>
        </div>

        {/* Round History */}
        <div className="rounded-xl bg-[#080c14] border border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setHistoryExpanded((s) => !s)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-300 hover:bg-slate-800/40 cursor-pointer"
          >
            <span className="font-mono-num">
              ROUND HISTORY · {room.rounds.length} ROUNDS · {totalRolls} ROLLS
            </span>
            {historyExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <div className="px-4 py-2.5 border-t border-slate-800/70 text-xs text-slate-400">
            {room.rounds.length === 0 ? (
              <p className="text-center py-1">Waiting for first roll</p>
            ) : historyExpanded ? (
              <div className="space-y-1.5">
                {room.rounds.map((rd) => {
                  const r = rd.rolls[0];
                  return (
                    <div
                      key={rd.roundNumber}
                      className="flex items-center justify-between font-mono-num text-[11px] py-1 border-b border-slate-800/50 last:border-0"
                    >
                      <span>Round {rd.roundNumber}</span>
                      <span>
                        [{r.leftValues.join('+')}] vs [{r.rightValues.join('+')}]
                      </span>
                      <span
                        className={
                          rd.roundWinner === 'left' ? 'text-rose-400' : 'text-sky-400'
                        }
                      >
                        {rd.roundWinner === 'left'
                          ? room.leftPlayer.username
                          : room.rightPlayer?.username}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-center font-mono-num">
                Last roll: [{latestRoll?.leftValues.join('+')}] vs [{latestRoll?.rightValues.join('+')}]
              </p>
            )}
          </div>
        </div>

        {/* Seed Commitment Bar */}
        <div className="px-3.5 py-2.5 rounded-xl bg-[#080c14] border border-slate-800 flex items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400 shrink-0">Seed commitment:</span>
            <span className="font-mono-num text-slate-300 truncate">{room.seedCommitment}</span>
          </div>
          <span className="text-emerald-400 font-semibold shrink-0">Locked</span>
        </div>

        {/* Bottom 2-Column Wager Showcase */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                {room.leftPlayer.username}&apos;s wager
              </span>
              <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-white">
                <GemIcon className="w-3.5 h-3.5" />
                <span>{formatGems(room.leftPlayer.wagerValue)}</span>
              </div>
            </div>
            <div className="space-y-2">
              {room.leftPlayer.pets.map((pet, i) => (
                <div
                  key={`lw-${i}`}
                  className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-2 border border-slate-800/80"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PetThumbnail pet={pet} sizeClass="w-8 h-8" />
                    <span className="text-xs font-semibold text-white truncate">{pet.name}</span>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-sky-400 shrink-0">
                    {formatGems(pet.value)}
                  </span>
                </div>
              ))}
              {(room.leftPlayer.gemAmount ?? (room.leftPlayer.pets.length === 0 ? room.leftPlayer.wagerValue : 0)) > 0 && (
                <div className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-2 border border-slate-800/80 text-xs text-slate-300">
                  <span>Gems Wager</span>
                  <span className="font-mono-num font-bold text-sky-400">
                    {formatGems(
                      room.leftPlayer.gemAmount ??
                        (room.leftPlayer.pets.length === 0 ? room.leftPlayer.wagerValue : 0)
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                {room.rightPlayer ? `${room.rightPlayer.username}'s wager` : 'Opponent wager'}
              </span>
              <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-white">
                <GemIcon className="w-3.5 h-3.5" />
                <span>{formatGems(room.rightPlayer?.wagerValue || 0)}</span>
              </div>
            </div>
            {room.rightPlayer ? (
              <div className="space-y-2">
                {room.rightPlayer.pets.map((pet, i) => (
                  <div
                    key={`rw-${i}`}
                    className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-2 border border-slate-800/80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PetThumbnail pet={pet} sizeClass="w-8 h-8" />
                      <span className="text-xs font-semibold text-white truncate">{pet.name}</span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-sky-400 shrink-0">
                      {formatGems(pet.value)}
                    </span>
                  </div>
                ))}
                {(room.rightPlayer.gemAmount ?? (room.rightPlayer.pets.length === 0 ? room.rightPlayer.wagerValue : 0)) > 0 && (
                  <div className="flex items-center justify-between bg-[#101724] rounded-lg px-2.5 py-2 border border-slate-800/80 text-xs text-slate-300">
                    <span>Gems Wager</span>
                    <span className="font-mono-num font-bold text-sky-400">
                      {formatGems(
                        room.rightPlayer.gemAmount ??
                          (room.rightPlayer.pets.length === 0 ? room.rightPlayer.wagerValue : 0)
                      )}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-3 text-center">Waiting for challenger</p>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
