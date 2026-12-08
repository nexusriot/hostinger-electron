'use strict';

// webURL normalises a link for shell.openExternal. Links reach the app from API
// payloads (phpMyAdmin links, WordPress login links, connect links…), so only
// http(s) is ever handed to the OS — never file:, javascript: or a custom
// scheme registered by some other application.
function webURL(value) {
  let parsed;
  try { parsed = new URL(String(value)); } catch { return null; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return parsed.href;
}

// shellQuote makes one argument safe to paste into a POSIX shell. Plain words
// stay readable; anything else is single-quoted.
function shellQuote(v) {
  const s = String(v);
  return /^[A-Za-z0-9_@%+=:,./~-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

// sshCommand builds the `ssh …` line the UI copies to the clipboard. The host
// comes from API data and the rest from the config file, so every part is
// quoted: the line is pasted into a shell, and must not be able to run more
// than ssh.
function sshCommand(o, host) {
  o = o || {};
  const parts = ['ssh'];
  if (o.identity_file) parts.push('-i', shellQuote(o.identity_file));
  if (o.port && Number(o.port) !== 22) parts.push('-p', shellQuote(Number(o.port) || 22));
  if (o.jump_host) parts.push('-J', shellQuote(o.jump_host));
  // `--` ends option parsing, so a host that starts with `-` is never read as a flag.
  parts.push('--', shellQuote(`${o.user || 'root'}@${host}`));
  return parts.join(' ');
}

module.exports = { shellQuote, sshCommand,  webURL };
