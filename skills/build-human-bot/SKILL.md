---
name: build-human-bot
description: Build a customer-chat bot that talks exactly like a human employee (short split messages, one question at a time, understands voice notes), grounded only in the business's own facts, then test it in the browser and improve it by score. Use when the user wants to build, test, or improve a chatbot for a business (shop, clinic, restaurant, academy, any niche), or says "make me a bot", "بوت", "chatbot".
---

# Build a human-like bot

`template/` sits next to this SKILL.md (the skill's base directory). It is a working bot with zero dependencies (Node 20+): a browser chat page with text and voice, one OpenAI key, a fictional sweets shop as the example. Copy it, then make it the user's.

Talk to the user in their language. Ask at most 3 questions per round, each with a suggested default.

## Steps
Each step ends when its output exists. Do not skip ahead.

1. **Copy.** Check `node -v` is 20 or higher (else send the user to nodejs.org). Copy with `cp -R <skill base dir>/template/. <new folder named after the business>/` (dotfiles included), `cd` into it, run `npm test`: it must be green before anything else.
2. **Key.** Run `cp .env.example .env` yourself, then ask the user to open `.env` and paste **their own** OpenAI key (platform.openai.com → API keys). The account needs prepaid credit, or every message fails with error 429. Never ask them to paste the key in the chat, never print it.
3. **Card.** `card.json` is the bot's only source of truth. Interview the user to fill it: business name, the bot's goal (sell, book, collect orders, answer; what counts as a win), the bot's human name, language/dialect (default in the template: Algerian Darja; any language works), location, hours, products or services with exact prices, delivery or booking rules, the 5-10 questions customers really ask, and the handoff line said when the answer is unknown. Always fill `bot_name`, `goal`, `handoff` and `didnt_hear` (suggest a default for each). Every other field they cannot answer stays out: an empty fact is better than an invented one. Add fields freely (the whole card goes into the prompt).
4. **Run.** Start `npm start` in the background (it never exits), then open http://localhost:3000. Port taken → add `PORT=3001` to `.env`. Voice works on localhost only (the browser blocks the mic elsewhere without HTTPS). Tell the user to chat like a real customer: greet, ask prices, send a voice note, ask something not in the card.
5. **Score.** Replace `eval/questions.json` with 10-20 real questions from the user's customers. Each case: `q`, plus `must` (words the reply must contain, e.g. the exact price) and/or `must_not`. Questions whose answer is not in the card must expect the handoff line. Run `npm run eval` and write down the score "X / Y".
6. **Improve by score.** Fix the biggest failing group first:
   - Wrong or missing fact → fix `card.json`.
   - Style (too long, lists, two questions) → tighten the HOW YOU WRITE rules in `bot.js` `buildPrompt`.
   - The same mistake keeps coming back → move it from the prompt into code (a guard like `badNumbers`), with a failing test in `test/bot.test.js` first.
   - The goal is orders or bookings → add eval cases with a quantity and a date. The guard allows price × quantity; a total with delivery added needs a price tool in code.
   Re-run `npm run eval` after each change. Keep a change only if the score went up or stayed equal; run it 2-3 times when the model is unstable.
7. **Review.** Before calling it done, start the `human-bot:bot-reviewer` agent on the folder. Fix what it finds, re-run the eval, report the final score.

## Rules
- The bot never invents a price, date, address or promise. Anything not in the card → the handoff line.
- Human style: 1-3 short messages, greeting alone, one question max, no trailing full stop, no lists, never says it is an AI.
- Secrets live in `.env` only, never in code, the card, the chat, or git.
- The browser page is the test channel. Connecting WhatsApp/Instagram is a later step: do it only after the eval score is good, with test numbers first.
- `CHAT_MODEL` / `VOICE_MODEL` in `.env` switch models without touching code.
