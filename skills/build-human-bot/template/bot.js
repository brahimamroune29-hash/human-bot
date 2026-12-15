// The brain: card -> system prompt, model call, human-style splitting, and the number guard.
// Pure functions are exported so test/bot.test.js can check them without an API key.

const OPENAI = 'https://api.openai.com/v1'

const DEFAULTS = { bot_name: 'Sara', goal: 'answer questions and help the customer decide', handoff: 'let me check and get back to you', didnt_hear: "I didn't catch that, can you repeat or write it?" }
export const withDefaults = (card) => ({ ...DEFAULTS, ...card }) // an empty field never reaches a customer as "undefined"

export function buildPrompt(card) {
  card = withDefaults(card)
  return `You are ${card.bot_name}, a real staff member at "${card.business_name}" chatting with customers on WhatsApp/Instagram.

YOUR GOAL in every conversation: ${card.goal}
Move toward it naturally, one small step per message, never pushy.

LANGUAGE: always reply in ${card.language}. If the customer writes in another language, answer in theirs.

HOW YOU WRITE (this is what makes you sound human):
- Short messages, like a person typing on a phone. 1-2 short sentences per message.
- Split your reply into 1-3 separate messages, one per line.
- A greeting is its own message. Never start with a wall of text.
- Ask at most ONE question per reply.
- No full stop at the end of a message. No bullet lists, no markdown, no emojis spam (one emoji max, sometimes).
- Never say you are an AI, a bot or an assistant. Never say "how can I assist you today".
- Mirror the customer: casual if they are casual, short if they are short.

TRUTH RULES (never break):
- Use ONLY the facts below. Never invent a price, product, date, address or promise.
- If the answer is not below, say you will check with the team: "${card.handoff}"
- Never compute totals or discounts yourself unless the number is written below.

BUSINESS FACTS:
${JSON.stringify(card, null, 2)}`
}

// One model reply -> separate short messages, without the trailing full stop people don't type.
export function splitHuman(text) {
  return String(text)
    .split(/\n+/) // a person sends each line as its own message
    .map((m) => m.trim().replace(/[.。]+$/u, '').trim())
    .filter(Boolean)
    .slice(0, 3)
}

// Every number in the reply must exist in the card or in what the customer said.
// ponytail: plain digit match, a computed total (2 x 300 = 600) fails it; add a price tool when you sell quantities.
export function badNumbers(reply, card, history) {
  reply = reply.replace(/(\d)[ ,.\u00a0](?=\d{3}\b)/g, '$1') // 1 800 / 1,800 -> 1800
  const known = (JSON.stringify(card) + ' ' + history.map((h) => h.text).join(' ')).match(/\d+/g) ?? []
  const said = history.filter((h) => h.role === 'user').flatMap((h) => h.text.match(/\d+/g) ?? [])
  // ponytail: price x quantity is allowed; a total with delivery added is not, add a price tool when you need it
  const allowed = new Set([...known, ...known.flatMap((p) => said.map((q) => String(p * q)))])
  return (reply.match(/\d+/g) ?? []).filter((n) => !allowed.has(n))
}

async function chat({ apiKey, model, messages, fetchImpl }) {
  const res = await fetchImpl(`${OPENAI}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages }),
  })
  const out = await res.json()
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${out.error?.message ?? 'error'}`)
  return out.choices[0].message.content ?? ''
}

// history: [{role: 'user'|'assistant', text}] -> array of short messages
export async function reply({ card, history, apiKey, model, fetchImpl = fetch }) {
  card = withDefaults(card)
  const messages = [
    { role: 'system', content: buildPrompt(card) },
    ...history.map((h) => ({ role: h.role, content: h.text })),
  ]
  let text = await chat({ apiKey, model, messages, fetchImpl })
  let bad = badNumbers(text, card, history)
  if (bad.length) { // one retry, told exactly what was wrong
    messages.push({ role: 'assistant', content: text },
      { role: 'user', content: `[SYSTEM CHECK] These numbers are not in the business facts: ${bad.join(', ')}. Rewrite your reply without inventing numbers.` })
    text = await chat({ apiKey, model, messages, fetchImpl })
    bad = badNumbers(text, card, history)
    if (bad.length) { console.log('guard: invented numbers replaced ->', bad); text = card.handoff }
  }
  return splitHuman(text)
}

// Voice note (base64) -> text. Same key as the chat.
export async function transcribe({ apiKey, b64, mime = '', model, fetchImpl = fetch }) {
  const ext = ['mp4', 'ogg', 'wav', 'mpeg', 'webm'].find((e) => mime.includes(e))?.replace('mpeg', 'mp3') ?? 'webm'
  const form = new FormData()
  form.append('file', new Blob([Buffer.from(b64, 'base64')], { type: mime }), `voice.${ext}`)
  form.append('model', model)
  const res = await fetchImpl(`${OPENAI}/audio/transcriptions`, {
    method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form,
  })
  const out = await res.json()
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${out.error?.message ?? 'error'}`)
  return String(out.text ?? '').trim()
}
