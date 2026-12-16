import type { Bindings } from './types';

const API = 'https://api.daily.co/v1';

function headers(env: Bindings) {
  return { Authorization: `Bearer ${env.DAILY_API_KEY}`, 'Content-Type': 'application/json' };
}

export function dailyEnabled(env: Bindings): boolean {
  return Boolean(env.DAILY_API_KEY);
}

/** Creates a private room that records to Daily's cloud. Returns null when Daily is not configured. */
export async function createRoom(env: Bindings, name: string, startsAtIso: string, durationMin: number) {
  if (!dailyEnabled(env)) return null;
  const nbf = Math.floor(new Date(startsAtIso).getTime() / 1000) - 30 * 60;
  const exp = Math.floor(new Date(startsAtIso).getTime() / 1000) + (durationMin + 120) * 60;
  const res = await fetch(`${API}/rooms`, {
    method: 'POST',
    headers: headers(env),
    body: JSON.stringify({
      name,
      privacy: 'private',
      properties: {
        nbf, exp,
        enable_chat: true,
        enable_screenshare: true,
        enable_recording: 'cloud',
        enable_prejoin_ui: true,
        start_video_off: true,
        enable_knocking: false,
      },
    }),
  });
  if (!res.ok) throw new Error(`Daily room create failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { name: string; url: string };
}

/** A meeting token lets a member into a private room. Owners get host controls and can record. */
export async function createMeetingToken(env: Bindings, roomName: string, userName: string, isOwner: boolean) {
  if (!dailyEnabled(env)) return null;
  const res = await fetch(`${API}/meeting-tokens`, {
    method: 'POST',
    headers: headers(env),
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        user_name: userName,
        is_owner: isOwner,
        enable_recording: isOwner ? 'cloud' : undefined,
        exp: Math.floor(Date.now() / 1000) + 6 * 3600,
      },
    }),
  });
  if (!res.ok) throw new Error(`Daily token failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { token: string }).token;
}

export async function recordingAccessLink(env: Bindings, recordingId: string): Promise<string> {
  const res = await fetch(`${API}/recordings/${recordingId}/access-link?valid_for_secs=86400`, { headers: headers(env) });
  if (!res.ok) throw new Error(`Daily access-link failed: ${res.status}`);
  return ((await res.json()) as { download_link: string }).download_link;
}

export async function transcriptAccessLink(env: Bindings, transcriptId: string): Promise<string> {
  const res = await fetch(`${API}/transcript/${transcriptId}/access-link`, { headers: headers(env) });
  if (!res.ok) throw new Error(`Daily transcript link failed: ${res.status}`);
  return ((await res.json()) as { link: string }).link;
}

/** Verifies the X-Webhook-Signature header Daily sends, when a secret is configured. */
export async function verifyWebhook(env: Bindings, req: Request, rawBody: string): Promise<boolean> {
  if (!env.DAILY_WEBHOOK_SECRET) return true;
  const ts = req.headers.get('X-Webhook-Timestamp');
  const sig = req.headers.get('X-Webhook-Signature');
  if (!ts || !sig) return false;
  const key = await crypto.subtle.importKey(
    'raw', Uint8Array.from(atob(env.DAILY_WEBHOOK_SECRET), (c) => c.charCodeAt(0)),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}.${rawBody}`));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  return expected === sig;
}
