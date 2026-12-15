// Local test server: open http://localhost:3000 and chat with your bot (text or voice).
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { reply, transcribe, withDefaults } from './bot.js'

process.chdir(dirname(fileURLToPath(import.meta.url))) // works from any folder

// .env without a dependency
if (existsSync('.env')) for (const line of readFileSync('.env', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '') // CRLF and quotes
}
const { OPENAI_API_KEY: apiKey, CHAT_MODEL = 'gpt-5.4-nano', VOICE_MODEL = 'gpt-transcribe', PORT = 3000 } = process.env
if (!apiKey) { console.error('Missing OPENAI_API_KEY: copy .env.example to .env and put your own key'); process.exit(1) }

const card = () => JSON.parse(readFileSync('card.json', 'utf8')) // re-read each message: edit the card, no restart
const chats = new Map() // ponytail: memory only, lost on restart; add a database when it goes live

const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }

createServer(async (req, res) => {
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return res.end(readFileSync('public/index.html'))
  }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const body = Buffer.concat(chunks).toString('utf8')
  try {
    const { session = 'default', text, audio, mime } = JSON.parse(body || '{}')
    if (req.url === '/reset') { chats.delete(session); return json(res, 200, { ok: true }) }
    const history = chats.get(session) ?? []
    const heard = audio ? await transcribe({ apiKey, b64: audio, mime, model: VOICE_MODEL }) : String(text ?? '').trim()
    if (!heard) return json(res, 200, { heard: '', messages: [withDefaults(card()).didnt_hear] })
    history.push({ role: 'user', text: heard })
    const messages = await reply({ card: card(), history, apiKey, model: CHAT_MODEL })
    history.push({ role: 'assistant', text: messages.join('\n\n') })
    chats.set(session, history)
    json(res, 200, { heard, messages })
  } catch (e) {
    console.error(e)
    json(res, 500, { error: String(e.message) })
  }
}).listen(PORT, '127.0.0.1', () => // this computer only: nobody on your Wi-Fi spends your key
  console.log(`Bot ready: http://localhost:${PORT}`))
