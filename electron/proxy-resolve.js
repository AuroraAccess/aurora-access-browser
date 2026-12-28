/**
 * proxy-resolve.js — single source of truth for which proxy Node-side network
 * helpers (site inspector, password audit) must use.
 *
 * Precedence mirrors main.js installProxyAuth(): an ENABLED runtime proxy set
 * from the UI panel (proxy-control) wins over the launch-time config
 * (proxy-config.json / AURORA_PROXY_* env). Previously inspector.js and
 * passaudit.js only read the launch-time config, so a user who enabled a
 * proxy from the panel still leaked their real IP to HIBP and to inspected
 * sites.
 *
 * The SOCKS5 helper only speaks SOCKS5. If the effective runtime proxy is an
 * HTTP/HTTPS/SOCKS4 endpoint we FAIL CLOSED: callers get { error } and must
 * not fall back to a direct connection (that would leak the real IP).
 *
 * Deliberately free of electron imports so it stays unit-testable.
 */

const { getProxyConfig } = require('./proxy')
const proxyControl = require('./proxy-control')

function resolveProxyEndpoint() {
  let runtime = null
  try {
    runtime = proxyControl.getState()
  } catch (_) {
    runtime = null
  }
  if (runtime && runtime.enabled && runtime.host && runtime.port) {
    return {
      host: runtime.host,
      port: Number(runtime.port),
      username: runtime.username || '',
      password: runtime.password || '',
      protocol: String(runtime.protocol || 'socks5').toLowerCase(),
      source: 'runtime',
    }
  }
  const cfg = getProxyConfig()
  if (!cfg) return null
  // Launch-time configs are always applied as socks5:// in main.js.
  return {
    host: cfg.host,
    port: Number(cfg.port),
    username: cfg.username || '',
    password: cfg.password || '',
    protocol: 'socks5',
    source: 'launch',
  }
}

/**
 * Resolve the endpoint for the SOCKS5 tunnel.
 * Returns null when no proxy is configured, or { error } when a proxy is
 * configured with a protocol the SOCKS5 client cannot speak (fail closed).
 */
function resolveSocks5Endpoint() {
  const endpoint = resolveProxyEndpoint()
  if (!endpoint) return null
  if (!endpoint.host || !Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535) {
    return { error: 'Proxy endpoint is invalid — refusing to connect directly' }
  }
  if (endpoint.protocol !== 'socks5') {
    return {
      error: `Active proxy uses ${endpoint.protocol}, which the Node audit tunnel does not support; ` +
        'refusing to bypass the proxy and leak the real IP',
    }
  }
  return endpoint
}

module.exports = { resolveProxyEndpoint, resolveSocks5Endpoint }
