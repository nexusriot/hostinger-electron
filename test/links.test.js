'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { webURL } = require('../src/links');

test('web links pass through, normalised', () => {
  assert.equal(webURL('https://hpanel.hostinger.com/profile/api'), 'https://hpanel.hostinger.com/profile/api');
  assert.equal(webURL('http://example.com'), 'http://example.com/');
});

test('anything that is not http(s) is refused', () => {
  for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,<script>x</script>',
    'ms-msdt:/id', 'vscode://x', 'not a url', '', null, undefined, 42, {}]) {
    assert.equal(webURL(bad), null, 'should refuse ' + String(bad));
  }
});
