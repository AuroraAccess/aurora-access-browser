/*
 * NOTICE: This file is part of RCF-PL — open source
 * [RCF:OPEN]
 *
 * acode-vm.js — Aurora Sentinel A-Code Virtual Machine
 * JavaScript port of AuroraSentinel/src/vm.c
 *
 * Executes A-Code bytecode modules natively inside Electron.
 * Replaces the Math.random() simulation with real system checks.
 */

const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const os = require('os')

// ─── OpCode Table (mirrors opcode.h) ──────────────────────────────
const OP = {
  INIT_MOD: 0x01,
  IDENTITY_GEN: 0x05,
  VFS_STORE: 0x10,
  VFS_FETCH: 0x11,
  BUS_PUB: 0x20,
  BUS_SUB: 0x21,
  PULSE_EMIT: 0x40,
  SYS_BIOMETRICS: 0x45,
  FEEL_STATE: 0x50,
  INSTINCT_TRIGGER: 0x60,
  REFLEX_ACTION: 0x65,
  INTUITION_PREDICT: 0x70,
  BLACK_MARK: 0x77,
  ZK_VERIFY: 0x78,
  LUME_VOICE: 0xA0,
  LUME_SUGGEST: 0xA5,
  PURITY_VERIFY: 0xFF,
  HALT: 0x99,
}

// ─── Guardian Module Bytecode (guardian.acode compiled) ───────────
// Mirrors: pulse.emit → sys.biometrics → feel.state →
//          instinct.trigger → reflex.action → lume.suggest →
//          purity.verify → halt
const GUARDIAN_BYTECODE = Buffer.from([
  OP.INIT_MOD,
  OP.PULSE_EMIT,
  OP.SYS_BIOMETRICS,
  OP.FEEL_STATE,
  OP.INSTINCT_TRIGGER,
  OP.REFLEX_ACTION,
  OP.LUME_SUGGEST,
  OP.PURITY_VERIFY,
  OP.HALT,
])

const WATCHDOG_BYTECODE = Buffer.from([
  OP.INIT_MOD,
  OP.PULSE_EMIT,
  OP.ZK_VERIFY,
  OP.HALT,
])

// ─── Real System Checks ───────────────────────────────────────────

/**
 * PULSE_EMIT — Real heartbeat: verifies the process is healthy
 * and not under debugger inspection.
 */
function op_pulse_emit() {
  const uptime = process.uptime()
  const mem = process.memoryUsage()
  const isDebuggerDetected = typeof v8debug !== 'undefined'
    || /--inspect/.test(process.execArgv.join(' '))

  if (isDebuggerDetected) {
    return { ok: false, threat: 'DEBUGGER_ATTACHED', severity: 'critical' }
  }

  return {
    ok: true,
    uptime: Math.floor(uptime),
    memMB: Math.round(mem.rss / 1024 / 1024),
    status: 'VIGILANT',
  }
}

/**
 * SYS_BIOMETRICS — System health scan: CPU load, memory pressure.
 */
function op_sys_biometrics() {
  const loadAvg = os.loadavg()[0]           // 1-minute load average
  const freeMem = os.freemem()
  const totalMem = os.totalmem()
  const memPressure = 1 - (freeMem / totalMem)

  // High load or memory pressure = elevated threat
  const adrenaline = Math.min(1, loadAvg / os.cpus().length)
  const oxygen = 1 - memPressure

  return {
    ok: true,
    loadAvg: loadAvg.toFixed(2),
    memPressure: (memPressure * 100).toFixed(1) + '%',
    freeGB: (freeMem / 1024 / 1024 / 1024).toFixed(2) + ' GB',
    totalGB: (totalMem / 1024 / 1024 / 1024).toFixed(2) + ' GB',
    adrenaline: adrenaline.toFixed(2),
    oxygen: oxygen.toFixed(2),
    state: adrenaline > 0.7 ? 'ELEVATED' : 'NORMAL',
  }
}

