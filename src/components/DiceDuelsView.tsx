import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Eye,
  Filter,
  History,
  Plus,
  Swords,
  Trophy,
} from 'lucide-react';
import type { DiceRoom } from '../types';
import { formatGems } from '../data/mockData';
import { AvatarImage, GemIcon, PetThumbnail } from './Icons';

interface DiceDuelsViewProps {
  rooms: DiceRoom[];
  currentUid?: string;
  avatars: Record<number, string>;
  onCreateRoom: () => void;
  onJoinRoom: (room: DiceRoom) => void;
  onCancelRoom: (room: DiceRoom) => void;
  onViewRoom: (room: DiceRoom) => void;
}

export function DiceDuelsView({
  rooms,
  currentUid,
  avatars,
  onCreateRoom,
  onJoinRoom,
  onCancelRoom,
  onViewRoom,
}: DiceDuelsViewProps) {
  const [tab, setTab] = useState<'active' | 'history' | 'top-wins'>('active');
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);

  const displayedRooms = useMemo(() => {
    let list = [...rooms];
    if (tab === 'active') {
      list = list.filter((r) => r.status !== 'completed');
      if (waitingOnly) {
        list = list.filter((r) => r.status === 'waiting');
      }
    } else if (tab === 'history') {
      list = list.filter((r) => r.status === 'completed');
    } else if (tab === 'top-wins') {
      list = list.filter((r) => r.status === 'completed').sort((a, b) => b.totalValue - a.totalValue);
      return list;
    }

    list.sort((a, b) => (sortDesc ? b.totalValue - a.totalValue : a.totalValue - b.totalValue));
    return list;
  }, [rooms, tab, waitingOnly, sortDesc]);

  const activeRoomsCount = rooms.filter((r) => r.status !== 'completed').length;
  const totalActiveValue = rooms
    .filter((r) => r.status !== 'completed')
    .reduce((acc, r) => acc + r.totalValue, 0);
  const totalItems = rooms
    .filter((r) => r.status !== 'completed')
    .reduce(
      (acc, r) => acc + r.leftPlayer.pets.length + (r.rightPlayer?.pets.length || 0),
      0
    );

  return (
    <div className="max-w-5xl mx-auto p-5 lg:p-6 space-y-5">
      {/* Live Match Ticker Strip (shown only when real rooms exist) */}
      {rooms.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {rooms.slice(0, 4).map((room) => (
            <button
              key={`ticker-${room.id}`}
              type="button"
              onClick={() => onViewRoom(room)}
              className="rounded-xl bg-[#101724] hover:bg-[#172133] border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center -space-x-2 shrink-0">
                <AvatarImage
                  src={room.leftPlayer.avatarUrl || avatars[room.leftPlayer.userId]}
                  username={room.leftPlayer.username}
                  sizeClass="w-7 h-7"
                />
                {room.rightPlayer ? (
                  <AvatarImage
                    src={room.rightPlayer.avatarUrl || avatars[room.rightPlayer.userId]}
                    username={room.rightPlayer.username}
                    sizeClass="w-7 h-7"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-[11px] font-bold text-slate-400">
                    ?
                  </div>
                )}
              </div>
              <div className="min-w-0 text-right">
                <div className="flex items-center justify-end gap-1">
                  <GemIcon className="w-3 h-3" />
                  <span className="font-mono-num text-xs font-bold text-white">
                    {formatGems(room.leftPlayer.wagerValue)}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-semibold ${
                    room.status === 'waiting'
                      ? 'text-emerald-400'
                      : room.status === 'live'
                        ? 'text-rose-400'
                        : 'text-slate-400'
                  }`}
                >
                  {room.status === 'waiting' ? 'Joinable' : room.status === 'live' ? 'Live' : 'Done'}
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
            onClick={onCreateRoom}
            className="inline-flex items-center gap-1.5 bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Duel</span>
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
          <Swords className="w-4 h-4 text-rose-400" />
          <span className="font-mono-num font-bold text-white">{activeRoomsCount}</span>
          <span>Active Rooms</span>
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

      {/* Rooms List */}
      <div className="space-y-3">
        {displayedRooms.length === 0 ? (
          <div className="rounded-2xl bg-[#101724] border border-slate-800 p-12 text-center space-y-3">
            <Swords className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-white">
              {rooms.length === 0
                ? 'No Dice Duel rooms yet — create the first match!'
                : 'No Dice Duel rooms match this filter.'}
            </p>
            <p className="text-xs text-slate-400">
              Wager PS99 Pets and/or Gems and wait for an opponent to join live.
            </p>
            <div>
              <button
                type="button"
                onClick={onCreateRoom}
                className="inline-flex items-center gap-1.5 bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Duel</span>
              </button>
            </div>
          </div>
        ) : (
          displayedRooms.map((room) => {
            const isCreator = Boolean(currentUid && room.createdByUid === currentUid);
            const leftGems =
              room.leftPlayer.gemAmount ??
              (room.leftPlayer.pets.length === 0 ? room.leftPlayer.wagerValue : 0);

            return (
              <div
                key={room.id}
                className="rounded-2xl bg-[#101724] hover:bg-[#151e30] border border-slate-800/90 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
              >
                {/* Left: Players + Pets/Gems */}
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <AvatarImage
                      src={room.leftPlayer.avatarUrl || avatars[room.leftPlayer.userId]}
                      username={room.leftPlayer.username}
                      sizeClass="w-11 h-11"
                    />
                    <span className="text-xs font-bold text-slate-500">VS</span>
                    {room.rightPlayer ? (
                      <AvatarImage
                        src={room.rightPlayer.avatarUrl || avatars[room.rightPlayer.userId]}
                        username={room.rightPlayer.username}
                        sizeClass="w-11 h-11"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-[#080c14] border border-dashed border-slate-700 flex items-center justify-center text-sm font-bold text-slate-500">
                        ?
                      </div>
                    )}
                  </div>

                  {/* Pet icons / Gem tag */}
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {room.leftPlayer.pets.slice(0, 3).map((pet, i) => (
                      <PetThumbnail key={`${room.id}-lp-${i}`} pet={pet} sizeClass="w-10 h-10" />
                    ))}
                    {leftGems > 0 && (
                      <div className="h-10 px-2.5 rounded-lg bg-[#080c14] border border-sky-500/30 flex items-center gap-1 shrink-0">
                        <GemIcon className="w-3.5 h-3.5" />
                        <span className="font-mono-num text-[11px] font-bold text-sky-300">
                          {formatGems(leftGems)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Value & Creator */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <GemIcon className="w-4 h-4 shrink-0" />
                      <span className="font-mono-num text-base font-bold text-white">
                        {formatGems(room.leftPlayer.wagerValue)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {room.leftPlayer.username}
                      {room.rightPlayer ? ` vs ${room.rightPlayer.username}` : ' · Waiting'}
                    </p>
                  </div>
                </div>

                {/* Right: Format + Score + Buttons */}
                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                  <div className="text-left md:text-right">
                    <p className="text-xs font-bold text-slate-300 tracking-wide">
                      FIRST TO {room.firstTo}
                    </p>
                    <p className="font-mono-num text-xs text-slate-400 mt-0.5">
                      {room.status === 'waiting'
                        ? 'Open Slot (±10%)'
                        : `Score ${room.leftScore} - ${room.rightScore}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {room.status === 'waiting' && !isCreator && (
                      <button
                        type="button"
                        onClick={() => onJoinRoom(room)}
                        className="bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Join
                      </button>
                    )}
                    {room.status === 'waiting' && isCreator && (
                      <button
                        type="button"
                        onClick={() => onCancelRoom(room)}
                        className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onViewRoom(room)}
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
