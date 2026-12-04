import test from 'node:test';
import assert from 'node:assert/strict';
import { createTelegramMcpServer, getSampleTelegramSignals } from '../src/server.js';

test('getSampleTelegramSignals returns structured posts without token', () => {
  const sample = getSampleTelegramSignals(3);
  assert.equal(sample.sample, true);
  assert.equal(sample.posts.length, 3);
  assert.ok(sample.posts[0].tickers.includes('$BTC'));
});

test('createTelegramMcpServer initializes cleanly', () => {
  const srv = createTelegramMcpServer();
  assert.ok(srv);
});
