import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  LogIn,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { AvatarImage } from '../Icons';
import { ModalShell } from './ModalShell';

interface LookedUpUser {
  id: number;
  name: string;
  displayName: string;
  hasVerifiedBadge: boolean;
  created: string | null;
  avatarUrl: string | null;
}

interface DiagnosticItem {
  endpoint: string;
  status: number;
  bioReturned: boolean;
  note: string;
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  firebaseEmail?: string | null;
  discordUsername?: string | null;
  discordGuildJoined?: boolean;
  onGoogleSignIn: () => Promise<void>;
  onDiscordSignIn: () => Promise<void>;
  onLinkRoblox: (data: {
    robloxId: number;
    robloxUsername: string;
    displayName: string;
    avatarUrl: string;
    isVerified: boolean;
    verificationMethod: string;
  }) => Promise<void>;
}

export function AuthModal({
  open,
  onClose,
  isSignedIn,
  firebaseEmail,
  discordUsername,
  discordGuildJoined,
  onGoogleSignIn,
  onDiscordSignIn,
  onLinkRoblox,
}: AuthModalProps) {
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [signingInDiscord, setSigningInDiscord] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [savingLink, setSavingLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookedUp, setLookedUp] = useState<LookedUpUser | null>(null);
  const [challengeCode, setChallengeCode] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [bioHiddenNotice, setBioHiddenNotice] = useState<string | null>(null);

  const handleReset = () => {
    setLookedUp(null);
    setChallengeCode('');
    setError(null);
    setDiagnostics([]);
    setBioHiddenNotice(null);
  };

  const handleGoogleClick = async () => {
    setError(null);
    setSigningInGoogle(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleDiscordClick = async () => {
    setError(null);
    setSigningInDiscord(true);
    try {
      await onDiscordSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discord sign-in failed. Please try again.');
    } finally {
      setSigningInDiscord(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBioHiddenNotice(null);
    setDiagnostics([]);
    setLoadingLookup(true);
    try {
      const res = await fetch('/api/roblox/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not find Roblox user.');
        return;
      }
      setLookedUp(data.user);
      setChallengeCode(data.challengeCode);
    } catch {
      setError('Network error while looking up Roblox account.');
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleVerifyBio = async () => {
    if (!lookedUp) return;
    setVerifying(true);
    setError(null);
    setBioHiddenNotice(null);
    try {
      const res = await fetch('/api/roblox/verify-bio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: lookedUp.id,
          challengeCode,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.diagnostics)) {
        setDiagnostics(data.diagnostics);
      }

      if (data.verified) {
        setSavingLink(true);
        await onLinkRoblox({
          robloxId: lookedUp.id,
          robloxUsername: lookedUp.name,
          displayName: lookedUp.displayName,
          avatarUrl: lookedUp.avatarUrl || '',
          isVerified: true,
          verificationMethod: `Verified (${data.method})`,
        });
        setSavingLink(false);
        handleReset();
        onClose();
        return;
      }

      if (data.reason === 'BIO_HIDDEN_BY_ROBLOX_2026_API') {
        setBioHiddenNotice(data.message);
      } else {
        setError(data.message || data.error || 'Verification code not found in your Roblox bio.');
      }
    } catch {
      setError('Error contacting Roblox Bio Verification API.');
    } finally {
      setVerifying(false);
      setSavingLink(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(challengeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleLookupLink = async () => {
    if (!lookedUp || savingLink) return;
    setSavingLink(true);
    setError(null);
    try {
      await onLinkRoblox({
        robloxId: lookedUp.id,
        robloxUsername: lookedUp.name,
        displayName: lookedUp.displayName,
        avatarUrl: lookedUp.avatarUrl || '',
        isVerified: true,
        verificationMethod: 'Roblox Account Linked',
      });
      handleReset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Roblox link.');
    } finally {
      setSavingLink(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={isSignedIn ? 'Link Roblox & Discord' : 'Sign In to PS99Flip'}
      subtitle={
        isSignedIn
          ? 'Link Discord (for auto-join & deposit tickets) and verify your Roblox account.'
          : 'Sign in with Discord (auto-joins server & loads progress) or Google.'
      }
      maxWidthClass="max-w-lg"
    >
      <div className="p-6 space-y-5">
        {!isSignedIn ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#080c14] border border-slate-800 p-4 text-xs text-slate-300 leading-relaxed space-y-1.5">
              <p>
                <strong className="text-white">Log in with Discord</strong> to automatically join our Discord server, load your linked PS99Flip progress without email, and open private Owner deposit tickets.
              </p>
              <p className="text-slate-400">
                Or continue with Google to sync PvP Dice, Coinflip, and Jackpot Vault across devices.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDiscordClick}
                disabled={signingInDiscord || signingInGoogle}
                className="w-full bg-[#5865F2] hover:bg-[#6975ff] disabled:opacity-50 text-white text-sm font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {signingInDiscord ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <MessageSquare className="w-4 h-4" />
                )}
                <span>
                  {signingInDiscord ? 'Verifying Discord...' : 'Continue with Discord'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={signingInGoogle || signingInDiscord}
                className="w-full bg-[#e11d48] hover:bg-[#f43f5e] disabled:opacity-50 text-white text-sm font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {signingInGoogle ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{signingInGoogle ? 'Signing in...' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>
        ) : !lookedUp ? (
          <div className="space-y-4">
            {/* Connection Status Cards */}
            <div className="space-y-2">
              {firebaseEmail && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
                  <span>Google Cloud Account</span>
                  <span className="font-mono-num truncate max-w-[220px]">{firebaseEmail}</span>
                </div>
              )}

              {discordUsername ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#5865F2]/15 border border-[#5865F2]/40 text-xs text-indigo-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare className="w-4 h-4 text-[#7c88ff] shrink-0" />
                    <span className="truncate">
                      Discord Linked: <strong>@{discordUsername}</strong>
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400 shrink-0">
                    {discordGuildJoined ? 'In Server ✓' : 'Verified ✓'}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[#080c14] border border-indigo-500/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">Link Discord (Required for Deposits)</p>
                    <p className="text-[11px] text-slate-400">
                      Auto-joins our server &amp; enables Discord login for your progress.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDiscordClick}
                    disabled={signingInDiscord}
                    className="bg-[#5865F2] hover:bg-[#6975ff] disabled:opacity-50 text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {signingInDiscord ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5" />
                    )}
                    <span>{signingInDiscord ? 'Linking...' : 'Verify Discord'}</span>
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleLookup} className="space-y-4 pt-1 border-t border-slate-800/80">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Roblox Username
                </label>
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g. littlechimp_og"
                  required
                  className="w-full bg-[#080c14] border border-slate-700 focus:border-sky-500 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loadingLookup || usernameInput.trim().length < 3}
                className="w-full bg-[#e11d48] hover:bg-[#f43f5e] disabled:opacity-50 text-white text-sm font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {loadingLookup && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loadingLookup ? 'Searching Roblox...' : 'Look Up Roblox Account'}</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#080c14] border border-slate-800 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AvatarImage
                  src={lookedUp.avatarUrl || undefined}
                  username={lookedUp.name}
                  sizeClass="w-12 h-12"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{lookedUp.displayName}</p>
                  <p className="text-xs text-slate-400 font-mono-num">
                    @{lookedUp.name} · ID {lookedUp.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-sky-400 hover:underline cursor-pointer shrink-0"
              >
                Change
              </button>
            </div>

            <div className="rounded-xl bg-[#080c14] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Paste this phrase into your Roblox About / Bio
                </span>
                <a
                  href={`https://www.roblox.com/users/${lookedUp.id}/profile`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
                >
                  <span>Open Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#101724] border border-slate-700 rounded-xl px-3.5 py-2.5">
                <code className="font-mono-num text-xs font-bold text-sky-300 select-all">
                  {challengeCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {bioHiddenNotice && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 space-y-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{bioHiddenNotice}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLookupLink}
                  disabled={savingLink}
                  className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs py-2.5 rounded-lg transition-colors cursor-pointer"
                >
                  {savingLink
                    ? 'Linking Account...'
                    : `Link @${lookedUp.name} via Lookup`}
                </button>
              </div>
            )}

            {diagnostics.length > 0 && (
              <div className="rounded-xl bg-[#080c14] border border-slate-800 p-3 space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  Roblox API Verification Check
                </p>
                {diagnostics.map((d, i) => (
                  <div key={i} className="text-[11px] text-slate-400 flex items-start gap-2">
                    <span className="font-mono-num text-slate-500 shrink-0">[{d.status}]</span>
                    <span>
                      <strong className="text-slate-300">{d.endpoint}:</strong> {d.note}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleVerifyBio}
              disabled={verifying || savingLink}
              className="w-full bg-[#e11d48] hover:bg-[#f43f5e] disabled:opacity-50 text-white text-sm font-semibold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {verifying || savingLink ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{verifying ? 'Checking Roblox APIs...' : 'Verify Bio & Link'}</span>
            </button>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
