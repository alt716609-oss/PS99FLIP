export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export interface DiscordSessionPayload {
  connected: boolean;
  discordUser?: {
    id: string;
    username: string;
    globalName: string;
    avatarUrl: string;
    email?: string | null;
  };
  guildJoinStatus?: 'joined' | 'already_member' | 'skipped' | 'error';
  guildJoinError?: string | null;
  profile?: any;
  trades?: any[];
  transactions?: any[];
}

export async function fetchDiscordAuthStatus(): Promise<DiscordSessionPayload> {
  const res = await fetch('/api/auth/status', { credentials: 'include' });
  if (!res.ok) return { connected: false };
  return (await res.json()) as DiscordSessionPayload;
}

export async function startDiscordOAuthPopup(): Promise<DiscordSessionPayload> {
  const urlRes = await fetch('/api/auth/url', { credentials: 'include' });
  const urlData = (await urlRes.json()) as { url?: string; error?: string };
  if (!urlRes.ok || !urlData.url) {
    throw new Error(urlData.error || 'Discord OAuth is not configured yet.');
  }

  const popup = window.open(
    urlData.url,
    'discord_oauth_popup',
    'width=600,height=720,menubar=no,toolbar=no'
  );
  if (!popup) {
    throw new Error('Popup was blocked. Please allow popups for this site to verify Discord.');
  }

  return new Promise<DiscordSessionPayload>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
    };

    const finishSuccess = async () => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        const status = await fetchDiscordAuthStatus();
        if (!status.connected) {
          reject(new Error('Discord session cookie could not be verified. Allow third-party cookies in your browser and try again.'));
          return;
        }
        resolve(status);
      } catch {
        reject(new Error('Failed to check Discord verification status.'));
      }
    };

    const finishError = (msg: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(msg));
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (event.source !== popup) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        void finishSuccess();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        finishError(event.data?.error || 'Discord authentication failed.');
      }
    };

    window.addEventListener('message', handleMessage);

    const pollTimer = window.setInterval(async () => {
      if (!popup.closed) return;
      // Fallback if COOP severed window.opener or user closed popup manually
      try {
        const status = await fetchDiscordAuthStatus();
        if (status.connected) {
          if (!settled) {
            settled = true;
            cleanup();
            resolve(status);
          }
          return;
        }
      } catch {
        // Ignore transient status error
      }
      finishError('Discord verification window was closed before completing.');
    }, 500);

    const timeoutTimer = window.setTimeout(() => {
      finishError('Discord verification timed out. Please try again.');
    }, 180_000);
  });
}
