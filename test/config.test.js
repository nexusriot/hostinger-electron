'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ConfigStore, DEFAULT_BASE, checkBaseURL } = require('../src/config');

// newStore points a ConfigStore at a throwaway file, away from the real config.
function newStore(initial) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hostinger-electron-test-'));
  const file = path.join(dir, 'config.json');
  if (initial !== undefined) fs.writeFileSync(file, JSON.stringify(initial), { mode: 0o644 });
  const saved = { HOSTINGER_CONFIG: process.env.HOSTINGER_CONFIG, HOSTINGER_TOKEN: process.env.HOSTINGER_TOKEN, HOSTINGER_API_BASE_URL: process.env.HOSTINGER_API_BASE_URL };
  process.env.HOSTINGER_CONFIG = file;
  delete process.env.HOSTINGER_TOKEN;
  delete process.env.HOSTINGER_API_BASE_URL;
  const store = new ConfigStore(dir);
  const restore = () => {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { store, file, restore };
}

test('the API base URL must be https, or http on localhost', () => {
  assert.equal(checkBaseURL('https://developers.hostinger.com/'), 'https://developers.hostinger.com');
  assert.equal(checkBaseURL('http://localhost:8080'), 'http://localhost:8080');
  assert.equal(checkBaseURL(''), DEFAULT_BASE);
  for (const bad of ['http://example.com', 'ftp://example.com', 'javascript:alert(1)', 'not a url', 'https://user:pw@example.com']) {
    assert.throws(() => checkBaseURL(bad), /base URL/, 'should refuse ' + bad);
  }
});

test('saving refuses a base URL that would leak the token, and keeps the old config', () => {
  const { store, restore } = newStore({ api: { token: 't0', base_url: DEFAULT_BASE } });
  try {
    assert.throws(() => store.save({ api: { base_url: 'http://attacker.example' } }), /https/);
    assert.equal(store.baseURL, DEFAULT_BASE, 'a rejected save changes nothing');
    store.save({ api: { token: 't1' } });
    assert.equal(store.token, 't1');
  } finally { restore(); }
});

test('the config file is private even if it already existed world-readable', { skip: process.platform === 'win32' }, () => {
  const { store, file, restore } = newStore({ api: { token: 't0' } });
  try {
    store.save({ ssh: { user: 'deploy' } });
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  } finally { restore(); }
});

test('config keys cannot reach the prototype chain', () => {
  const { store, restore } = newStore();
  try {
    store.save(JSON.parse('{"__proto__": {"polluted": true}, "ui": {"__proto__": {"polluted": true}}}'));
    assert.equal({}.polluted, undefined);
    assert.equal(store.data.polluted, undefined);
  } finally { restore(); }
});
