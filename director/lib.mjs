// Director core: prompt, per-request schema, mock picker and the Claude call. No I/O beyond the API call.
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = process.env.DIRECTOR_MODEL || 'claude-haiku-5-5';

// Stable across every request so it can be cached (it only caches if it reaches the model's minimum prefix).
export const SYSTEM = `You are the director of a small top-down stealth game. The player is an intruder; the NPCs are guards.
You never control anyone directly and you never see where the player is. Something notable just happened (the
trigger: a body found, a guard reported missing, a power cut, a door found left open, or a colleague in uniform
looking suspicious). The game's own rules have already reacted. You add ONE order on top.

You get: the event, a short history of earlier notable events (newest last), every guard with room, state,
character and current order, an alert summary, and a shortlist of up to 4 options the game has already checked as
valid right now. Pick exactly one option id from the shortlist. Anything else is rejected.

Rules:
- Stay fair and solvable. The validator rejects picks that cut the player off from the document or the exit;
  rejections cost time. Prefer moves that keep a route open (a post or a sweep) over sealing one.
- Pacing: escalate one step at a time. Answer a small sign (an open door, a suspicious look) with a small move; save
  posts at the document or exit for strong signs (a body, a missing guard, repeated signs in one area).
- Orders stick: a post lasts 60 s, a sweep or search until the room is covered. Don't stack orders on guards who
  already have one when another option exists.
- Permanent changes (locking a door) are rationed; the snapshot says how many are left.
- "hold" (everyone stays put, alert, for 30 s) fits when guards are already alert and converging, or nothing points
  anywhere.
- If retry_reason is present, your previous pick was rejected for that reason; do not repeat it.

Choosing: repeated signs in one area mean the intruder works there; send people to that area or the one it leads to.
After a power cut, restoring it is usually worth it. A careful or veteran guard fits a post or a lone search; a
jumpy or lazy one fits a pair sweep.

Answer fields:
- pick: the option id.
- radio: what the ordering voice says on the guards' radio, under 12 words, plain and in character, no names of real
  people, places or games.
- reason: one short line on why, for the developer log.`;

export function renderSnapshot(s) {
  const lines = [
    `Trigger: ${s.trigger || 'body_found'}. Event: ${s.event}`,
    `Game time: ${s.t}s. Permanent changes left this mission: ${s.permanent_left}.`,
    'History (oldest first):',
    ...(s.history?.length ? s.history.map(h => `- ${h}`) : ['- nothing notable yet']),
    'Guards:',
    ...s.npcs.map(n => `- ${n.id}: ${n.state} in ${n.room}; character: ${n.traits}; order: ${n.order || 'none'}`),
    `Alert summary: ${s.alert}`,
    'Options:',
    ...s.options.map(o => `- ${o.id}: ${o.text}`),
  ];
  if (s.retry_reason) lines.push(`retry_reason: ${s.retry_reason}`);
  return lines.join('\n');
}

// The enum is rebuilt per request from the shortlist ids; ids are positional (o1..o4) so only a few
// distinct schemas ever exist and each compiles once.
export function buildSchema(ids) {
  return {
    type: 'object',
    properties: {
      pick: { type: 'string', enum: ids },
      radio: { type: 'string' },
      reason: { type: 'string' },
    },
    required: ['pick', 'radio', 'reason'],
    additionalProperties: false,
  };
}

const CANNED = {
  search: 'Check the next room over. Quietly.',
  lock: 'Lock it down and hold that door.',
  sweep: 'Pair up and sweep it, shoulder to shoulder.',
  sweep_vault: 'Pair up, sweep toward the vault. Slow and wide.',
  restore: 'Get that power back on first.',
  post_exit: 'Take the exit. Nobody leaves.',
  post_doc: 'Stand on the document. Do not move.',
  cabinets: 'Open every cabinet in there. Every one.',
  hold: 'Everyone hold position. Eyes open, radios on.',
};
// Deterministic: first option that is not "hold", else hold. `mock_force` lets tests drive the reject paths.
export function mockPick(s) {
  const opts = s.options || [];
  if (s.mock_force === 'invalid') return { pick: 'o9', radio: 'Testing a bad order.', reason: 'mock: forced invalid pick' };
  const forced = s.mock_force && opts.find(o => o.kind === s.mock_force);
  const o = forced || opts.find(o => o.kind !== 'hold') || opts[0];
  return { pick: o.id, radio: CANNED[o.kind] || CANNED.hold, reason: `mock: ${forced ? 'forced ' + o.kind : 'first non-hold option'}` };
}

let client = null;
export class DirectorError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export async function askClaude(s) {
  const ids = s.options.map(o => o.id);
  client ??= new Anthropic();
  let r;
  try {
    r = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: renderSnapshot(s) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: buildSchema(ids) } },
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new DirectorError(401, 'auth', 'No valid credentials: set ANTHROPIC_API_KEY or run `ant auth login`.');
    if (e instanceof Anthropic.RateLimitError) throw new DirectorError(429, 'rate_limited', 'Rate limited.');
    if (e instanceof Anthropic.APIError) throw new DirectorError(502, 'api_error', `API error ${e.status ?? ''}`.trim());
    // A missing key surfaces as a plain error from the client constructor/request, not an APIError.
    throw new DirectorError(502, 'client_error', e.message);
  }
  // Haiku has no server-side refusal fallback: a refusal goes back to the game, which uses its default.
  if (r.stop_reason === 'refusal') throw new DirectorError(422, 'refusal', `Refused${r.stop_details?.category ? ' (' + r.stop_details.category + ')' : ''}.`);
  if (r.stop_reason === 'max_tokens') throw new DirectorError(502, 'truncated', 'Answer cut off at max_tokens.');
  const text = r.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let out;
  try { out = JSON.parse(text); } catch { throw new DirectorError(502, 'bad_json', 'Answer was not JSON.'); }
  if (!ids.includes(out.pick)) throw new DirectorError(502, 'bad_pick', 'Pick not in shortlist.');
  const u = r.usage || {};
  return { ...out, model: r.model, usage: { input: u.input_tokens, output: u.output_tokens, cache_read: u.cache_read_input_tokens, cache_write: u.cache_creation_input_tokens } };
}

export function checkSnapshot(s) {
  if (!s || typeof s !== 'object') return 'body is not an object';
  if (typeof s.event !== 'string') return 'event missing';
  if (!Array.isArray(s.options) || s.options.length < 1 || s.options.length > 6) return 'options must be 1..6';
  if (s.options.some(o => typeof o?.id !== 'string' || typeof o?.text !== 'string')) return 'bad option';
  if (!Array.isArray(s.npcs)) return 'npcs missing';
  return null;
}
