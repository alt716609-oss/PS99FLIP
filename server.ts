import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteDiscordSession,
  getDiscordSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveDiscordSession,
} from './server/oauthHelpers.ts';
import { verifyFirebaseBearerToken } from './server/firebaseJwt.ts';
import {
  applyTradeStatusChange,
  getBotSettings,
  getDiscordProfile,
  getTradeTicket,
  listAllTicketTrades,
  listDiscordTransactions,
  listTradesForDiscord,
  markTradeSettledInFirebase,
  sanitizeStoredPet,
  updateBotSettings,
  upsertDiscordProfile,
  type DiscordTicketTrade,
} from './server/discordStore.ts';
import {
  addDiscordUserToGuild,
  createDepositTicketChannel,
  getDiscordBotStatus,
  initDiscordBot,
  syncTicketStatusToDiscord,
} from './server/discordBot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OWNER_EMAIL = 'nadirgamer119@gmail.com';
const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};


interface ChallengeRecord {
  userId: number;
  username: string;
  code: string;
  createdAt: number;
}

interface Ps99RapPet {
  id: string;
  name: string;
  rarity: 'Titanic' | 'Huge' | 'Exclusive';
  value: number;
  variant: 'Normal' | 'Golden' | 'Rainbow' | 'Shiny';
  imageUrl: string;
}

const verificationChallenges = new Map<number, ChallengeRecord>();
const avatarCache = new Map<number, { url: string; cachedAt: number }>();
const imageCache = new Map<string, { buffer: Buffer; contentType: string; cachedAt: number }>();
let rapCache: { pets: Ps99RapPet[]; updatedAt: number; source: 'biggames' | 'fallback' } | null = null;

const CODE_WORDS = [
  'crystal',
  'titanic',
  'emerald',
  'sapphire',
  'galaxy',
  'dragon',
  'jaguar',
  'frost',
  'lucky',
  'diamond',
];

function generateChallengeCode(): string {
  const word = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)];
  const num = crypto.randomInt(1000, 9999);
  return `ps99flip-${word}-${num}`;
}

function extractAssetId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = raw.match(/(\d{5,15})/);
  return match ? match[1] : null;
}