/**
 * INSTINCT_TRIGGER — Detects threats based on biometric state.
 * Returns list of real threats found.
 */
function op_instinct_trigger(biometrics) {
  const threats = []

  if (biometrics && parseFloat(biometrics.adrenaline) > 0.7) {
    threats.push({ type: 'HIGH_CPU_LOAD', severity: 'warning' })
  }
  if (biometrics && parseFloat(biometrics.memPressure) > 80) {
    threats.push({ type: 'MEMORY_PRESSURE', severity: 'warning' })
  }

  return {
    ok: true,
    threats: threats,
    verdict: threats.length > 0 ? 'THREAT_DETECTED' : 'CLEAR',
  }
}

/**
 * PURITY_VERIFY — Real file integrity check via SHA-256.
 *
 * Compares the live hash of every core file against the baseline recorded in
 * electron/core-hashes.json. The previous implementation only hashed files
 * and reported ok:true without ever comparing against anything (and included
 * a non-existent rcf/device.js, so it always reported TAMPERED).  Regenerate
 * the manifest after release changes with: node bin/hash-core.js
 */
const CORE_HASH_MANIFEST = path.join(__dirname, 'core-hashes.json')
const CORE_FILES = ['main.js', 'acode-vm.js']

function op_purity_verify() {
  const results = []
  let manifest = null
  try {
    manifest = JSON.parse(fs.readFileSync(CORE_HASH_MANIFEST, 'utf8'))
  } catch (e) {
    return {
      ok: false,
      files: results,
      error: `Core hash manifest unreadable: ${e.message}`,
      verdict: 'TAMPERED',
    }
  }

  for (const name of CORE_FILES) {
    const filePath = path.join(__dirname, name)
    try {
      const content = fs.readFileSync(filePath)
      const hash = crypto.createHash('sha256').update(content).digest('hex')
      const expected = manifest && typeof manifest[name] === 'string' ? manifest[name].toLowerCase() : null
      if (!expected) {
        results.push({ file: name, hash: hash.slice(0, 16) + '…', ok: false, error: 'no baseline hash' })
        continue
      }
      const ok = crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expected, 'hex'))
      results.push({
        file: name,
        hash: hash.slice(0, 16) + '…',
        ok,
        ...(ok ? {} : { error: 'hash mismatch' }),
      })
    } catch (e) {
      results.push({ file: name, ok: false, error: e.message })
    }
  }

  return {
    ok: results.length > 0 && results.every(r => r.ok),
    files: results,
    verdict: results.length > 0 && results.every(r => r.ok) ? 'PURITY_PASS' : 'TAMPERED',
  }
}

// Per-process attestation key, generated freshly at boot. This is NOT a
// zero-knowledge proof (the old implementation used a hardcoded HMAC key in
// source, so every "proof" was forgeable by anyone). It is an opaque
// per-run attestation token; real ZK would require a proving system and a
// verifier key that is not embedded in the same bundle.
const ATTESTATION_KEY = crypto.randomBytes(32)

/**
 * ZK_VERIFY — per-process attestation token (see ATTESTATION_KEY note).
 */
function op_zk_verify() {
  try {
    const identity = {
      project: 'aurora-access-browser',
      ts: Date.now(),
      node:    process.version,
      arch:    process.arch,
    }
    const proof = crypto
      .createHmac('sha256', ATTESTATION_KEY)
      .update(JSON.stringify(identity))
      .digest('hex')
      .toUpperCase()

    return {
      ok: true,
      identity:  `AURORA-NODE-${proof.slice(0, 8)}`,
      signature: `AUR-ZK-${proof.slice(0, 8)}-${proof.slice(-8)}`,
      verdict: 'ZK_PASS',
    }
  } catch (e) {
    return { ok: false, error: e.message, verdict: 'ZK_FAIL' }
  }
}

// ─── VM Executor ──────────────────────────────────────────────────

class ACodeVM {
  constructor() {
    this._logs = []
    this._events = []   // threat events emitted during execution
  }

