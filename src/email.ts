import type { Bindings } from './types';

/**
 * Sends through Cloudflare Email Sending when the EMAIL binding exists, else Resend when RESEND_API_KEY is set.
 * Without either, the message is logged so local sign-in still works. Never throws.
 */
export async function sendEmail(
  env: Bindings,
  to: string,
  subject: string,
  html: string,
): Promise<{ sent: boolean; reason?: string }> {
  const text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (env.EMAIL) {
    try {
      await env.EMAIL.send({ to, from: env.EMAIL_FROM, subject, html, text });
      return { sent: true };
    } catch (e: any) {
      const detail = `${e?.code || e?.name || 'error'}: ${e?.message || String(e)}`;
      console.error('Cloudflare email error', detail);
      if (!env.RESEND_API_KEY) return { sent: false, reason: `cloudflare ${detail}`.slice(0, 300) };
    }
  }
  if (!env.RESEND_API_KEY) {
    console.log(`[email not sent: no email provider]\nTo: ${to}\nSubject: ${subject}\n${text}`);
    return { sent: false, reason: 'no_provider' };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, html, text }),
  });
  if (!res.ok) {
    console.error('Resend error', res.status, await res.text());
    return { sent: false, reason: `resend_${res.status}` };
  }
  return { sent: true };
}

export function wrapEmail(env: Bindings, title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#F5F2ED;font-family:Georgia,serif;color:#1A1A1A">
  <div style="max-width:560px;margin:32px auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #EDE7DF">
    <p style="margin:0 0 8px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#6B7280">${env.SITE_NAME}</p>
    <h1 style="margin:0 0 16px;font-size:26px;line-height:1.15">${title}</h1>
    <div style="font-size:16px;line-height:1.5">${bodyHtml}</div>
    <p style="margin:32px 0 0;font-size:12px;color:#6B7280">Married Believers Who Build The Local Church.</p>
  </div></body></html>`;
}

export function magicLinkEmail(env: Bindings, link: string): string {
  return wrapEmail(
    env,
    'Your sign-in link',
    `<p>Tap the button to sign in. The link works once and expires in 20 minutes.</p>
     <p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#8CA3B0;color:#1A1A1A;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold">Sign in to the Society</a></p>
     <p style="font-size:13px;color:#6B7280">Or paste this into your browser:<br>${link}</p>`,
  );
}