async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 10000
): Promise<{ ok: boolean; status: number; data: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PS99Flip-Web/1.0',
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function getRobloxAvatarUrl(userId: number): Promise<string | null> {
  const cached = avatarCache.get(userId);
  if (cached && Date.now() - cached.cachedAt < 1000 * 60 * 30) {
    return cached.url;
  }

  try {
    const thumbRes = await fetchJsonWithTimeout(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`
    );
    const url = thumbRes.data?.data?.[0]?.imageUrl;
    if (typeof url === 'string' && url.startsWith('http')) {
      avatarCache.set(userId, { url, cachedAt: Date.now() });
      return url;
    }
  } catch {
    // Client handles fallback
  }
  return null;
}

// 1. Proxy Big Games PS99 pet images cleanly on same-origin
app.get('/api/ps99/image/:assetId', async (req, res) => {
  const assetId = req.params.assetId;
  if (!/^\d{5,15}$/.test(assetId)) {
    res.status(400).send('Invalid asset ID');
    return;
  }

  const cached = imageCache.get(assetId);
  if (cached && Date.now() - cached.cachedAt < 1000 * 60 * 60 * 6) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(cached.buffer);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(`https://ps99.biggamesapi.io/image/${assetId}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'PS99Flip-Web/1.0' },
    });
    if (!upstream.ok) {
      res.status(404).send('Image not found');
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'image/png';
    const arrayBuffer = await upstream.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (imageCache.size > 400) {
      const oldestKey = imageCache.keys().next().value;
      if (oldestKey) imageCache.delete(oldestKey);
    }
    imageCache.set(assetId, { buffer, contentType, cachedAt: Date.now() });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch {
    res.status(502).send('Failed to fetch pet image');
  } finally {
    clearTimeout(timer);
  }
});

// 2. Live PS99 RAP + Official Pet Thumbnails from Big Games APIs
app.get('/api/ps99/rap', async (_req, res) => {
  if (rapCache && Date.now() - rapCache.updatedAt < 1000 * 60 * 10) {
    res.json(rapCache);
    return;
  }

  try {
    const [rapRes, colRes] = await Promise.all([
      fetchJsonWithTimeout('https://biggamesapi.io/api/rap', {}, 10000),
      fetchJsonWithTimeout('https://ps99.biggamesapi.io/api/collection/Pets', {}, 10000),
    ]);

    const iconByName = new Map<string, string>();
    if (colRes.ok && Array.isArray(colRes.data?.data)) {
      for (const item of colRes.data.data) {
        const name = item?.configName || item?.configData?.name;
        const thumbId =
          extractAssetId(item?.configData?.thumbnail) ||
          extractAssetId(item?.configData?.icon) ||
          extractAssetId(item?.configData?.goldenThumbnail);
        if (typeof name === 'string' && thumbId) {
          iconByName.set(name.toLowerCase(), `/api/ps99/image/${thumbId}`);
        }
      }
    }

    if (rapRes.ok && Array.isArray(rapRes.data?.data)) {
      const seen = new Set<string>();
      const pets: Ps99RapPet[] = [];

      for (const entry of rapRes.data.data) {
        if (entry?.category !== 'Pet') continue;
        const rawName = entry?.configData?.id;
        const val = Number(entry?.value);
        if (typeof rawName !== 'string' || !Number.isFinite(val) || val <= 0) continue;

        const pt = entry.configData?.pt;
        const sh = Boolean(entry.configData?.sh);
        if (pt || sh) continue;

        const isTitanic = rawName.startsWith('Titanic ');
        const isHuge = rawName.startsWith('Huge ');
        if (!isTitanic && !isHuge) continue;
        if (seen.has(rawName)) continue;

        const imageUrl = iconByName.get(rawName.toLowerCase());
        if (!imageUrl) continue; // Only include pets with verified real Big Games artwork

        seen.add(rawName);
        pets.push({
          id: rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          name: rawName,
          rarity: isTitanic ? 'Titanic' : 'Huge',
          value: Math.round(val),
          variant: 'Normal',
          imageUrl,
        });
      }

      if (pets.length > 0) {
        pets.sort((a, b) => b.value - a.value);
        rapCache = {
          pets: pets.slice(0, 150),
          updatedAt: Date.now(),
          source: 'biggames',
        };
        res.json(rapCache);
        return;
      }
    }
  } catch {
    // Fall through to verified fallback
  }

  const fallbackPets: Ps99RapPet[] = [
    {
      id: 'huge-crowned-corgi',
      name: 'Huge Crowned Corgi',
      rarity: 'Huge',
      value: 89_200_000_000,
      variant: 'Normal',
      imageUrl: '/api/ps99/image/15281989661',
    },
  ];
  rapCache = { pets: fallbackPets, updatedAt: Date.now(), source: 'fallback' };
  res.json(rapCache);
});

// 3. Check whether server-side Roblox secrets are configured (booleans only)
app.get('/api/roblox/config-status', (_req, res) => {
  res.json({
    openCloudConfigured: Boolean(process.env.ROBLOX_OPEN_CLOUD_API_KEY?.trim()),
    cookieConfigured: Boolean(process.env.ROBLOX_COOKIE?.trim()),
  });
});

// 4. Lookup Roblox User by Username
app.post('/api/roblox/lookup', async (req, res) => {
  try {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(rawUsername)) {
      res.status(400).json({
        error: 'Please enter a valid Roblox username (3–20 letters, numbers, or underscores).',
      });
      return;
    }

    const lookupRes = await fetchJsonWithTimeout('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usernames: [rawUsername],
        excludeBannedUsers: false,
      }),
    });

    if (!lookupRes.ok || !Array.isArray(lookupRes.data?.data) || lookupRes.data.data.length === 0) {
      res.status(404).json({
        error: `Roblox user "${rawUsername}" was not found.`,
      });
      return;
    }

    const matched = lookupRes.data.data[0];
    const userId = Number(matched.id);

    const [profileRes, avatarUrl] = await Promise.all([
      fetchJsonWithTimeout(`https://users.roblox.com/v1/users/${userId}`),
      getRobloxAvatarUrl(userId),
    ]);

    const code = generateChallengeCode();
    verificationChallenges.set(userId, {
      userId,
      username: matched.name,
      code,
      createdAt: Date.now(),
    });

    res.json({
      user: {
        id: userId,
        name: matched.name,
        displayName: matched.displayName || matched.name,
        hasVerifiedBadge: Boolean(matched.hasVerifiedBadge),
        created: profileRes.data?.created || null,
        isBanned: Boolean(profileRes.data?.isBanned),
        avatarUrl,
      },
      challengeCode: code,
    });
  } catch {
    res.status(502).json({
      error: 'Unable to reach Roblox Users API right now. Please try again.',
    });
  }
});

