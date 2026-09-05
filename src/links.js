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

module.exports = { webURL };
