'use strict';

// Session-local record of every mutating call the app made. Kept out of
// main.js so it can be unit-tested without Electron.

const { findOperation } = require('./api-catalog');

const SECRET_KEY = /pass|token|secret|key|credential/i;
const MAX_ENTRIES = 200;

// isMutation decides whether a dispatched call belongs in the log. For a
// catalogued operation the HTTP verb is authoritative; the hand-written
// convenience methods fall back to their naming convention.
function isMutation(method) {
  const op = findOperation(method);
  if (op) return op.method !== 'GET';
  return !/^(list|get|ping|wait)/.test(String(method || ''));
}

// summarize renders a call's first argument for the log: a scalar as-is, an
// operation's parameter object as a few `name=value` pairs. Anything that looks
// like a credential is named but never valued.
function summarize(v) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'object') return String(v).slice(0, 60);
  if (Array.isArray(v)) return v.filter((x) => typeof x !== 'object').slice(0, 4).join(', ').slice(0, 90);
  return Object.entries(v)
    .filter(([, x]) => x !== undefined && x !== null && typeof x !== 'object')
    .slice(0, 4)
    .map(([k, x]) => (SECRET_KEY.test(k) ? `${k}=•••` : `${k}=${String(x).slice(0, 24)}`))
    .join(' ')
    .slice(0, 90);
}

// describeCall resolves what an IPC call actually did. The generic dispatchers
// carry the real operation in their first argument, so `request('vps…', {…})`
// is logged as that operation rather than as "request".
function describeCall(method, args) {
  const list = Array.isArray(args) ? args : [];
  if (['request', 'requestRaw', 'listAll'].includes(method) && typeof list[0] === 'string') {
    const op = findOperation(list[0]);
    return { name: op ? op.name : list[0], target: summarize(list[1]) };
  }
  return { name: method, target: summarize(list[0]) };
}

class OpsLog {
  constructor(limit = MAX_ENTRIES) { this.limit = limit; this.entries = []; }

  // record keeps mutations only; reads would drown the log in list refreshes.
  record(method, args, result, now = new Date()) {
    const { name, target } = describeCall(method, args);
    if (!isMutation(name)) return null;
    const entry = { ts: now.toISOString(), kind: name, target, result };
    this.entries.unshift(entry);
    if (this.entries.length > this.limit) this.entries.length = this.limit;
    return entry;
  }

  list() { return this.entries.slice(); }
}

module.exports = { OpsLog, isMutation, summarize, describeCall };