// 5. Verify Roblox Bio using 2026-compatible Roblox APIs
app.post('/api/roblox/verify-bio', async (req, res) => {
  try {
    const userId = Number(req.body?.userId);
    const clientCode = typeof req.body?.challengeCode === 'string' ? req.body.challengeCode.trim() : '';

    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ verified: false, error: 'Invalid Roblox user ID.' });
      return;
    }

    const stored = verificationChallenges.get(userId);
    const expectedCode = stored?.code || clientCode;
    if (!expectedCode) {
      res.status(400).json({
        verified: false,
        error: 'Verification session expired. Please look up your username again.',
      });
      return;
    }

    const diagnostics: Array<{ endpoint: string; status: number; bioReturned: boolean; note: string }> = [];
    let resolvedBio: string | null = null;
    let resolvedMethod: string | null = null;

    const openCloudKey = process.env.ROBLOX_OPEN_CLOUD_API_KEY?.trim();
    if (openCloudKey) {
      const ocRes = await fetchJsonWithTimeout(`https://apis.roblox.com/cloud/v2/users/${userId}`, {
        headers: { 'x-api-key': openCloudKey },
      });
      const aboutText = typeof ocRes.data?.about === 'string' ? ocRes.data.about : null;
      diagnostics.push({
        endpoint: 'Open Cloud v2 (/cloud/v2/users/{id})',
        status: ocRes.status,
        bioReturned: aboutText !== null && aboutText.length > 0,
        note: ocRes.ok
          ? aboutText
            ? 'Bio fetched via Open Cloud v2.'
            : 'Open Cloud v2 responded, but user bio is empty or restricted by user privacy settings.'
          : 'Open Cloud v2 key rejected or insufficient scope.',
      });
      if (aboutText !== null) {
        resolvedBio = aboutText;
        resolvedMethod = 'open-cloud-v2';
      }
    } else {
      diagnostics.push({
        endpoint: 'Open Cloud v2 (/cloud/v2/users/{id})',
        status: 401,
        bioReturned: false,
        note: 'ROBLOX_OPEN_CLOUD_API_KEY not set in server secrets.',
      });
    }

    if (resolvedBio === null) {
      const robloxCookie = process.env.ROBLOX_COOKIE?.trim();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (robloxCookie) {
        headers['Cookie'] = robloxCookie.startsWith('.ROBLOSECURITY=')
          ? robloxCookie
          : `.ROBLOSECURITY=${robloxCookie}`;
      }

      const ppRes = await fetchJsonWithTimeout(
        'https://apis.roblox.com/profile-platform-api/v1/profiles/get',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            includeComponentOrdering: true,
            profileId: String(userId),
            profileType: 'User',
            components: [{ component: 'About' }],
          }),
        }
      );

      const aboutComp = ppRes.data?.components?.About;
      const ppBio =
        typeof aboutComp?.about === 'string'
          ? aboutComp.about
          : typeof aboutComp?.description === 'string'
            ? aboutComp.description
            : null;

      diagnostics.push({
        endpoint: 'Profile Platform API (/profile-platform-api/v1/profiles/get)',
        status: ppRes.status,
        bioReturned: ppBio !== null && ppBio.length > 0,
        note:
          ppBio !== null
            ? 'Bio fetched via Profile Platform About component.'
            : robloxCookie
              ? 'Profile Platform returned no About component (user bio may be restricted).'
              : 'Requires authenticated .ROBLOSECURITY session since Roblox 2026 privacy update.',
      });

      if (ppBio !== null) {
        resolvedBio = ppBio;
        resolvedMethod = 'profile-platform';
      }
    }

    if (resolvedBio === null) {
      const v1Res = await fetchJsonWithTimeout(`https://users.roblox.com/v1/users/${userId}`);
      const legacyDesc = typeof v1Res.data?.description === 'string' ? v1Res.data.description : null;
      diagnostics.push({
        endpoint: 'Legacy Users v1 (/v1/users/{id})',
        status: v1Res.status,
        bioReturned: legacyDesc !== null && legacyDesc.length > 0,
        note:
          legacyDesc === null
            ? 'Roblox removed public "description" from unauthenticated users.v1 responses (Aug–Dec 2026 privacy update).'
            : 'Legacy description field returned.',
      });

      if (legacyDesc !== null) {
        resolvedBio = legacyDesc;
        resolvedMethod = 'users-v1';
      }
    }

    if (resolvedBio === null) {
      res.json({
        verified: false,
        reason: 'BIO_HIDDEN_BY_ROBLOX_2026_API',
        message:
          'Roblox hid public bio descriptions from unauthenticated API calls in their late-2026 privacy update. Add ROBLOX_OPEN_CLOUD_API_KEY (or ROBLOX_COOKIE) in Secrets for live bio reading, or verify via account lookup below.',
        diagnostics,
      });
      return;
    }

    const normalizedBio = resolvedBio.toLowerCase();
    const normalizedCode = expectedCode.toLowerCase();
    const matched = normalizedBio.includes(normalizedCode);

    if (matched) {
      verificationChallenges.delete(userId);
      res.json({
        verified: true,
        method: resolvedMethod,
        bioSnippet: resolvedBio.slice(0, 180),
        diagnostics,
      });
      return;
    }

    res.json({
      verified: false,
      reason: 'CODE_NOT_FOUND',
      message: `Code "${expectedCode}" was not found in your Roblox bio yet. Save your Roblox bio and click Verify again (or check that your Bio visibility is set to Everyone).`,
      currentBio: resolvedBio.slice(0, 180),
      diagnostics,
    });
  } catch {
    res.status(502).json({
      verified: false,
      error: 'Failed to verify Roblox bio due to an upstream API error.',
    });
  }
});

