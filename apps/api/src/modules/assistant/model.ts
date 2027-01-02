// The AI model of the EV Assistant. It works with any service that has the usual /chat/completions route, such as Gemini.
//   ASSISTANT_URL         such as https://generativelanguage.googleapis.com/v1beta/openai
//   ASSISTANT_MODEL       the name of the model
//   ASSISTANT_KEY         secret: only in .local/.env or the settings of the host
//   ASSISTANT_EFFORT      optional: how long a thinking model may think, such as low. Leave it out for other models
//   ASSISTANT_PER_MINUTE  optional: the most questions a minute for all drivers together, such as 15 on a free key
//   ASSISTANT_DRIVER_DATA true lets the model read the plan of the driver who asks. With real drivers: only on a paid
//                         key, because a free service may learn from what it gets
const WAIT = 8000; // After this our own text is better than more waiting.
const MINUTE = 60_000;
let calls: number[] = [];

const setting = (name: string) => process.env[name]?.trim() || null;
export const isOn = () =>
  !!(setting('ASSISTANT_URL') && setting('ASSISTANT_MODEL') && setting('ASSISTANT_KEY'));
export const readsDriver = () => setting('ASSISTANT_DRIVER_DATA') === 'true';
export const perMinute = () => Number(setting('ASSISTANT_PER_MINUTE')) || 60;

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

/** What the model says, or the reason why there is nothing to show. */
export async function chat(rules: string, turns: Turn[]): Promise<{ text: string } | { why: string }> {
  if (!isOn()) return { why: 'is not set up' };
  calls = calls.filter((at) => at > Date.now() - MINUTE);
  if (calls.length >= perMinute()) return { why: 'has had its questions for this minute' };
  calls.push(Date.now());
  const effort = setting('ASSISTANT_EFFORT');
  try {
    const response = await fetch(setting('ASSISTANT_URL')!.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + setting('ASSISTANT_KEY') },
      body: JSON.stringify({
        model: setting('ASSISTANT_MODEL'),
        ...(effort && { reasoning_effort: effort }),
        messages: [{ role: 'system', content: rules }, ...turns],
      }),
      signal: AbortSignal.timeout(WAIT),
    });
    if (!response.ok) return { why: 'answered ' + response.status };
    const body = (await response.json()) as {
      choices?: { finish_reason?: string; message?: { content?: unknown } }[];
    };
    const choice = body.choices?.[0];
    const text = choice?.message?.content;
    if (typeof text !== 'string' || !text.trim()) return { why: 'sent no text' };
    if (choice?.finish_reason && choice.finish_reason !== 'stop') return { why: 'did not finish' };
    return { text: text.trim() };
  } catch {
    return { why: 'did not answer in time' };
  }
}
