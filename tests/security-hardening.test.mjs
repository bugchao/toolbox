import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeDnsName } from '../packages/service-core/src/dns-command.js'
import { isPublicAddress, resolvePublicUrl } from '../packages/service-core/src/public-url.js'
import { readGateConfig, checkGate } from '../tools/tool-remote-shell/server/gate.js'
import { classifyDnssecAnswer } from '../tools/tool-security-dnssec-verify/server/dnssec-verify-service.js'
import { createAsyncCache } from '../services/content-service/src/async-cache.js'

test('DNS names are normalized and shell syntax is rejected', () => {
  assert.equal(normalizeDnsName('Example.COM.'), 'example.com')
  assert.equal(normalizeDnsName('例子.中国'), 'xn--fsqu00a.xn--fiqs8s')
  for (const input of [null, '-option', 'example.com;bad', 'a b', 'a/b', 'a..b', 'a'.repeat(64)]) {
    assert.throws(() => normalizeDnsName(input))
  }
})

test('private, special and mapped addresses are denied', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '100.64.0.1',
    '::1', 'fc00::1', '::ffff:127.0.0.1', '2001:db8::1', '2002:7f00:1::']) {
    assert.equal(isPublicAddress(ip), false, ip)
  }
  assert.equal(isPublicAddress('8.8.8.8'), true)
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true)
  for (const url of ['http://127.1', 'http://[::1]', 'file:///tmp/test', 'https://user@example.com']) {
    await assert.rejects(resolvePublicUrl(url))
  }
  await assert.rejects(resolvePublicUrl('https://example.com', async () => [
    { address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 },
  ]))
  const result = await resolvePublicUrl('https://example.com', async () => [{ address: '8.8.8.8', family: 4 }])
  assert.equal(result.address, '8.8.8.8')
})

test('remote shell requires a configured and matching token', () => {
  assert.equal(checkGate(readGateConfig({}), '').ok, false)
  assert.equal(checkGate(readGateConfig({ REMOTE_SHELL_TOKEN: '  ' }), '  ').ok, false)
  const config = readGateConfig({ REMOTE_SHELL_TOKEN: 'secret' })
  assert.equal(checkGate(config, 'wrong').ok, false)
  assert.equal(checkGate(config, 'secret').ok, true)
})

test('DNSSEC requires a successful answer and the resolver AD flag', () => {
  const stdout = ';; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 1\n;; flags: qr rd ra ad;\nexample.com. 60 IN A 8.8.8.8\n'
  assert.equal(classifyDnssecAnswer({ stdout }), 'secure')
  assert.equal(classifyDnssecAnswer({ stdout: stdout.replace(' ad;', ';') }), 'indeterminate')
  assert.equal(classifyDnssecAnswer({ stdout: stdout.replace('NOERROR', 'SERVFAIL') }), 'indeterminate')
  assert.equal(classifyDnssecAnswer({ stdout, err: new Error('timeout') }), 'indeterminate')
})

test('cache coalesces requests, expires and retries failures', async () => {
  let now = 100, calls = 0, fail = false
  const get = createAsyncCache(async () => {
    calls++
    if (fail) throw new Error('failed')
    return calls
  }, 10, () => now)
  assert.deepEqual(await Promise.all([get(), get()]), [1, 1])
  assert.equal(await get(), 1)
  now = 111
  fail = true
  await assert.rejects(get())
  fail = false
  assert.equal(await get(), 3)
})
