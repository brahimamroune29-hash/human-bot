// npm run eval: every question in eval/questions.json is a fresh conversation.
// A case passes when the reply has every "must" word, no "must_not" word, and sounds human.
import { readFileSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { reply } from '../bot.js'

process.chdir(dirname(dirname(fileURLToPath(import.meta.url))))

if (existsSync('.env')) for (const line of readFileSync('.env', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '') // CRLF and quotes
}
const { OPENAI_API_KEY: apiKey, CHAT_MODEL = 'gpt-5.4-nano' } = process.env
if (!apiKey) { console.error('Missing OPENAI_API_KEY in .env'); process.exit(1) }

const card = JSON.parse(readFileSync('card.json', 'utf8'))
const cases = JSON.parse(readFileSync('eval/questions.json', 'utf8'))

// What a human never does in a chat
export function styleProblems(messages) {
  const p = []
  if (messages.some((m) => m.length > 220)) p.push('message too long')
  if ((messages.join(' ').match(/[?؟]/g) ?? []).length > 1) p.push('more than one question')
  if (messages.some((m) => /(^|\n)\s*([-*•]|\d+\.)\s/.test(m))) p.push('list')
  if (/\b(AI|bot|assistant)\b|ذكاء اصطناعي|مساعد افتراضي|(?<!\p{L})بوت(?!\p{L})/iu.test(messages.join(' '))) p.push('says it is a bot')
  return p
}

let pass = 0
for (const c of cases) {
  const messages = await reply({ card, history: [{ role: 'user', text: c.q }], apiKey, model: CHAT_MODEL })
  const all = messages.join(' ')
  const problems = [
    ...(c.must ?? []).filter((w) => !all.includes(w)).map((w) => `missing "${w}"`),
    ...(c.must_not ?? []).filter((w) => all.includes(w)).map((w) => `has "${w}"`),
    ...styleProblems(messages),
  ]
  if (!problems.length) pass++
  console.log(`${problems.length ? '✗' : '✓'} ${c.q}\n   ${messages.join(' | ')}${problems.length ? `\n   -> ${problems.join(', ')}` : ''}`)
}
console.log(`\nScore: ${pass} / ${cases.length}`)
