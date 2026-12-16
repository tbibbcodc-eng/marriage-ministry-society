import type { Bindings } from './types';

/**
 * Turns a session transcript into a short summary with chapters, using the Anthropic API.
 * Returns null when no key is configured, so the replay still posts without a summary.
 */
export async function summarizeTranscript(env: Bindings, title: string, transcript: string): Promise<string | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-5-5',
      max_tokens: 1200,
      system:
        'You write replay notes for a community of married couples who serve in their local church. ' +
        'Plain, warm, specific. No hype. Output: a 3-sentence summary, then a "Chapters" list with timestamps (mm:ss) and one line each, then "Try this week" with one concrete action for couples.',
      messages: [{ role: 'user', content: `Session title: ${title}\n\nTranscript (WebVTT):\n${transcript.slice(0, 150_000)}` }],
    }),
  });
  if (!res.ok) {
    console.error('Anthropic error', res.status, await res.text());
    return null;
  }
  const data = (await res.json()) as { content: { type: string; text?: string }[] };
  return data.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n') || null;
}