// 6. Batch fetch real Roblox avatar headshots
app.get('/api/roblox/avatars', async (req, res) => {
  try {
    const rawIds = typeof req.query.userIds === 'string' ? req.query.userIds : '';
    const ids = rawIds
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 30);

    if (ids.length === 0) {
      res.json({ avatars: {} });
      return;
    }

    const result: Record<number, string> = {};
    const missing: number[] = [];

    for (const id of ids) {
      const cached = avatarCache.get(id);
      if (cached && Date.now() - cached.cachedAt < 1000 * 60 * 30) {
        result[id] = cached.url;
      } else {
        missing.push(id);
      }
    }

    if (missing.length > 0) {
      const thumbRes = await fetchJsonWithTimeout(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${missing.join(',')}&size=150x150&format=Png&isCircular=false`
      );
      if (Array.isArray(thumbRes.data?.data)) {
        for (const item of thumbRes.data.data) {
          if (item?.targetId && typeof item?.imageUrl === 'string') {
            avatarCache.set(Number(item.targetId), { url: item.imageUrl, cachedAt: Date.now() });
            result[Number(item.targetId)] = item.imageUrl;
          }
        }
      }
    }

    res.json({ avatars: result });
  } catch {
    res.json({ avatars: {} });
  }
});

// 7. Discord OAuth2 Authorization URL (returns Discord authorize URL for popup)
app.get(['/api/auth/url', '/api/auth/discord/url'], (_req, res) => {
  const clientId = (process.env['DISCORD_CLIENT_ID'] || '').trim();
  if (!clientId) {
    res.status(500).json({
      error: 'DISCORD_CLIENT_ID is not configured in Settings > Secrets.',
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: 'identify email guilds.join',
    state,
    prompt: 'consent',
  });

  res.json({ url: `https://discord.com/oauth2/authorize?${params.toString()}` });
});

// 8. Discord OAuth2 Callback (register BOTH /auth/callback and /auth/callback/)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state.'));
    return;
  }

  const clientId = (process.env['DISCORD_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['DISCORD_CLIENT_SECRET'] || '').trim();
  if (!clientId || !clientSecret) {
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Discord OAuth secrets are not configured on the server.'));
    return;
  }

  try {
    const tokenResp = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      error_description?: string;
      error?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Discord token exchange failed.');
    }

    const userResp = await fetch('https://discord.com/api/users/@me', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/json',
      },
    });
    const rawUser = (await userResp.json()) as {
      id?: string;
      username?: string;
      global_name?: string;
      avatar?: string;
      email?: string;
    };
    if (!userResp.ok || !rawUser.id || !rawUser.username) {
      throw new Error('Failed to fetch Discord user profile.');
    }

    const avatarUrl = rawUser.avatar
      ? `https://cdn.discordapp.com/avatars/${rawUser.id}/${rawUser.avatar}.png?size=256`
      : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(rawUser.id) >> 22n) % 6}.png`;

    // Automatically add user to your Discord Server (requires DISCORD_BOT_TOKEN + DISCORD_GUILD_ID)
    const joinResult = await addDiscordUserToGuild(rawUser.id, tokenData.access_token);

    const discordIdentity = {
      id: rawUser.id,
      username: rawUser.username,
      globalName: rawUser.global_name || rawUser.username,
      avatarUrl,
      email: rawUser.email || null,
    };

    upsertDiscordProfile(rawUser.id, {
      discordUsername: discordIdentity.username,
      discordDisplayName: discordIdentity.globalName,
      discordAvatarUrl: discordIdentity.avatarUrl,
      guildJoined: joinResult.status === 'joined' || joinResult.status === 'already_member',
      isVerified: true,
    });

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveDiscordSession(sessionId, {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      discordUser: discordIdentity,
      guildJoinStatus: joinResult.status,
      guildJoinError: joinResult.error,
    });

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 14 * 24 * 60 * 60 * 1000,
    });

    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Discord OAuth callback error:', err);
    // Avoid 502/503/504 because AI Studio proxy intercepts them
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml(
          false,
          err instanceof Error ? err.message : 'Discord token exchange failed.'
        )
      );
  }
});

// 9. Discord Session Status + Saved Progress
app.get('/api/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getDiscordSession(sid);
  if (!session) {
    res.json({ connected: false });
    return;
  }

  const profile = getDiscordProfile(session.discordUser.id);
  const trades = listTradesForDiscord(session.discordUser.id);
  const transactions = listDiscordTransactions(session.discordUser.id);

  res.json({
    connected: true,
    discordUser: session.discordUser,
    guildJoinStatus: session.guildJoinStatus,
    guildJoinError: session.guildJoinError || null,
    profile,
    trades,
    transactions,
  });
});

// 10. Discord Session Logout (strict Origin CSRF validation)
app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteDiscordSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// 11. Public Discord Bot & OAuth Config Status (booleans only)
app.get('/api/discord/config-status', (_req, res) => {
  const status = getDiscordBotStatus();
  res.json({
    oauthConfigured: status.oauthConfigured,
    botConfigured: status.botConfigured,
    guildConfigured: status.guildConfigured,
    botOnline: status.botOnline,
    ownerOnlyTickets: status.ownerOnlyTickets,
  });
});

// 12. Owner-Only Discord Bot Status & Invite Link
app.get('/api/discord/bot-status', async (req, res) => {
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);
  const isEmailOwner =
    fbToken?.email?.toLowerCase() === OWNER_EMAIL && fbToken.emailVerified;
  if (!isEmailOwner) {
    res.status(403).json({ error: 'Owner authentication required.' });
    return;
  }
  await initDiscordBot();
  res.json(getDiscordBotStatus());
});

// 13. Owner-Only Bot Settings Update (ticket visibility toggle)
app.post('/api/discord/bot-settings', async (req, res) => {
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);
  const isEmailOwner =
    fbToken?.email?.toLowerCase() === OWNER_EMAIL && fbToken.emailVerified;
  if (!isEmailOwner) {
    res.status(403).json({ error: 'Owner authentication required.' });
    return;
  }
  const ownerOnlyTickets = Boolean(req.body?.ownerOnlyTickets);
  const updated = updateBotSettings({ ownerOnlyTickets });
  res.json({ ok: true, settings: updated });
});

// 14. Sync Firebase Profile <-> Discord Progress Snapshot
app.post('/api/discord/sync-profile', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getDiscordSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Discord session not active.' });
    return;
  }

  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);
  const body = req.body || {};

  const existing = getDiscordProfile(session.discordUser.id);
  const hasExistingProgress =
    Boolean(existing) &&
    ((existing?.gems || 0) > 0 ||
      (existing?.inventory?.length || 0) > 0 ||
      (existing?.totalWagered || 0) > 0 ||
      (existing?.robloxId || 0) > 0);

  const incomingGems = Math.max(0, Math.round(Number(body.gems) || 0));
  const incomingInv = Array.isArray(body.inventory)
    ? body.inventory.slice(0, 100).map(sanitizeStoredPet)
    : [];

  // Only overwrite stored balances if incoming has real profile data or no existing progress
  const nextProfile = upsertDiscordProfile(session.discordUser.id, {
    discordUsername: session.discordUser.username,
    discordDisplayName: session.discordUser.globalName,
    discordAvatarUrl: session.discordUser.avatarUrl,
    firebaseUid: fbToken?.uid || existing?.firebaseUid,
    robloxId: Number(body.robloxId) > 0 ? Math.round(Number(body.robloxId)) : existing?.robloxId || 0,
    robloxUsername:
      typeof body.robloxUsername === 'string' && body.robloxUsername.trim()
        ? body.robloxUsername.trim().slice(0, 32)
        : existing?.robloxUsername || session.discordUser.username,
    displayName:
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 48)
        : existing?.displayName || session.discordUser.globalName,
    avatarUrl:
      typeof body.avatarUrl === 'string' && body.avatarUrl.trim()
        ? body.avatarUrl.trim().slice(0, 512)
        : existing?.avatarUrl || session.discordUser.avatarUrl,
    rank:
      fbToken?.email?.toLowerCase() === OWNER_EMAIL && fbToken.emailVerified
        ? 'Owner'
        : existing?.rank || 'Player',
    gems:
      incomingGems > 0 || !hasExistingProgress || Boolean(body.forceOverwrite)
        ? incomingGems
        : existing!.gems,
    inventory:
      incomingInv.length > 0 || !hasExistingProgress || Boolean(body.forceOverwrite)
        ? incomingInv
        : existing!.inventory,
    totalWagered: Math.max(
      Math.round(Number(body.totalWagered) || 0),
      existing?.totalWagered || 0
    ),
    netProfit:
      typeof body.netProfit === 'number' && (body.played > 0 || !hasExistingProgress)
        ? Math.round(body.netProfit)
        : existing?.netProfit || 0,
    biggestWin: Math.max(
      Math.round(Number(body.biggestWin) || 0),
      existing?.biggestWin || 0
    ),
    played: Math.max(Math.round(Number(body.played) || 0), existing?.played || 0),
    won: Math.max(Math.round(Number(body.won) || 0), existing?.won || 0),
    lost: Math.max(Math.round(Number(body.lost) || 0), existing?.lost || 0),
    isVerified: Boolean(body.isVerified) || Boolean(existing?.isVerified),
    verificationMethod:
      typeof body.verificationMethod === 'string' && body.verificationMethod
        ? body.verificationMethod.slice(0, 64)
        : existing?.verificationMethod || 'Discord Verified',
  });

  res.json({
    ok: true,
    profile: nextProfile,
    trades: listTradesForDiscord(session.discordUser.id),
  });
});

// 15. Link Roblox Account for Discord-Authenticated Users
app.post('/api/discord/link-roblox', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getDiscordSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Discord session required.' });
    return;
  }

  const robloxId = Math.max(0, Math.round(Number(req.body?.robloxId) || 0));
  const robloxUsername =
    typeof req.body?.robloxUsername === 'string'
      ? req.body.robloxUsername.trim().slice(0, 32)
      : '';
  const displayName =
    typeof req.body?.displayName === 'string'
      ? req.body.displayName.trim().slice(0, 48)
      : robloxUsername;
  const avatarUrl =
    typeof req.body?.avatarUrl === 'string'
      ? req.body.avatarUrl.trim().slice(0, 512)
      : '';
  const verificationMethod =
    typeof req.body?.verificationMethod === 'string'
      ? req.body.verificationMethod.trim().slice(0, 64)
      : 'Roblox Account Linked';

  if (!robloxUsername) {
    res.status(400).json({ error: 'Valid Roblox username is required.' });
    return;
  }

  const profile = upsertDiscordProfile(session.discordUser.id, {
    robloxId,
    robloxUsername,
    displayName,
    avatarUrl,
    isVerified: true,
    verificationMethod,
  });

  res.json({ ok: true, profile });
});

// 16. Create Private Discord Ticket Channel for Deposit / Withdraw
app.post('/api/discord/tickets/create', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getDiscordSession(sid);
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);

  if (session && !req.headers.authorization && !isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  if (!session && !fbToken) {
    res.status(401).json({ error: 'Please verify your Discord account before opening a deposit ticket.' });
    return;
  }

  const rawType = req.body?.type;
  const type: DiscordTicketTrade['type'] =
    rawType === 'withdraw_gems' || rawType === 'withdraw_items' ? rawType : 'deposit';

  const discordId =
    session?.discordUser.id ||
    (typeof req.body?.discordId === 'string' ? req.body.discordId.trim().slice(0, 32) : '');
  const discordUsername =
    session?.discordUser.username ||
    (typeof req.body?.discordUsername === 'string'
      ? req.body.discordUsername.trim().slice(0, 64)
      : '');

  if (!discordId || !/^\d{15,22}$/.test(discordId)) {
    res.status(400).json({
      error: 'Please link and verify your Discord account before submitting a deposit.',
    });
    return;
  }

  const items = Array.isArray(req.body?.items)
    ? req.body.items.slice(0, 25).map(sanitizeStoredPet)
    : [];
  const gemAmount = Math.max(0, Math.round(Number(req.body?.gemAmount) || 0));
  const note =
    typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : undefined;
  const holderRobloxUsername =
    typeof req.body?.holderRobloxUsername === 'string' && req.body.holderRobloxUsername.trim()
      ? req.body.holderRobloxUsername.trim().slice(0, 32)
      : 'littlechimp_og';

  const storedProfile = getDiscordProfile(discordId);
  const robloxId = Math.max(
    0,
    Math.round(Number(req.body?.robloxId) || storedProfile?.robloxId || 0)
  );
  const robloxUsername =
    (typeof req.body?.robloxUsername === 'string' && req.body.robloxUsername.trim()
      ? req.body.robloxUsername.trim().slice(0, 32)
      : storedProfile?.robloxUsername || discordUsername || 'Player');

  const tradeId =
    typeof req.body?.tradeId === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(req.body.tradeId)
      ? req.body.tradeId
      : `tr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  const uid = fbToken?.uid || storedProfile?.firebaseUid || `discord_${discordId}`;

  const trade: DiscordTicketTrade = {
    id: tradeId,
    uid,
    firebaseUid: fbToken?.uid || storedProfile?.firebaseUid,
    discordId,
    discordUsername: discordUsername || storedProfile?.discordUsername || 'discord_user',
    robloxId,
    robloxUsername,
    type,
    note,
    items,
    gemAmount,
    status: 'pending',
    settledInFirebase: false,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  // Deduct balance in discordStore for Discord-only withdrawals
  if (storedProfile && !fbToken && (type === 'withdraw_gems' || type === 'withdraw_items')) {
    if (type === 'withdraw_gems') {
      if (storedProfile.gems < gemAmount) {
        res.status(400).json({ error: 'Insufficient Gems balance.' });
        return;
      }
      upsertDiscordProfile(discordId, { gems: storedProfile.gems - gemAmount });
    } else if (type === 'withdraw_items') {
      const ids = new Set(items.map((p: { id: string }) => p.id));
      const remaining = storedProfile.inventory.filter((p) => !ids.has(p.id));
      if (storedProfile.inventory.length - remaining.length !== items.length) {
        res.status(400).json({ error: 'Selected pets are no longer in your vault.' });
        return;
      }
      upsertDiscordProfile(discordId, { inventory: remaining });
    }
  }

  const ticketRes = await createDepositTicketChannel(trade, holderRobloxUsername);

  res.json({
    ok: true,
    trade: getTradeTicket(tradeId) || trade,
    ticketChannelId: ticketRes.channelId || null,
    ticketUrl: ticketRes.ticketUrl || null,
    ticketError: ticketRes.error || null,
  });
});

