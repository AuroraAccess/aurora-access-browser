'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')

const { Privacy, registrableDomain } = require('../electron/privacy')
const { isPrivateHost } = require('../electron/inspector')
const proxyControl = require('../electron/proxy-control')
const { resolveSocks5Endpoint } = require('../electron/proxy-resolve')
const { Vault, setUserDataDir } = require('../electron/vault')

function fakeSession() {
  const ses = {
    handlers: [],
    webRequest: {
      onBeforeRequest(filter, cb) { ses.handlers.push(cb) },
    },
  }
  return ses
}

test('privacy: tracker block and strict-HTTPS apply to every attached session', () => {
  const p = new Privacy()
  const a = fakeSession()
  const b = fakeSession()
  p.attach({ isHttpsExempt: () => false, sessions: [a, b] })

  assert.equal(a.handlers.length, 1, 'default-like session has the guard')
  assert.equal(b.handlers.length, 1, 'partitioned webview session has the guard')

  for (const ses of [a, b]) {
    const handler = ses.handlers[0]
    let cancelled = null
    handler({ url: 'http://example.com/', resourceType: 'mainFrame' }, (r) => { cancelled = r.cancel })
    assert.equal(cancelled, true, 'cleartext HTTP blocked on this session')

    cancelled = null
    handler({ url: 'https://www.google-analytics.com/analytics.js', resourceType: 'script' }, (r) => { cancelled = r.cancel })
    assert.equal(cancelled, true, 'tracker subresource blocked on this session')
  }

  // Idempotent: attaching again must not stack a second listener.
  p.attachSession(a)
  assert.equal(a.handlers.length, 1)
})

test('privacy: registrableDomain returns eTLD+1, not last three labels', () => {
  assert.equal(registrableDomain('a.b.example.com'), 'example.com')
  assert.equal(registrableDomain('www.google-analytics.com'), 'google-analytics.com')
  assert.equal(registrableDomain('accounts.google.com'), 'google.com')
  assert.equal(registrableDomain('www.shop.co.uk'), 'shop.co.uk')
  assert.equal(registrableDomain('sub.example.az'), 'example.az')
  assert.equal(registrableDomain('localhost'), 'localhost')
})

test('inspector: private / loopback hosts are refused', () => {
  for (const host of ['localhost', '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.0.1',
    '169.254.1.1', '::1', '[::1]', 'fd12::1', 'fe80::1', '::ffff:127.0.0.1', 'printer.local']) {
    assert.equal(isPrivateHost(host), true, `${host} must be private`)
  }
  for (const host of ['example.com', '8.8.8.8', '1.1.1.1', '2a00:1450:4001:81b::200e']) {
    assert.equal(isPrivateHost(host), false, `${host} must be allowed`)
  }
})

test('proxy-resolve: runtime UI proxy wins and unsupported protocols fail closed', async () => {
  await proxyControl.init({ userDataPath: null, apply: async () => {} })

  const socks = await proxyControl.setProxy({
    enabled: true, protocol: 'socks5', host: '203.0.113.5', port: '1080', username: 'u', password: 'p',
  })
  assert.equal(socks.ok, true)
  let endpoint = resolveSocks5Endpoint()
  assert.equal(endpoint.host, '203.0.113.5')
  assert.equal(endpoint.port, 1080)
  assert.equal(endpoint.source, 'runtime')

  const http = await proxyControl.setProxy({
    enabled: true, protocol: 'http', host: '203.0.113.5', port: '8080',
  })
  assert.equal(http.ok, true)
  endpoint = resolveSocks5Endpoint()
  assert.ok(endpoint && endpoint.error, 'HTTP proxy must fail closed, not fall back to direct')

  await proxyControl.disable()
})

test('vault: master password minimum length, constant-time match, and 0600 file mode', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-hardening-'))
  setUserDataDir(dir)
  try {
    const vault = new Vault()
    assert.equal(vault.setup('short').ok, false, 'weak master password rejected')
    assert.equal(vault.setup('long-enough-master').ok, true)
    vault.saveLogin('https://example.com', 'alice', 'S3cret-Pa55word!')

    assert.equal(vault.matchesPassword('https://example.com', 'alice', 'S3cret-Pa55word!'), true)
    assert.equal(vault.matchesPassword('https://example.com', 'alice', 'wrong'), false)

    for (const name of ['vault.enc', 'vault-verify.enc']) {
      const mode = fs.statSync(path.join(dir, name)).mode & 0o777
      assert.equal(mode, 0o600, `${name} must be owner-only`)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('acode-vm: PURITY_VERIFY compares against the core hash manifest', () => {
  const { ACodeVM, OP } = require('../electron/acode-vm')
  const manifestPath = path.join(__dirname, '..', 'electron', 'core-hashes.json')
  assert.ok(fs.existsSync(manifestPath), 'core-hashes.json exists (run bin/hash-core.js)')
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  assert.ok(manifest['main.js'] && manifest['acode-vm.js'])

  const vm = new ACodeVM()
  const report = vm.execute('guardian.acode', Buffer.from([OP.PURITY_VERIFY, OP.HALT]))
  assert.equal(report.passed, true)
  assert.equal(report.integrity.verdict, 'PURITY_PASS')
})
