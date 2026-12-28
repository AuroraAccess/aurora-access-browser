#!/usr/bin/env node
/**
 * hash-core.js — regenerate electron/core-hashes.json after changing core
 * files. The A-Code PURITY_VERIFY opcode compares live SHA-256 hashes against
 * this manifest, so stale hashes surface as TAMPERED.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const electronDir = path.join(__dirname, '..', 'electron')
const files = ['main.js', 'acode-vm.js']
const manifest = {}

for (const name of files) {
  const content = fs.readFileSync(path.join(electronDir, name))
  manifest[name] = crypto.createHash('sha256').update(content).digest('hex')
}

const out = path.join(electronDir, 'core-hashes.json')
fs.writeFileSync(out, JSON.stringify(manifest, null, 2) + '\n')
console.log(`Updated ${out}`)
for (const [name, hash] of Object.entries(manifest)) {
  console.log(`  ${name}: ${hash.slice(0, 16)}…`)
}