// 17. Cancel Pending Ticket (User-Owned)
app.post('/api/discord/tickets/cancel', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getDiscordSession(sid);
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);

  if (session && !req.headers.authorization && !isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  if (!session && !fbToken) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const tradeId = typeof req.body?.tradeId === 'string' ? req.body.tradeId.trim() : '';
  const trade = getTradeTicket(tradeId);
  if (!trade) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  const ownsByDiscord = Boolean(session && trade.discordId === session.discordUser.id);
  const ownsByFirebase = Boolean(
    fbToken && (trade.firebaseUid === fbToken.uid || trade.uid === fbToken.uid)
  );
  if (!ownsByDiscord && !ownsByFirebase) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  await syncTicketStatusToDiscord(
    tradeId,
    'declined',
    trade.robloxUsername || 'Player',
    'littlechimp_og'
  );
  res.json({ ok: true, trade: getTradeTicket(tradeId) });
});

// 18. Owner-Only List All Discord Tickets (for live reconciliation & Discord-only deposits)
app.get('/api/discord/admin/tickets', async (req, res) => {
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);
  const isEmailOwner =
    fbToken?.email?.toLowerCase() === OWNER_EMAIL && fbToken.emailVerified;
  if (!isEmailOwner) {
    res.status(403).json({ error: 'Owner authentication required.' });
    return;
  }
  res.json({ tickets: listAllTicketTrades(), botSettings: getBotSettings() });
});

