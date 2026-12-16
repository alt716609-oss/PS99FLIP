import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Crown,
  History,
  LogIn,
  LogOut,
  Settings,
  User,
  Wallet,
} from 'lucide-react';
import type { NotificationItem, UserProfile } from '../types';
import { formatGems } from '../data/mockData';
import { AvatarImage, GemIcon, PS99FlipLogo } from './Icons';

interface NavbarProps {
  user: UserProfile | null;
  isOwner: boolean;
  petRapTotal: number;
  petCount: number;
  avatars: Record<number, string>;
  notifications: NotificationItem[];
  showHolidayLights: boolean;
  onGoHome: () => void;
  onOpenWallet: () => void;
  onOpenProfile: () => void;
  onOpenTransactions: () => void;
  onOpenSettings: () => void;
  onOpenOwnerPanel: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onMarkAllRead: () => void;
}

export function Navbar({
  user,
  isOwner,
  petRapTotal,
  petCount,
  avatars,
  notifications,
  showHolidayLights,
  onGoHome,
  onOpenWallet,
  onOpenProfile,
  onOpenTransactions,
  onOpenSettings,
  onOpenOwnerPanel,
  onOpenAuth,
  onLogout,
  onMarkAllRead,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const avatarSrc = user ? user.avatarUrl || avatars[user.id] : undefined;

  return (
    <header className="relative z-40 shrink-0 bg-[#101724] border-b border-slate-800/90">
      <div className="h-15 px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Left: PS99Flip Brand */}
        <button
          type="button"
          onClick={onGoHome}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg"
        >
          <PS99FlipLogo />
        </button>

        {/* Center: Live Pet RAP Counter + Gems Balance + Wallet Button */}
        <div className="flex items-center bg-[#080c14] border border-slate-800 rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={user ? onOpenWallet : onOpenAuth}
            title={`${petCount} PS99 pet(s) in vault — total RAP counted as Gems`}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <GemIcon className="w-4 h-4 shrink-0" />
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                RAP
              </span>
              <span className="font-mono-num text-sm font-bold text-white">
                {user ? formatGems(petRapTotal) : '0'}
              </span>
            </div>
          </button>

          <div className="hidden sm:block w-px h-5 bg-slate-800" aria-hidden="true" />

          <div className="flex items-center gap-2 px-3 py-1.5">
            <GemIcon className="w-4 h-4 shrink-0" />
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                Gems
              </span>
              <span className="font-mono-num text-sm font-bold text-white">
                {user ? formatGems(user.gems) : '0'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={user ? onOpenWallet : onOpenAuth}
            className="flex items-center gap-2 bg-[#e11d48] hover:bg-[#f43f5e] active:scale-[0.98] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-sm shadow-rose-950/50"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Wallet</span>
          </button>
        </div>

        {/* Right: Notifications & Account */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isOwner && (
            <button
              type="button"
              onClick={onOpenOwnerPanel}
              className="hidden md:inline-flex items-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold px-3 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>Owner Panel</span>
            </button>
          )}

          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setMenuOpen(false);
              }}
              aria-label="Notifications"
              className="relative w-10 h-10 rounded-xl bg-[#172133] hover:bg-[#1d2a40] border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center font-mono-num">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-[#141d2c] border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden animate-modal-enter">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Notifications</span>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="text-xs text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-400">
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 transition-colors ${n.read ? 'opacity-65' : 'bg-slate-800/25'}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{n.title}</span>
                          <span className="text-[11px] text-slate-400 shrink-0">{n.time}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 leading-relaxed">{n.detail}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {user ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 bg-[#172133] hover:bg-[#1d2a40] border border-slate-800 rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer"
              >
                <AvatarImage src={avatarSrc} username={user.username} sizeClass="w-7 h-7" />
                <span className="hidden sm:inline text-sm font-semibold text-slate-100 max-w-[130px] truncate">
                  {user.username}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-[#141d2c] border border-slate-700/80 rounded-xl shadow-2xl py-1.5 animate-modal-enter">
                  {isOwner && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenOwnerPanel();
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-sm text-amber-300 hover:bg-amber-500/10 flex items-center gap-3 font-semibold transition-colors cursor-pointer"
                      >
                        <Crown className="w-4 h-4 text-amber-400" />
                        <span>Owner Panel</span>
                      </button>
                      <div className="my-1 border-t border-slate-800" />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenProfile();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-800/70 hover:text-white flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <User className="w-4 h-4 text-slate-400" />
                    <span>Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenWallet();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-800/70 hover:text-white flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Wallet className="w-4 h-4 text-slate-400" />
                    <span>Wallet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenTransactions();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-800/70 hover:text-white flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <History className="w-4 h-4 text-slate-400" />
                    <span>Transaction History</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-800/70 hover:text-white flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-slate-400" />
                    <span>Settings</span>
                  </button>
                  <div className="my-1 border-t border-slate-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {showHolidayLights && (
        <div
          aria-hidden="true"
          className="h-2 w-full overflow-hidden flex items-center justify-around px-4 bg-[#0b101a] border-t border-slate-800/50 pointer-events-none"
        >
          {Array.from({ length: 28 }).map((_, idx) => {
            const colors = ['#ef4444', '#22c55e', '#3b82f6', '#eab308'];
            const c = colors[idx % colors.length];
            return (
              <span
                key={idx}
                className="w-1.5 h-1.5 rounded-full opacity-80"
                style={{
                  backgroundColor: c,
                  boxShadow: `0 0 6px ${c}`,
                }}
              />
            );
          })}
        </div>
      )}
    </header>
  );
}
