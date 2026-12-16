import type { Bindings } from './types';

export function bunnyEnabled(env: Bindings): boolean {
  return Boolean(env.BUNNY_API_KEY && env.BUNNY_LIBRARY_ID);
}

export function bunnyEmbedUrl(env: Bindings, videoId: string): string {
  return `https://iframe.mediadelivery.net/embed/${env.BUNNY_LIBRARY_ID}/${videoId}?autoplay=false`;
}

/** Tells Bunny Stream to pull a video from a URL. Returns the new Bunny video id. */
export async function bunnyFetchFromUrl(env: Bindings, title: string, sourceUrl: string): Promise<string> {
  const base = `https://video.bunnycdn.com/library/${env.BUNNY_LIBRARY_ID}/videos`;
  const h = { AccessKey: env.BUNNY_API_KEY!, 'Content-Type': 'application/json' };
  const create = await fetch(base, { method: 'POST', headers: h, body: JSON.stringify({ title }) });
  if (!create.ok) throw new Error(`Bunny create failed: ${create.status} ${await create.text()}`);
  const { guid } = (await create.json()) as { guid: string };
  const pull = await fetch(`${base}/${guid}/fetch`, { method: 'POST', headers: h, body: JSON.stringify({ url: sourceUrl }) });
  if (!pull.ok) throw new Error(`Bunny fetch failed: ${pull.status} ${await pull.text()}`);
  return guid;
}
