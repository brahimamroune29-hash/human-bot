import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitHuman, badNumbers, reply } from '../bot.js'

const card = { business_name: 'X', bot_name: 'Y', language: 'English', price: 1800, handoff: 'let me check' }

test('splits on line breaks, drops the final full stop, keeps at most 3', () => {
  assert.deepEqual(splitHuman('Hi.  \nIt costs 1800.\n\n\nWant one?\nextra\nmore'), ['Hi', 'It costs 1800', 'Want one?'])
})

test('a number from the card or the customer is fine, an invented one is not', () => {
  assert.deepEqual(badNumbers('it is 1800 for 2', card, [{ text: 'I want 2' }]), [])
  assert.deepEqual(badNumbers('it is 1500', card, []), ['1500'])
  assert.deepEqual(badNumbers('it is 1 800 or 1,800', card, []), [])
  assert.deepEqual(badNumbers('3 kg is 5400', card, [{ role: 'user', text: 'I want 3 kg' }]), [])
})

test('a card without a handoff line still never says undefined', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'only 999' } }] }) })
  const out = await reply({ card: { price: 1 }, history: [{ role: 'user', text: 'hi' }], apiKey: 'k', model: 'm', fetchImpl: fake })
  assert.ok(!out.join(' ').includes('undefined'))
})

test('an invented price twice ends in the handoff line', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'only 999' } }] }) })
  assert.deepEqual(await reply({ card, history: [{ role: 'user', text: 'price?' }], apiKey: 'k', model: 'm', fetchImpl: fake }), ['let me check'])
})
