# ✦ Aurora Access Browser

[![Silicon-Validated](https://img.shields.io/badge/Sentinel-Silicon--Validated-00d1ff?style=flat-square&logo=cpu-sharp)](https://github.com/AuroraAccess/aurora-access-browser)
[![Environment](https://img.shields.io/badge/Environment-Hardened-2ecc71?style=flat-square)](https://github.com/AuroraAccess/aurora-access-browser)
[![Protocol](https://img.shields.io/badge/Protocol-RCF--PL%202.1.8-9b59b6?style=flat-square)](https://github.com/AuroraAccess/aurora-access-browser)

**Aurora Access Browser** is a specialized, security-hardened gateway built for professional environments that require native integration with **RCF (Restricted Correlation Framework)** hardware bridges. It combines extreme minimalist aesthetics with deep-level sentinel monitoring.

RCF-PL is **open source and free** — no license keys required.

---

## 📥 Download & Install

The official releases for **macOS (Silicon/Intel)** and **Windows (x64/Portable)** are available directly on our GitHub Releases page. 

> [!TIP]
> **[Go to Latest Releases](https://github.com/AuroraAccess/aurora-access-browser/releases)**
> 
> *Choose the `.dmg` (for Mac) or `.exe`/`Portable` (for Windows) to get started immediately.*


---

## 🛠️ macOS Troubleshooting (Damaged File)

If you see a message saying **"Aurora Access Browser is damaged and can't be opened"**, this is a known macOS Gatekeeper behavior for apps from sources other than the App Store.

![macOS Damaged Error](public/is_damaged.png)

To fix this, open your **Terminal** and run:

```bash
sudo xattr -cr /Applications/Aurora\ Access\ Browser.app
```

*After running this command, you will be able to open the application normally.*

---

## ⚡ Core Features

### 🛡️ Real Security, Real Data
Everything shown in the UI is measured, not simulated.
- **Strict HTTPS**: Cleartext HTTP is blocked and TLS certificate errors fail hard — no bypass.
- **Security Center**: Live CPU/RAM telemetry, vault status and active protection layers (all real data from the OS).
- **Tracker Blocking**: Known tracking/ad domains (Disconnect-style list) are actually cancelled via `webRequest` on every browsing session/partition (not only the UI window), with per-domain counters.
- **Permission Gate**: Geolocation, camera, microphone, notifications and other sensitive permissions are denied for external sites.
- **Sandboxed**: Renderer sandbox enabled, context isolation on, hardened `will-attach-webview`.

### 📊 Traffic Monitor
See what really leaves your machine: per-site request counts, top-blocked trackers and a live feed of recently blocked requests — all from real traffic this session.

### 🔍 Site Inspector
Real security audit of any site: live TLS certificate (issuer, validity, SANs, handshake time) fetched from an actual TLS handshake, plus HTTP security headers scoring (CSP, HSTS, X-Frame-Options, ...) with an A–F grade.

### 🔑 Password Audit
Vault-wide password analysis: strength estimation (entropy-based), duplicate detection and real breach checks via Have I Been Pwned using **k-anonymity** — only the first 5 characters of the SHA-1 hash are ever sent; passwords never leave your machine.

### 🔐 Cryptographic Vault
AES-256-GCM encrypted password storage with PBKDF2 key derivation, unlock/lock lifecycle and login capture/autofill.

> **Translation privacy:** inline selection translation sends the selected text to a public translation provider (Google's keyless `gtx` endpoint, MyMemory, or a Lingva instance) from an isolated RAM-only session. The visited site's scripts never see the request, but the selected text does leave the machine.

### 🌌 Immersive UI Concept
- **Stealth Design**: Minimalist, edge-to-edge layout with glass-morphism effects.
- **Smart Tabs**: Unified support for both advanced internal security tools and standard web targets.
- **Stealth Tabs**: Smooth integration of window controls and toolbars without visual clutter.

---

### 🕵️ Network Isolation & Identity
- **SOCKS5/HTTP proxy**: launch-time config or runtime switching from the UI panel, per-session `clearAuthCache()` on every switch.
- **Leak protection**: WebRTC `disable_non_proxied_udp` policy on every session, remote DNS through SOCKS5, updater traffic forced through the tunnel.
- **Canonical identity**: no Electron tokens in the UA; UA ↔ `Sec-CH-UA` ↔ `navigator.userAgentData` kept byte-for-byte in sync (see `electron/identity.js`, unit-tested).
- **Self-check**: `npm run verify:proxy` proves the tunnel; `npm test` guards auth-cache and fingerprint consistency.

---

## 🏗️ Architecture
- **Engine**: Electron + React + Vite.
- **Internal tools**: served as `panel://` tabs (client-side routing, no fake protocols).
- **Languages**: RU / EN.


---

## ⚖️ License
Copyright © 2026 **Aurora Access**. All rights reserved.
Specialized browser for use in the protected Aurora Access environment.