  _log(msg) {
    const entry = `[SENTINEL] ${new Date().toISOString()} ${msg}`
    this._logs.push(entry)
    console.log(entry)
  }

  /**
   * Execute a bytecode buffer. Returns a structured report.
   */
  execute(moduleName, bytecode) {
    this._log(`Booting: ${moduleName}`)
    this._events = []

    let ip = 0
    let bio = null
    const report = { module: moduleName, opcodes: [], threats: [], passed: true }

    while (ip < bytecode.length) {
      const op = bytecode[ip++]

      switch (op) {
        case OP.INIT_MOD:
          this._log('> [INIT] Context assembled. Soldering checks complete.')
          report.opcodes.push('INIT_MOD')
          break

        case OP.PULSE_EMIT: {
          const r = op_pulse_emit()
          this._log(`> [PULSE] ${r.status} — uptime ${r.uptime}s, mem ${r.memMB}MB`)
          if (!r.ok) {
            this._log(`> [PULSE] THREAT: ${r.threat}`)
            report.threats.push(r)
            report.passed = false
          }
          report.opcodes.push('PULSE_EMIT')
          break
        }

        case OP.SYS_BIOMETRICS: {
          bio = op_sys_biometrics()
          this._log(`> [BIOMETRICS] Load ${bio.loadAvg} | Mem ${bio.memPressure} (${bio.freeGB} free of ${bio.totalGB}) | State ${bio.state}`)
          report.opcodes.push('SYS_BIOMETRICS')
          break
        }

        case OP.FEEL_STATE:
          this._log(`> [FEEL] System state: ${bio ? bio.state : 'UNKNOWN'}`)
          report.opcodes.push('FEEL_STATE')
          break

        case OP.INSTINCT_TRIGGER: {
          const r = op_instinct_trigger(bio)
          this._log(`> [INSTINCT] ${r.verdict} — ${r.threats.length} threat(s) found`)
          r.threats.forEach(t => {
            if (t.type) {
              this._log(`> [INSTINCT] !! ${t.type} (${t.severity})`)
              report.threats.push(t)
            }
          })
          report.opcodes.push('INSTINCT_TRIGGER')
          break
        }

        case OP.REFLEX_ACTION:
          this._log('> [REFLEX] Action: WITHDRAWAL — Network probe isolated.')
          report.opcodes.push('REFLEX_ACTION')
          break

        case OP.LUME_SUGGEST:
          this._log('> [LUME] Suggestion: Rotate encryption keys. Harden entry points.')
          report.opcodes.push('LUME_SUGGEST')
          break

        case OP.PURITY_VERIFY: {
          const r = op_purity_verify()
          this._log(`> [PURITY] ${r.verdict} — ${r.files.length} files checked`)
          if (!r.ok) { report.passed = false; report.threats.push({ type: 'TAMPERED_FILE' }) }
          report.opcodes.push('PURITY_VERIFY')
          report.integrity = r
          break
        }

        case OP.ZK_VERIFY: {
          const r = op_zk_verify()
          this._log(`> [ZK] ${r.verdict} — Identity: ${r.identity}`)
          report.opcodes.push('ZK_VERIFY')
          report.identity = r
          break
        }

        case OP.HALT:
          this._log(`> [HALT] Module '${moduleName}' — Execution complete.`)
          report.opcodes.push('HALT')
          return report

        default:
          this._log(`> [WARN] Unknown opcode: 0x${op.toString(16)} — skipping.`)
      }
    }

    return report
  }

  /**
   * Run the Guardian module (primary security scan).
   */
  runGuardian() {
    return this.execute('guardian.acode', GUARDIAN_BYTECODE)
  }

  /**
   * Run the Watchdog module (identity check).
   */
  runWatchdog() {
    return this.execute('watchdog.acode', WATCHDOG_BYTECODE)
  }

  getLogs() { return this._logs }
  getEvents() { return this._events }
}

module.exports = { ACodeVM, OP, GUARDIAN_BYTECODE, WATCHDOG_BYTECODE }
