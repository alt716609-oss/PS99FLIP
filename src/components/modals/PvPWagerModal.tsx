import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import type { CoinSide, PetItem } from '../../types';
import { formatGems } from '../../data/mockData';
import { GemIcon, PetThumbnail } from '../Icons';
import { ModalShell } from './ModalShell';

interface PvPWagerModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  submitLabel: string;
  inventory: PetItem[];
  gemsAvailable: number;
  showMatchTarget?: boolean;
  showSideSelector?: boolean;
  lockedSide?: CoinSide;
  requiredWager?: number; // When joining a Dice Duel or Coinflip, target wager (+/- 10% allowed)
  onOpenDeposit: () => void;
  onSubmit: (payload: {
    pets: PetItem[];
    gemAmount: number;
    firstTo: 3 | 5;
    side: CoinSide;
  }) => Promise<void>;
}

export function PvPWagerModal({
  open,
  onClose,
  title,
  subtitle,
  submitLabel,
  inventory,
  gemsAvailable,
  showMatchTarget = false,
  showSideSelector = false,
  lockedSide,
  requiredWager,
  onOpenDeposit,
  onSubmit,
}: PvPWagerModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [gemInput, setGemInput] = useState<string>('0');
  const [firstTo, setFirstTo] = useState<3 | 5>(3);
  const [side, setSide] = useState<CoinSide>('Ruby');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelectedIds([]);
      setGemInput('0');
      setSubmitting(false);
      return;
    }
    // Pre-fill exact Gems match if joining a room and user has enough Gems
    if (requiredWager && gemsAvailable >= requiredWager && inventory.length === 0) {
      setGemInput(String(requiredWager));
    } else if (requiredWager && gemsAvailable >= requiredWager) {
      setGemInput(String(requiredWager));
    } else {
      setGemInput('0');
    }
  }, [open, requiredWager, gemsAvailable, inventory.length]);

  const togglePet = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const chosenPets = useMemo(
    () => inventory.filter((p) => selectedIds.includes(p.id)),
    [inventory, selectedIds]
  );

  const petsValue = chosenPets.reduce((acc, p) => acc + p.value, 0);
  const parsedGems = Math.max(0, Math.min(gemsAvailable, Math.round(Number(gemInput) || 0)));
  const totalWager = petsValue + parsedGems;

  // For joining a 1v1 PvP room, allow +/-10% range (or minimum 100 Gems)
  const minRequired = requiredWager ? Math.max(1, Math.floor(requiredWager * 0.9)) : 1;
  const maxRequired = requiredWager ? Math.ceil(requiredWager * 1.1) : Number.MAX_SAFE_INTEGER;
  const wagerValid = requiredWager
    ? totalWager >= minRequired && totalWager <= maxRequired
    : totalWager > 0;

  const handleSubmit = async () => {
    if (!wagerValid || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        pets: chosenPets,
        gemAmount: parsedGems,
        firstTo,
        side: lockedSide || side,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      maxWidthClass="max-w-xl"
    >
      <div className="p-6 space-y-5">
        {/* Optional Dice Duel Target */}
        {showMatchTarget && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Match Target</span>
            <div className="flex items-center gap-2">
              {([3, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setFirstTo(n)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    firstTo === n
                      ? 'bg-rose-500/15 border-rose-500 text-rose-300'
                      : 'bg-[#080c14] border-slate-800 text-slate-400'
                  }`}
                >
                  First to {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Optional Coinflip Side */}
        {showSideSelector && (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-300">Choose Your Side</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['Ruby', 'Sapphire'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSide(opt)}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    side === opt
                      ? opt === 'Ruby'
                        ? 'bg-rose-500/15 border-rose-500 text-rose-300'
                        : 'bg-sky-500/15 border-sky-500 text-sky-300'
                      : 'bg-[#080c14] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {opt} Side
                </button>
              ))}
            </div>
          </div>
        )}

        {lockedSide && (
          <div className="px-3.5 py-2 rounded-xl bg-[#080c14] border border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">Joining Side</span>
            <span
              className={`font-bold ${
                lockedSide === 'Ruby' ? 'text-rose-400' : 'text-sky-400'
              }`}
            >
              {lockedSide}
            </span>
          </div>
        )}

        {requiredWager !== undefined && (
          <div className="px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-between text-xs">
            <span className="text-sky-200">Required Match Range (±10%)</span>
            <span className="font-mono-num font-bold text-white">
              {formatGems(minRequired)} – {formatGems(maxRequired)}
            </span>
          </div>
        )}

        {/* Pets Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">
              Vaulted PS99 Pets ({inventory.length})
            </span>
            {inventory.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeposit();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Deposit Pets</span>
              </button>
            )}
          </div>

          {inventory.length === 0 ? (
            <div className="rounded-xl bg-[#080c14] border border-slate-800 p-4 text-center text-xs text-slate-400">
              No pets in vault — you can still wager using Gems below or deposit PS99 pets.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 max-h-48 overflow-y-auto pr-1">
              {inventory.map((pet) => {
                const active = selectedIds.includes(pet.id);
                return (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => togglePet(pet.id)}
                    className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-rose-500/10 border-rose-500'
                        : 'bg-[#080c14] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <PetThumbnail pet={pet} sizeClass="w-9 h-9" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">{pet.name}</p>
                      <p className="font-mono-num text-[11px] text-sky-400">
                        {formatGems(pet.value)} RAP
                      </p>
                    </div>
                    {active && <Check className="w-4 h-4 text-rose-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Gems Wager Input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-300">Add Gems to Wager</span>
            <span className="font-mono-num text-slate-400">
              Available: <strong className="text-white">{formatGems(gemsAvailable)}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={gemsAvailable}
              value={gemInput}
              onChange={(e) => setGemInput(e.target.value)}
              placeholder="0"
              className="flex-1 bg-[#080c14] border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono-num text-white focus:outline-none focus:border-sky-500"
            />
            {requiredWager !== undefined && (
              <button
                type="button"
                disabled={gemsAvailable < Math.max(0, requiredWager - petsValue)}
                onClick={() =>
                  setGemInput(String(Math.max(0, requiredWager - petsValue)))
                }
                className="px-2.5 py-2 rounded-lg bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-bold cursor-pointer disabled:opacity-40"
              >
                Exact
              </button>
            )}
            <button
              type="button"
              onClick={() => setGemInput(String(Math.floor(gemsAvailable * 0.25)))}
              className="px-2.5 py-2 rounded-lg bg-[#080c14] border border-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer hover:border-slate-500"
            >
              25%
            </button>
            <button
              type="button"
              onClick={() => setGemInput(String(Math.floor(gemsAvailable * 0.5)))}
              className="px-2.5 py-2 rounded-lg bg-[#080c14] border border-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer hover:border-slate-500"
            >
              50%
            </button>
            <button
              type="button"
              onClick={() => setGemInput(String(gemsAvailable))}
              className="px-2.5 py-2 rounded-lg bg-[#080c14] border border-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer hover:border-slate-500"
            >
              MAX
            </button>
          </div>
        </div>

        {/* Footer Total & Submit */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-800">
          <div>
            <p className="text-[11px] text-slate-400">Total Wager</p>
            <div className="flex items-center gap-1.5 font-mono-num text-base font-bold text-white">
              <GemIcon className="w-4 h-4" />
              <span>{formatGems(totalWager)}</span>
            </div>
          </div>
          <button
            type="button"
            disabled={!wagerValid || submitting}
            onClick={handleSubmit}
            className="bg-[#e11d48] hover:bg-[#f43f5e] disabled:opacity-40 text-white text-xs font-semibold px-5 py-2.5 rounded-xl inline-flex items-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{submitLabel}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
