'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { webURL, sshCommand, shellQuote } = require('../src/links');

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

test('the copied ssh command cannot smuggle shell syntax', () => {
  assert.equal(sshCommand({ user: 'root', port: 22 }, '203.0.113.7'), 'ssh -- root@203.0.113.7');
  assert.equal(sshCommand({ user: 'deploy', port: 2222, identity_file: '/home/me/my keys/id', jump_host: 'bastion' }, 'box.example.com'),
    "ssh -i '/home/me/my keys/id' -p 2222 -J bastion -- deploy@box.example.com");
  assert.equal(sshCommand({}, 'x; rm -rf ~'), "ssh -- 'root@x; rm -rf ~'");
  assert.equal(sshCommand({}, '$(id)'), "ssh -- 'root@$(id)'");
  assert.equal(shellQuote("a'b"), "'a'\\''b'");
});
