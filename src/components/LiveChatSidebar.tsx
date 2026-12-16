import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Crown,
  MessageSquare,
  Reply,
  Send,
  ShieldAlert,
  Smile,
  X,
} from 'lucide-react';
import type { ChatMessage, UserProfile } from '../types';
import { AvatarImage } from './Icons';

interface LiveChatSidebarProps {
  messages: ChatMessage[];
  user: UserProfile | null;
  avatars: Record<number, string>;
  onSendMessage: (text: string, replyTo?: { username: string; snippet: string }) => void;
  onInspectPlayer: (username: string, uid: string, userId: number, isOwner?: boolean) => void;
  onOpenRules: () => void;
  onOpenAuth: () => void;
}

const QUICK_EMOJIS = ['🔥', '💎', '🎲', '👑', '😭', 'GG', '🍀', '🤝'];

export function LiveChatSidebar({
  messages,
  user,
  avatars,
  onSendMessage,
  onInspectPlayer,
  onOpenRules,
  onOpenAuth,
}: LiveChatSidebarProps) {
  const [input, setInput] = useState('');
  const [replyTo, setReplyTo] = useState<{ username: string; snippet: string } | null>(null);
  const [slowmodeLeft, setSlowmodeLeft] = useState(0);
  const [ignoredUsers, setIgnoredUsers] = useState<string[]>([]);
  const [showEmoji, setShowEmoji] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages.length]);

  useEffect(() => {
    if (slowmodeLeft <= 0) return;
    const timer = setInterval(() => {
      setSlowmodeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [slowmodeLeft]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = input.trim();
    if (!trimmed || slowmodeLeft > 0) return;
    onSendMessage(trimmed, replyTo || undefined);
    setInput('');
    setReplyTo(null);
    setSlowmodeLeft(3);
    setShowEmoji(false);
  };

  const visibleMessages = messages.filter((m) => !ignoredUsers.includes(m.username));

  return (
    <aside className="w-80 xl:w-[340px] shrink-0 bg-[#0b101a] border-l border-slate-800/90 flex flex-col h-full">
      {/* Chat Header */}
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-sky-400" />
          <h2 className="font-display text-sm font-bold text-white">Live Chat</h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-num">
          <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Live
          </span>
        </div>
      </div>

      {/* Discord Notice Bar */}
      <div className="px-3.5 py-2.5 bg-[#101724] border-b border-slate-800/80 flex items-center gap-2 text-xs text-slate-300">
        <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
        <span className="truncate">Any Issues? Make A Ticket In PS99Flip Discord</span>
      </div>

      {/* Messages Feed */}
      <div ref={feedRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
        {visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <MessageSquare className="w-7 h-7 text-slate-600 mb-2" />
            <p className="text-xs font-semibold text-slate-300">No chat messages yet</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Sign in and send the first message to the live community chat.
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const avatarSrc = msg.avatarUrl || avatars[msg.userId];
            return (
              <div
                key={msg.id}
                className={`group rounded-xl p-2.5 transition-colors border ${
                  msg.isAnnouncement
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-[#101724] hover:bg-[#172133] border-slate-800/80'
                }`}
              >
                {msg.replyTo && (
                  <div className="mb-1.5 pl-2 border-l border-slate-600 text-[11px] text-slate-400 truncate">
                    Replied to <span className="text-sky-400 font-medium">@{msg.replyTo.username}</span>{' '}
                    {msg.replyTo.snippet}
                  </div>
                )}

                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(msg.username, msg.uid, msg.userId, msg.isOwner)}
                    className="cursor-pointer shrink-0"
                  >
                    <AvatarImage src={avatarSrc} username={msg.username} sizeClass="w-8 h-8" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {msg.isOwner && (
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Owner" />
                        )}
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(msg.username, msg.uid, msg.userId, msg.isOwner)}
                          className="text-xs font-bold hover:underline truncate cursor-pointer"
                          style={{ color: msg.isOwner ? '#fbbf24' : msg.rankColor }}
                        >
                          {msg.username}
                        </button>
                        <span className="text-[10px] text-slate-500 font-mono-num shrink-0">
                          L0
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] text-slate-500 font-mono-num">{msg.timestamp}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setReplyTo({
                              username: msg.username,
                              snippet: msg.text.slice(0, 36),
                            })
                          }
                          title={`Reply to ${msg.username}`}
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-sky-400 transition-opacity cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-200 mt-0.5 leading-relaxed break-words">
                      {msg.text}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Chat Composer */}
      <div className="p-3 border-t border-slate-800/80 bg-[#0a0f18]">
        {replyTo && (
          <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-[#162032] border border-slate-700/60 flex items-center justify-between text-xs text-slate-300">
            <span className="truncate">
              Replying to <strong className="text-sky-400">@{replyTo.username}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {showEmoji && (
          <div className="mb-2 p-2 rounded-lg bg-[#162032] border border-slate-700 flex items-center justify-between gap-1">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setInput((prev) => `${prev}${prev ? ' ' : ''}${em}`)}
                className="px-1.5 py-1 rounded hover:bg-slate-700/70 text-xs cursor-pointer transition-colors"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={180}
              placeholder={user ? 'Send a message...' : 'Sign in to chat...'}
              className="w-full bg-[#121a28] border border-slate-700/80 focus:border-sky-500 rounded-xl pl-3 pr-9 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowEmoji((s) => !s)}
              aria-label="Toggle emoji picker"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <Smile className="w-4 h-4" />
            </button>
          </div>
          <button
            type="submit"
            disabled={slowmodeLeft > 0 || (Boolean(user) && input.trim().length === 0)}
            aria-label="Send message"
            className="w-10 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-mono-num">
            {slowmodeLeft > 0 ? `Send again in ${slowmodeLeft}s` : 'Ready to chat'}
          </span>
          <button
            type="button"
            onClick={onOpenRules}
            className="flex items-center gap-1 text-slate-400 hover:text-slate-200 cursor-pointer transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Chat Rules</span>
          </button>
        </div>

        {ignoredUsers.length > 0 && (
          <button
            type="button"
            onClick={() => setIgnoredUsers([])}
            className="mt-1 text-[11px] text-sky-400 hover:underline cursor-pointer"
          >
            Clear ignored list
          </button>
        )}
      </div>
    </aside>
  );
}