// 19. Owner-Only Sync Onsite Trade Approval/Decline Back to Discord Ticket Channel
app.post('/api/discord/tickets/sync-status', async (req, res) => {
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);
  const isEmailOwner =
    fbToken?.email?.toLowerCase() === OWNER_EMAIL && fbToken.emailVerified;
  if (!isEmailOwner) {
    res.status(403).json({ error: 'Owner authentication required.' });
    return;
  }

  const tradeId = typeof req.body?.tradeId === 'string' ? req.body.tradeId.trim() : '';
  const action = req.body?.action;
  const handledBy =
    typeof req.body?.handledBy === 'string' && req.body.handledBy.trim()
      ? req.body.handledBy.trim().slice(0, 32)
      : 'Owner';
  const holderRobloxUsername =
    typeof req.body?.holderRobloxUsername === 'string' && req.body.holderRobloxUsername.trim()
      ? req.body.holderRobloxUsername.trim().slice(0, 32)
      : 'littlechimp_og';

  if (!tradeId || (action !== 'in_trade' && action !== 'completed' && action !== 'declined')) {
    res.status(400).json({ error: 'Invalid tradeId or action.' });
    return;
  }

  await syncTicketStatusToDiscord(tradeId, action, handledBy, holderRobloxUsername);
  res.json({ ok: true, trade: getTradeTicket(tradeId) });
});

// 20. Owner-Only Mark Discord-Confirmed Ticket as Settled in Firestore
app.post('/api/discord/tickets/mark-settled', async (req, res) => {
  const fbToken = await verifyFirebaseBearerToken(req.headers.authorization);
  const isEmailOwner =
    fbToken?.email?.toLowerCase() === OWNER_EMAIL && fbToken.emailVerified;
  if (!isEmailOwner) {
    res.status(403).json({ error: 'Owner authentication required.' });
    return;
  }

  const tradeId = typeof req.body?.tradeId === 'string' ? req.body.tradeId.trim() : '';
  const updated = markTradeSettledInFirebase(tradeId);
  res.json({ ok: Boolean(updated), trade: updated });
});

async function startServer() {
  initDiscordBot().catch((err) => console.error('Discord bot boot error:', err));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PS99Flip server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

