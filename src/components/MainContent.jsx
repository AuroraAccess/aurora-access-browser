/* 
 * NOTICE: RCF-PL — open source
 * [RCF:OPEN]
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';
import './MainContent.css';
import { i18n } from '../i18n';
import { CONFIG, DEFAULT_PARTITION, partitionForUrl } from '../config.js';
import { SecurityCenterPanel, TrafficPanel, InspectorPanel, PassAuditPanel } from './panels.jsx';
import ProxyPanel from './ProxyPanel.jsx';

const WELCOME_URL = '__welcome__';

// ─── Welcome Page ─────────────────────────────────────────────────
const DEFAULT_SHORTCUTS = [
  { label: 'Security Center', url: 'panel://security', type: 'bolt' },
  { label: 'Traffic Monitor', url: 'panel://traffic', type: 'zap' },
  { label: 'P2P Exchange', url: CONFIG.SUPPORT_BOT, type: 'repeat' },
  { label: 'GitHub', url: 'https://github.com', type: 'github' },
  { label: 'Telegram', url: CONFIG.TELEGRAM_CHANNEL, type: 'send' }
];

// TZ: shortcut icons show the REAL site favicon, never a generated letter.
// Pipeline: Google's public s2 favicon CDN (64×64) → on error DuckDuckGo's
// static ip3 CDN → on a second error a minimal Lucide globe. Static image
// CDNs only — no tracking scripts, just plain <img> fetches.
// URL sanitization on top: users type "youtube.com", "://google.com",
// "https://youtube.com" — everything collapses to a bare hostname.
function getCleanDomain(url) {
  try {
    // No scheme → assume https so URL() can parse it.
    const secureUrl = url.startsWith('http') ? url : `https://${url}`;
    return new URL(secureUrl).hostname.replace(/^www\./, '');
  } catch (e) {
    // Not parseable as a domain (панель://, garbage) — no favicon possible.
    return null;
  }
}

function ShortcutIcon({ type, label, url }) {
  // 0 = s2 CDN, 1 = DuckDuckGo CDN, 2+ = globe fallback.
  const [iconError, setIconError] = useState(0);
  const props = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", style: { width: 22, height: 22 } };

  // Inline Lucide icons (default tiles) are real symbols, not letter stubs —
  // they stay untouched. Everything else with a URL goes through the
  // real-favicon pipeline.
  const systemTypes = new Set(['bolt', 'zap', 'repeat', 'github', 'send']);
  const domain = !systemTypes.has(type) && url ? getCleanDomain(url) : null;

  // Edited URL on an existing slate → restart the pipeline cleanly.
  useEffect(() => { setIconError(0); }, [url]);

  if (domain && iconError < 2) {
    const src = iconError === 0
      ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64`
      : `https://icons.duckduckgo.com/ip3/${domain}.ico`;
    return (
      <img
        key={src}
        src={src}
        alt={label || domain}
        className="quick-link-img"
        loading="lazy"
        onError={() => setIconError((s) => s + 1)}
      />
    );
  }

  switch (type) {
    case 'bolt': return <svg {...props}><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" /></svg>;
    case 'zap': return <svg {...props}><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.364-7.364l-1.414 1.414M6.05 17.95l-1.414 1.414m0-14.141l1.414 1.414m11.314 11.314l1.414 1.414M12 8a4 4 0 100 8 4 4 0 000-8z" /></svg>;
    case 'repeat': return <svg {...props}><path d="M17 2.1a9 9 0 0 1 0 13.9M13 11.6l-3-3-3 3M10 8.6v9M3 21h18" /></svg>;
    case 'github': return <svg {...props}><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22" /></svg>;
    case 'send': return <svg {...props}><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>;
    // Globe fallback: no valid domain, or both CDNs failed (offline / no
    // icon). Renders the same minimal Lucide globe the tabs use — no letters.
    default: return (
      <div className="quick-link-globe">
        <svg {...props}><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
      </div>
    );
  }
}

function WelcomePage({ onNavigate, language }) {
  const t = i18n[language].welcome;
  const [shortcuts, setShortcuts] = useState(() => {
    const saved = localStorage.getItem('aurora-shortcuts');
    if (!saved) return DEFAULT_SHORTCUTS;
    try {
      // Drop shortcuts pointing to removed internal schemes
      const list = JSON.parse(saved).filter(s => !/^rcf:\/\/|^aurora:\/\//.test(s.url));
      return list.length ? list : DEFAULT_SHORTCUTS;
    } catch {
      return DEFAULT_SHORTCUTS;
    }
  });
  const [showAdd, setShowAdd] = useState(false);
  const [newShortcut, setNewShortcut] = useState({ label: '', url: '' });

  const saveShortcuts = (list) => {
    setShortcuts(list);
    localStorage.setItem('aurora-shortcuts', JSON.stringify(list));
  };

  const addShortcut = (e) => {
    e.preventDefault();
    if (!newShortcut.label || !newShortcut.url) return;
    let url = newShortcut.url;
    if (!url.includes('://')) url = 'https://' + url;
    
    // Determine icon type: if it's an external URL, use favicon
    const type = url.startsWith('http') ? 'favicon' : 'globe';
    
    const newList = [...shortcuts, { ...newShortcut, url, type }];
    saveShortcuts(newList);
    setNewShortcut({ label: '', url: '' });
    setShowAdd(false);
  };

  const deleteShortcut = (idx, e) => {
    e.stopPropagation();
    const newList = shortcuts.filter((_, i) => i !== idx);
    saveShortcuts(newList);
  };

  return (
    <div className="welcome-page">
      <div className="welcome-glow" />
      <div className="welcome-content">
        <div className="welcome-logo">
          <img src="./logo.png" alt="Aurora" style={{ filter: 'drop-shadow(0 0 24px var(--aurora-primary-glow))' }} />
        </div>
        <h1 className="welcome-title">{t.title}</h1>
        <p className="welcome-subtitle">{t.subtitle}</p>

        <div className="welcome-search">
          <span className="welcome-search-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            type="text"
            placeholder={t.search_placeholder}
            className="welcome-search-input"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.value.trim()) {
                const q = e.target.value.trim();
                if (q.startsWith('panel://')) { onNavigate(q); return; }
                onNavigate(q.includes('.') ? `https://${q}` : `${CONFIG.DEFAULT_SEARCH_ENGINE}${encodeURIComponent(q)}`);
              }
            }}
          />
        </div>

        <div className="quick-links">
          {shortcuts.map((link, i) => (
            <button key={i} className="quick-link" onClick={() => onNavigate(link.url)}>
              <span className="quick-link-delete" onClick={(e) => deleteShortcut(i, e)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ width: 10, height: 10 }}>
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </span>
              <span className="quick-link-icon"><ShortcutIcon type={link.type} label={link.label} url={link.url} /></span>
              <span className="quick-link-label">{link.label}</span>
            </button>
          ))}
          <button className="quick-link add-link" onClick={() => setShowAdd(true)}>
            <span className="quick-link-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 24, height: 24 }}>
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </span>
            <span className="quick-link-label">{t.add_shortcut || 'Add'}</span>
          </button>
        </div>

        {showAdd && (
          <div className="shortcut-modal-overlay" onClick={() => setShowAdd(false)}>
            <div className="shortcut-modal glass" onClick={e => e.stopPropagation()}>
              <h3>{t.add_shortcut_title || 'New Shortcut'}</h3>
              <form onSubmit={addShortcut}>
                <input 
                  type="text" 
                  placeholder={t.name_placeholder || 'Site Name'} 
                  value={newShortcut.label}
                  onChange={e => setNewShortcut({...newShortcut, label: e.target.value})}
                  autoFocus
                />
                <input 
                  type="text" 
                  placeholder={t.url_placeholder || 'URL (e.g. google.com)'} 
                  value={newShortcut.url}
                  onChange={e => setNewShortcut({...newShortcut, url: e.target.value})}
                />
                <div className="modal-actions">
                  <button type="button" className="btn-secondary" onClick={() => setShowAdd(false)}>{t.cancel || 'Cancel'}</button>
                  <button type="submit" className="btn-primary">{t.add || 'Add'}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        <div className="welcome-stats">
          <div className="stat-item">
            <span className="stat-value" style={{ color: 'var(--aurora-green)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ width: 10, height: 10, marginRight: 4 }}>
                <circle cx="12" cy="12" r="10" fill="currentColor" />
              </svg>
            </span>
            <span>{t.network_active}</span>
          </div>
          <div className="stat-item">
            <span className="stat-value" style={{ color: 'var(--aurora-primary)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 12, height: 12, marginRight: 4 }}>
                <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
            </span>
            <span>{t.protocol_ready}</span>
          </div>
          <div className="stat-item">
            <span className="stat-value" style={{ color: 'var(--aurora-accent)' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 12, height: 12, marginRight: 4 }}>
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <span>{t.encryption}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Real Webview (Electron only) ─────────────────────────────────
function ElectronWebview({ url, partition, onLoadStart, onLoadStop, onTitleChange, onUrlUpdate, onFaviconUpdate, onRef, preloadPath }) {
  const wvRef = useRef(null);
  const isReady = useRef(false);
  const pendingUrl = useRef(url);
  const [initialSrc] = useState(url || 'about:blank');
  // Frozen with the element: Electron ignores later changes to `partition`, so
  // a remount (tab wake) must reuse the tab's original choice instead of
  // re-deriving it from whatever URL the tab happens to show now.
  const [sessionPartition] = useState(
    () => partition || partitionForUrl(url || initialSrc) || DEFAULT_PARTITION
  );

  // Forward the ref to the parent
  useEffect(() => {
    if (onRef) {
      if (typeof onRef === 'function') onRef(wvRef);
      else onRef.current = wvRef;
    }
  }, [onRef, url]);

  // Guest preload → host UI bridge. The voice-over status (preparing / playing /
  // error) is produced inside the page; the toolbar popover needs it to stop
  // claiming "active" before any audio exists.
  useEffect(() => {
    const wv = wvRef.current;
    if (!wv || typeof wv.addEventListener !== 'function') return undefined;
    const onIpcMessage = (event) => {
      if (event.channel !== 'aurora:vt-status') return;
      const detail = Array.isArray(event.args) ? event.args[0] : event.args;
      window.dispatchEvent(new CustomEvent('aurora:vt-status', { detail }));
    };
    wv.addEventListener('ipc-message', onIpcMessage);
    return () => {
      try { wv.removeEventListener('ipc-message', onIpcMessage); } catch (_) {}
    };
  }, [preloadPath]);

  const lastRecordedUrl = useRef('');

  // Attach all event listeners once on mount
  useEffect(() => {
    const wv = wvRef.current;
    if (!wv) return;

    const handleStart = () => { onLoadStart?.(); };
    const handleStop = () => { onLoadStop?.(); };
    const handleTitle = (e) => onTitleChange?.(e.title);
    const handleFavicon = (e) => {
      if (e.favicons && e.favicons.length > 0) {
        onFaviconUpdate?.(e.favicons[0]);
      }
    };
    const handleReady = () => {
      isReady.current = true;
      if (pendingUrl.current) {
        wv.loadURL(pendingUrl.current).catch(err => console.error('[Aurora-Webview] Load failed:', err));
        pendingUrl.current = null;
      }
    };

    const handleNavigation = (e) => {
      const normalizedUrl = e.url.replace(/\/$/, "");
      const prevUrl = lastRecordedUrl.current.replace(/\/$/, "");
      
      if (normalizedUrl !== prevUrl) {
        onUrlUpdate?.(e.url);
        window.electronAPI.history.add(e.url, wv.getTitle());
        lastRecordedUrl.current = e.url;
      }
    };

    const handleIpcMessage = async (e) => {
      const { channel, args } = e;
      const data = args[0];

      if (channel === 'vault-capture') {
        const url = wv.getURL();
        try {
          // Chrome-style dedup: an identical url+username+password that is
          // already in the vault is silently ignored — no popup spam. Only
          // genuinely new or CHANGED passwords surface the save prompt.
          const saved = await window.electronAPI.vault.findForUrl(url);
          const same = (saved || []).find(s => s.username === data.u);
          if (same) {
            // findForUrl no longer returns passwords: ask the main process
            // for a constant-time comparison instead.
            const m = await window.electronAPI.vault.matchesLogin(url, data.u, data.p);
            if (m && m.ok && m.match) return; // nothing new to save
          }
          if (window.onVaultCapture) {
            window.onVaultCapture(url, data.u, data.p, !!same);
          }
        } catch (_) {
          // Vault locked: fall back to the plain capture prompt.
          if (window.onVaultCapture) {
            window.onVaultCapture(url, data.u, data.p, false);
          }
        }
      }

      if (channel === 'vault-form-detected') {
        try {
          const url = wv.getURL();
          const saved = await window.electronAPI.vault.findForUrl(url);
          if (saved && saved.length > 0) {
            // All host-matching logins go to the page: the preload shows a
            // click-to-fill list for them. A single match still fills the
            // username proactively, but NEVER the password (typed material
            // stays out of the DOM until the user explicitly asks).
            const entries = [];
            for (const s of saved) {
              const password = await window.electronAPI.vault.getPassword(url, s.username);
              entries.push({ username: s.username, password: password || '' });
            }
            wv.send('vault-autofill-menu', { entries });
          }
        } catch (_) { /* vault is locked */ }
      }
    };

    wv.addEventListener('dom-ready', handleReady);
    wv.addEventListener('did-start-loading', handleStart);
    wv.addEventListener('did-stop-loading', handleStop);
    wv.addEventListener('page-title-updated', handleTitle);
    wv.addEventListener('page-favicon-updated', handleFavicon);
    wv.addEventListener('did-navigate', handleNavigation);
    wv.addEventListener('did-navigate-in-page', handleNavigation);
    wv.addEventListener('ipc-message', handleIpcMessage);

    return () => {
      wv.removeEventListener('dom-ready', handleReady);
      wv.removeEventListener('did-start-loading', handleStart);
      wv.removeEventListener('did-stop-loading', handleStop);
      wv.removeEventListener('page-title-updated', handleTitle);
      wv.removeEventListener('page-favicon-updated', handleFavicon);
      wv.removeEventListener('did-navigate', handleNavigation);
      wv.removeEventListener('did-navigate-in-page', handleNavigation);
      wv.removeEventListener('ipc-message', handleIpcMessage);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Navigate imperatively whenever url prop changes after mount
  useEffect(() => {
    const wv = wvRef.current;
    if (!wv || !url || url === WELCOME_URL) return;

    try {
      if (isReady.current) {
        const currentWvUrl = wv.getURL ? wv.getURL() : '';
        const normProp = url.replace(/\/$/, "");
        const normCurrent = currentWvUrl.replace(/\/$/, "");
        const normRecorded = lastRecordedUrl.current.replace(/\/$/, "");

        if (normProp === normCurrent || normProp === normRecorded) return;

        wv.loadURL(url).catch(err => {
          if (err.code === '-3') return; 
          console.error('[Aurora-Webview] Nav failed:', err);
        });
      } else {
        pendingUrl.current = url;
      }
    } catch (err) {
      console.error('[Aurora-Webview] Critical navigation error:', err);
    }
  }, [url]);

  return (
    <webview
      ref={wvRef}
      src={initialSrc}
      preload={(preloadPath && preloadPath !== 'fallback' && preloadPath !== 'error') ? `file://${preloadPath}` : undefined}
      className="rcf-webview"
      partition={sessionPartition}
      allowpopups="true"
      style={{ display: 'flex', width: '100%', height: '100%', background: '#fff', border: 'none' }}
    />
  );
}

function HistoryPanel({ language, onNavigate }) {
  const [entries, setEntries] = useState([]);
  const t = i18n[language].history;

  const load = useCallback(async () => {
    const data = await window.electronAPI.history.get();
    setEntries(data || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleClear = async () => {
    if (confirm(t.clear_confirm || 'Clear all history?')) {
      await window.electronAPI.history.clear();
      load();
    }
  };

  const getFavicon = (url) => {
    try {
      const domain = new URL(url).hostname;
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
    } catch {
      return null;
    }
  };

  return (
    <div className="panel-page">
      <div className="panel-header">
        <div className="panel-header-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 24, height: 24 }}>
            <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
          </svg>
        </div>
        <div style={{ flex: 1 }}>
          <h2 className="panel-title">{t.title}</h2>
          <p className="panel-subtitle">{t.subtitle}</p>
        </div>
        {entries.length > 0 && (
          <button className="history-clear-btn" onClick={handleClear}>
            {t.clear || 'Clear All'}
          </button>
        )}
      </div>
      <div className="history-list">
        {entries.length === 0 && <p className="empty-hint">{t.empty}</p>}
        {entries.map((entry, i) => (
          <button 
            key={`${entry.timestamp}-${i}`} 
            className="history-item" 
            onClick={() => onNavigate(entry.url)}
          >
            <div className="history-favicon">
              <img src={getFavicon(entry.url)} alt="" onError={(e) => e.target.style.display='none'} />
            </div>
            <div className="history-info">
              <div className="history-title">{entry.title || t.no_title}</div>
              <div className="history-url">{entry.url}</div>
            </div>
            <div className="history-time">
              {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// TZ: compact History view for the sessions dropdown widget. Shows the last
// 15 visits as a slim vertical stack (favicon · truncated title · time) and
// opens a full-history tab at the bottom. The collection is newest-first
// (history.addEntry unshifts), so a plain slice(0, 15) is enough.
export function MiniHistoryPanel({ language, onOpenUrl, onOpenFull, onClose }) {
  const [entries, setEntries] = useState([]);
  const t = i18n[language].history;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await window.electronAPI.history.get();
        if (alive) setEntries((data || []).slice(0, 15));
      } catch {
        if (alive) setEntries([]);
      }
    })();
    return () => { alive = false; };
  }, []);

  const getFavicon = (url) => {
    try {
      const domain = new URL(url).hostname;
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
    } catch {
      return null;
    }
  };

  return (
    <div className="mini-history">
      <div className="mini-history-list">
        {entries.length === 0 && <p className="mini-history-empty">{t.empty}</p>}
        {entries.map((entry, i) => (
          <button
            key={`${entry.timestamp}-${i}`}
            className="mini-history-item"
            onClick={() => { onOpenUrl?.(entry.url); onClose?.(); }}
          >
            <span className="mini-history-favicon">
              <img src={getFavicon(entry.url)} alt="" loading="lazy" onError={(e) => { e.target.style.display = 'none'; }} />
            </span>
            <span className="mini-history-title">{entry.title || t.no_title}</span>
            <span className="mini-history-time">
              {entry.timestamp ? new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
            </span>
          </button>
        ))}
      </div>
      <button className="mini-history-more" onClick={() => { onOpenFull?.(); onClose?.(); }}>
        {t.show_all || 'Show full history'}
      </button>
    </div>
  );
}

function VaultPanel({ language, onNavigate, vaultUnlocked, vaultSetup, onVaultUnlock, onVaultSetup, onVaultLock }) {
  const [logins, setLogins] = useState([]);
  const [editingIdx, setEditingIdx] = useState(-1);
  const [editForm, setEditForm] = useState({ url: '', user: '', pass: '' });
  const [showPass, setShowPass] = useState(false);
  const [masterPass, setMasterPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [lockError, setLockError] = useState('');
  const [showImport, setShowImport] = useState(false);
  const t = i18n[language].vault;

  const load = useCallback(async () => {
    if (!vaultUnlocked) return;
    const data = await window.electronAPI.vault.get();
    setLogins(data || []);
  }, [vaultUnlocked]);

  const handleImportCsv = async () => {
    const res = await window.electronAPI.vault.importCsv();
    if (!res) return;
    if (res.ok) {
      setShowImport(false);
      const msg = (t.import_done || 'Imported: {added} new, {updated} updated, {skipped} unchanged')
        .replace('{added}', res.added).replace('{updated}', res.updated).replace('{skipped}', res.skipped);
      alert(msg);
      load();
    } else if (res.error && res.error !== 'Cancelled') {
      alert((t.import_failed || 'Import failed') + ': ' + res.error);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  // TZ: the vault can be mutated from outside this panel (toolbar save
  // prompt, Password Audit form) — such surfaces broadcast
  // 'aurora:vault-changed' on window; re-query instantly, not on remount.
  useEffect(() => {
    const handler = () => { if (vaultUnlocked) load(); };
    window.addEventListener('aurora:vault-changed', handler);
    return () => window.removeEventListener('aurora:vault-changed', handler);
  }, [load, vaultUnlocked]);

  const handleSetup = async () => {
    setLockError('');
    if (masterPass.length < 4) { setLockError(t.password_too_short); return; }
    if (masterPass !== confirmPass) { setLockError(t.passwords_dont_match); return; }
    const res = await onVaultSetup(masterPass);
    if (!res.ok) setLockError(res.error);
    setMasterPass(''); setConfirmPass('');
  };

  const handleUnlock = async () => {
    setLockError('');
    const res = await onVaultUnlock(masterPass);
    if (!res.ok) setLockError(t.wrong_password);
    setMasterPass('');
  };

  if (!vaultUnlocked) {
    return (
      <div className="panel-page">
        <div className="vault-lock-screen glass">
          <div className="vault-lock-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 48, height: 48 }}>
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h2 className="vault-lock-title">{vaultSetup ? t.unlock : t.create_master}</h2>
          <p className="vault-lock-subtitle">{vaultSetup ? t.unlock_subtitle : t.create_subtitle}</p>

          <div className="vault-lock-form">
            <input
              className="vault-input"
              type="password"
              placeholder={t.master_password}
              value={masterPass}
              onChange={e => { setMasterPass(e.target.value); setLockError(''); }}
              onKeyDown={e => e.key === 'Enter' && (vaultSetup ? handleUnlock() : null)}
              autoFocus
            />
            {!vaultSetup && (
              <input
                className="vault-input"
                type="password"
                placeholder={t.confirm_password}
                value={confirmPass}
                onChange={e => { setConfirmPass(e.target.value); setLockError(''); }}
                onKeyDown={e => e.key === 'Enter' && handleSetup()}
              />
            )}
            {lockError && <div className="vault-lock-error">{lockError}</div>}
            <button
              className="vault-lock-btn"
              onClick={vaultSetup ? handleUnlock : handleSetup}
            >
              {vaultSetup ? t.unlock : t.create_master}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const getFavicon = (url) => {
    try {
      const domain = new URL(url).hostname;
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
    } catch {
      return null;
    }
  };

  const handleCopy = async (url, username, type) => {
    if (type === 'pass') {
      try {
        const pass = await window.electronAPI.vault.getPassword(url, username);
        if (pass) {
          navigator.clipboard.writeText(pass);
          alert(t.copied_pass || 'Password copied to clipboard');
        }
      } catch (_) {
        // vault заблокирован — getPassword throws; сообщаем тихо.
        alert('Vault is locked');
      }
    } else {
      navigator.clipboard.writeText(username);
      alert(t.copied_user || 'Username copied to clipboard');
    }
  };

  const startEdit = async (login, idx) => {
    // getPassword может отклониться, если vault успел блокнотнуться между
    // отрисовкой списка и кликом — кнопка остаётся рабочей, ошибка видна.
    let pass = ''
    try {
      pass = await window.electronAPI.vault.getPassword(login.url, login.username) || ''
    } catch (_) {
      alert('Vault is locked — edit without the password, or unlock the vault first.')
    }
    setEditForm({ url: login.url, user: login.username, pass });
    setEditingIdx(idx);
    setShowPass(false);
  };

  const saveEdit = async (idx) => {
    const old = logins[idx];
    try {
      const res = await window.electronAPI.vault.update(old.url, old.username, editForm.url, editForm.user, editForm.pass);
      if (res.ok) {
        setEditingIdx(-1);
        load();
      } else {
        alert('Update failed: ' + res.error);
      }
    } catch (err) {
      // Потс handler'а валидирует вход и бросает IpcValidationError, а
      // заблокированный vault бросает 'Vault is locked' — показываем юзеру.
      alert('Update failed: ' + (err.message || 'vault error'));
    }
  };

  const handleDelete = async (url, user) => {
    if (confirm(t.confirm_delete || 'Are you sure you want to delete this login?')) {
      try {
        const res = await window.electronAPI.vault.delete(url, user);
        if (!res?.ok) alert('Delete failed: ' + (res?.error || 'unknown error'));
      } catch (err) {
        alert('Delete failed: ' + (err.message || 'vault error'));
      }
      load();
    }
  };

  return (
    <div className="panel-page">
      <div className="panel-header">
        <div className="panel-header-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 24, height: 24 }}>
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><circle cx="12" cy="12" r="3" />
          </svg>
        </div>
        <div>
          <h2 className="panel-title">{t.title}</h2>
          <p className="panel-subtitle">{t.subtitle}</p>
        </div>
        <div className="vault-header-actions" style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className="vault-lock-header-btn" onClick={() => setShowImport(true)} title={t.import_title || 'Import from CSV'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            {t.import_btn || 'Import'}
          </button>
          <button className="vault-lock-header-btn" onClick={onVaultLock} title={t.lock}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            {t.lock}
          </button>
        </div>
      </div>
      <div className="vault-list ">
        {logins.length === 0 && <p className="empty-hint">{t.empty}</p>}
        {logins.map((login, i) => (
          <div key={i} className={`vault-item glass ${editingIdx === i ? 'editing' : ''}`}>
            {editingIdx === i ? (
              <div className="vault-edit-form">
                <div className="vault-input-group">
                  <label className="vault-input-label">URL</label>
                  <input 
                    className="vault-input" 
                    value={editForm.url} 
                    onChange={e => setEditForm({...editForm, url: e.target.value})} 
                  />
                </div>
                <div className="vault-input-group">
                  <label className="vault-input-label">Username</label>
                  <input 
                    className="vault-input" 
                    value={editForm.user} 
                    onChange={e => setEditForm({...editForm, user: e.target.value})} 
                  />
                </div>
                <div className="vault-input-group">
                  <label className="vault-input-label">Password</label>
                  <div style={{ position: 'relative' }}>
                    <input 
                      className="vault-input" 
                      type={showPass ? 'text' : 'password'}
                      value={editForm.pass} 
                      onChange={e => setEditForm({...editForm, pass: e.target.value})} 
                      style={{ paddingRight: '40px', width: '100%' }}
                    />
                    <button 
                      className="vault-pass-toggle" 
                      onClick={() => setShowPass(!showPass)}
                      title={showPass ? 'Hide' : 'Show'}
                    >
                      {showPass ? (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
                <div className="vault-edit-actions">
                  <button className="vault-edit-btn cancel" onClick={() => setEditingIdx(-1)}>Cancel</button>
                  <button className="vault-edit-btn save" onClick={() => saveEdit(i)}>Save Changes</button>
                </div>
              </div>
            ) : (
              <>
                <div className="vault-site-info" onClick={() => onNavigate(login.url)} style={{ cursor: 'pointer' }}>
                  <div className="vault-favicon">
                    <img src={getFavicon(login.url)} alt="" onError={(e) => e.target.style.display='none'} />
                  </div>
                  <div className="vault-details">
                    <div className="vault-url">{(() => { try { return new URL(login.url).hostname } catch(e) { return login.url } })()}</div>
                    <div className="vault-user">{login.username}</div>
                  </div>
                </div>
                <div className="vault-actions">
                  <button className="vault-btn secondary" onClick={() => startEdit(login, i)} title="Edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                  <button className="vault-btn secondary" onClick={() => handleCopy(login.url, login.username, 'user')} title={t.copy_user}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
                    </svg>
                  </button>
                  <button className="vault-btn primary" onClick={() => handleCopy(login.url, login.username, 'pass')} title={t.copy_pass}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </button>
                  <button className="vault-btn secondary delete" onClick={() => handleDelete(login.url, login.username)} title="Delete">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
                      <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {showImport && (
        <div className="vault-import-overlay" onClick={() => setShowImport(false)}>
          <div className="vault-import-modal glass-heavy" onClick={e => e.stopPropagation()}>
            <div className="vault-import-head">
              <h3>{t.import_title || 'Import passwords from a file'}</h3>
              <button className="vault-import-close" onClick={() => setShowImport(false)}>✕</button>
            </div>
            <p className="vault-import-hint">{t.import_hint || 'Export passwords from your current browser as CSV, then import the file here. Everything is re-encrypted with your Aurora master password.'}</p>
            <div className="vault-import-steps">
              <div className="vault-import-step">
                <strong>Safari (macOS)</strong>
                <span>{t.import_safari || 'System Settings → Passwords → ⋯ → Export All Passwords'}</span>
              </div>
              <div className="vault-import-step">
                <strong>Google Chrome</strong>
                <span>{t.import_chrome || 'Settings → Autofill → Password Manager → ⋯ → Export passwords'}</span>
              </div>
              <div className="vault-import-step">
                <strong>Firefox / 1Password / Bitwarden</strong>
                <span>{t.import_generic || 'Use their CSV export and import the same file here.'}</span>
              </div>
            </div>
            <div className="vault-import-actions">
              <button className="vault-edit-btn cancel" onClick={() => setShowImport(false)}>{t.cancel || 'Cancel'}</button>
              <button className="vault-edit-btn save" onClick={handleImportCsv}>{t.import_btn || 'Choose CSV file'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Settings Panel ──────────────────────────────────────────────
// Exported so the settings-dropdown widget can render the settings UI
// inline (nested navigation inside the widget, no tab spawning).
//
// compact=true (dropdown widget): sequential single-column stack —
//   1. category list (General/Appearance/Security/About) as full-width rows,
//   2. clicking a category swaps content in + a “← Back to sections” button.
// TZ v2.0.9 fix #3: the wired toggle for the YouTube voice-over button.
// State lives in the MAIN process (persisted, broadcast to every tab), so a
// flip here reaches the webview-preload injection gate instantly via IPC.
function VideoTranslationToggle({ language }) {
  const t = i18n[language].settings;
  const [enabled, setEnabled] = useState(true);
  const api = typeof window !== 'undefined' ? window.electronAPI?.videoTranslate : null;

  useEffect(() => {
    if (!api?.isEnabled || !api?.onEnabledChanged) return;
    let mounted = true;
    api.isEnabled().then((res) => {
      if (mounted && res && typeof res.enabled === 'boolean') setEnabled(res.enabled);
    }).catch(() => { /* keep the default */ });
    const off = api.onEnabledChanged((v) => setEnabled(!!v));
    return () => { mounted = false; off?.(); };
  }, [api]);

  const handleChange = (e) => {
    const next = e.target.checked;
    setEnabled(next);
    console.log('[Settings] Video translation toggle ->', next);
    api?.setEnabled?.(next);
  };

  return (
    <div className="settings-group-row">
      <div>
        <div className="settings-label">{t.video_translate || 'Video translation'}</div>
        <div className="settings-desc">{t.video_translate_desc || 'Show the voice-over translate button on YouTube videos.'}</div>
      </div>
      <input type="checkbox" className="settings-checkbox" checked={enabled} onChange={handleChange} />
    </div>
  );
}

// compact=false (full-page tab): unchanged two-column sidebar layout.
export function SettingsPanel({ language, appearance, setAppearance, compact = false }) {
  const t = i18n[language].settings;
  const tUpdate = i18n[language]?.update || i18n.en.update;
  // In compact mode NO category is preselected — the widget first shows the
  // section list (per TZ), then drills into the chosen one.
  const [activeSection, setActiveSection] = useState(compact ? null : 'general');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusText, setUpdateStatusText] = useState('');

  useEffect(() => {
    if (!window.electronAPI?.updater?.onUpdateNotAvailable) return;
    const unsub = window.electronAPI.updater.onUpdateNotAvailable(() => {
      setUpdateStatusText(tUpdate.up_to_date || 'Application is up to date');
      setCheckingUpdate(false);
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [tUpdate]);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateStatusText(tUpdate.checking || 'Checking for updates...');
    try {
      if (window.electronAPI?.updater?.check) {
        await window.electronAPI.updater.check();
      }
    } catch (err) {
      setUpdateStatusText(err.message);
    } finally {
      setTimeout(() => setCheckingUpdate(false), 2000);
    }
  };

  const navItems = [
    {
      id: 'general', label: t.categories.general, icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" style={{ marginRight: 8 }}>
          <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      )
    },
    {
      id: 'appearance', label: t.categories.appearance, icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" style={{ marginRight: 8 }}>
          <circle cx="13.5" cy="6.5" r=".5" /><circle cx="17.5" cy="10.5" r=".5" /><circle cx="8.5" cy="7.5" r=".5" /><circle cx="6.5" cy="12.5" r=".5" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.688-1.688h1.906c3.107 0 5.625-2.518 5.625-5.625 0-5.062-4.313-9.563-10-8.75z" />
        </svg>
      )
    },
    {
      id: 'security', label: t.categories.security, icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" style={{ marginRight: 8 }}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      )
    },
    {
      id: 'about', label: t.categories.about, icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" style={{ marginRight: 8 }}>
          <circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      )
    },
  ];

  // Shared section-content blocks (used by both layouts).
  const sectionContent = (
    <>
      {activeSection === 'general' && (
          <div className="settings-section">
            <h2 className="settings-title">{t.general_settings}</h2>
            <div className="settings-group">
              <label className="settings-label">{t.search_engine}</label>
              <select className="settings-select">
                <option>{t.search_default}</option>
                <option>DuckDuckGo</option>
                <option>Bing</option>
              </select>
            </div>
          </div>
      )}

      {activeSection === 'appearance' && (
        <div className="settings-section">
          <h2 className="settings-title">{t.appearance_settings}</h2>

          <div className="settings-group">
            <label className="settings-label">{t.theme}</label>
            <div className="theme-grid">
              {[
                { id: 'aurora', label: 'Aurora', color: '#00d4ff' },
                { id: 'nebula', label: 'Nebula', color: '#ff00d4' },
                { id: 'stealth', label: 'Stealth', color: '#ffffff' },
                { id: 'matrix', label: 'Matrix', color: '#00ff41' },
              ].map(t => (
                <button
                  key={t.id}
                  className={`theme-card glass ${appearance.theme === t.id ? 'active' : ''}`}
                  onClick={() => setAppearance({ ...appearance, theme: t.id })}
                >
                  <div className="theme-preview" style={{ background: t.color }} />
                  <span className="theme-label">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="settings-group">
            <div className="settings-label settings-label-row">
              <span>{t.glass_effect.replace('{px}', '').replace('():','').trim() || 'Glass'}</span>
              <span className="settings-label-value">{appearance.blur}px</span>
            </div>
            <input
              type="range" min="0" max="40" step="1"
              className="settings-slider"
              value={appearance.blur}
              onChange={e => setAppearance({ ...appearance, blur: parseInt(e.target.value) })}
            />
          </div>

          <div className="settings-group">
            <div className="settings-label settings-label-row">
              <span>{t.panel_opacity.replace('{percent}', '').replace('():','').trim() || 'Opacity'}</span>
              <span className="settings-label-value">{Math.round(appearance.opacity * 100)}%</span>
            </div>
            <input
              type="range" min="0.1" max="0.9" step="0.05"
              className="settings-slider"
              value={appearance.opacity}
              onChange={e => setAppearance({ ...appearance, opacity: parseFloat(e.target.value) })}
            />
          </div>

          <div className="settings-group">
            <div className="settings-toggle-row" onClick={() => setAppearance({ ...appearance, animate: !appearance.animate })}>
              <div className="settings-label" style={{ margin: 0 }}>{t.animate_toggle}</div>
              <div className={`settings-toggle ${appearance.animate ? 'active' : ''}`} />
            </div>
          </div>
        </div>
      )}

      {activeSection === 'security' && (
        <div className="settings-section">
          <h2 className="settings-title">{t.security_settings}</h2>
          {[
            { label: t.shield_label, desc: t.shield_desc },
            { label: t.https_strict, desc: t.https_desc },
          ].map(item => (
            <div key={item.label} className="settings-group-row">
              <div>
                <div className="settings-label">{item.label}</div>
                <div className="settings-desc">{item.desc}</div>
              </div>
              <input type="checkbox" className="settings-checkbox" defaultChecked />
            </div>
          ))}
          {/* TZ v2.0.9 fix #3: real IPC-bound toggle for the YouTube
              voice-over translate button. */}
          <VideoTranslationToggle language={language} />
        </div>
      )}

      {activeSection === 'about' && (
        <div className="settings-section about-section">
          <div className="about-logo">✦</div>
          <h2 className="settings-title">{t.about_title}</h2>
          <p className="about-version">{t.about_version.replace('{version}', CONFIG.VERSION)}</p>
          <p className="about-desc">
            {t.about_desc}
          </p>
          <div style={{ marginTop: 14 }}>
            <button
              className="pa-save-btn"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', fontSize: 13 }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="15" height="15">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {checkingUpdate ? (tUpdate.checking || 'Checking...') : (tUpdate.check_button || 'Check for Updates')}
            </button>
            {updateStatusText && (
              <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--aurora-text-secondary, rgba(255, 255, 255, 0.7))' }}>
                {updateStatusText}
              </div>
            )}
          </div>
          <div className="about-copyright">{t.about_copyright}</div>
        </div>
      )}
    </>
  );

  // Per TZ: compact widget shows the section list first, then a single
  // category's settings with a back button — no squeezed two-column layout.
  if (compact) {
    return (
      <div className="settings-page settings-page--compact">
        {activeSection === null ? (
          <div className="settings-browse">
            {navItems.map(item => (
              <button
                key={item.id}
                className="settings-browse-row"
                onClick={() => setActiveSection(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="settings-browse-chevron" style={{ width: 14, height: 14 }}>
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            ))}
          </div>
        ) : (
          <div className="settings-section-view">
            <div className="settings-back-row">
              <button className="dropdown-back-btn" onClick={() => setActiveSection(null)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                {t.back_to_sections || 'Back to sections'}
              </button>
            </div>
            {sectionContent}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div className="settings-sidebar glass">
        {navItems.map(item => (
          <button
            key={item.id}
            className={`settings-nav-item ${activeSection === item.id ? 'active' : ''}`}
            onClick={() => setActiveSection(item.id)}
          >
            <span className="settings-nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="settings-content glass">
        {sectionContent}
      </div>
    </div>
  );
}

// ─── Main Export ──────────────────────────────────────────────────
export default function MainContent({
  tabs, activeTab, panel, onNavigate, onLoadStart, onLoadStop,
  onTitleUpdate, onUrlUpdate, onFaviconUpdate, language, webviewRef,
  appearance, setAppearance,
  vaultUnlocked, vaultSetup, onVaultUnlock, onVaultSetup, onVaultLock
}) {
  const webviewRefsMap = useRef({});
  const [preloadPath, setPreloadPath] = useState('');

  // Fetch the absolute path for the webview preload script with fallback timeout
  useEffect(() => {
    let mounted = true;
    
    const timeout = setTimeout(() => {
      if (mounted && !preloadPath) {
        console.warn('[Aurora-Suite] Preload fetch timeout. Using fallback.');
        setPreloadPath('fallback'); // This will trigger the webview rendering even if IPC is slow
      }
    }, 1500);

    const fetchPath = async () => {
      try {
        const path = await window.electronAPI.getWebviewPreload();
        if (mounted) {
          console.log('[Aurora-Suite] Webview Preload Active:', path);
          setPreloadPath(path);
          clearTimeout(timeout);
        }
      } catch (err) {
        console.error('[Aurora-Suite] Failed to fetch preload path:', err);
        if (mounted) setPreloadPath('error');
      }
    };
    
    // preloadPath guards a second fetch after resolution: with it set, the
    // timeout never arms, so re-running on it is a cheap no-op.
    if (preloadPath && preloadPath !== 'fallback' && preloadPath !== 'error') return undefined;
    fetchPath();
    return () => { mounted = false; clearTimeout(timeout); };
  }, [preloadPath]);

  // Robust Electron detection
  const [isElectron, setIsElectron] = useState(typeof window !== 'undefined' && !!window.electronAPI?.isElectron);

  useEffect(() => {
    if (!isElectron && window.electronAPI?.isElectron) {
      console.log('[Aurora-Core] Electron API detected after mount');
      setIsElectron(true);
    }
  }, [isElectron]);

  // Sync parent's webviewRef with the active tab's webviewRef
  useEffect(() => {
    const activeRef = webviewRefsMap.current[tabs[activeTab]?.id];
    if (activeRef) {
      webviewRef.current = activeRef;
    } else {
      webviewRef.current = null;
    }
  }, [activeTab, tabs, webviewRef]);

  return (
    <main className={`main-content theme-${appearance.theme} ${appearance.animate ? 'pulse-animation' : ''}`}>
      {tabs.map((tab, idx) => {
        const isActive = idx === activeTab;
        const url = tab.url;
        const isWelcome = !url || url === WELCOME_URL;
        
        // Determine if it's an internal panel or a browser view
        let effectivePanel = isActive ? panel : null;
        if (url?.startsWith('panel://')) {
          effectivePanel = url.replace('panel://', '');
        }

        // Tab hibernation (anti-bloat): a long-idle background tab had its
        // <webview> unmounted by App.jsx. Until it is activated again, render
        // a lightweight placeholder instead of a live renderer process.

        return (
          <div 
            key={tab.id} 
            className={`tab-container ${isActive ? 'active' : 'hidden'}`}
          >
            {isWelcome ? (
              <WelcomePage onNavigate={onNavigate} language={language} />
            ) : effectivePanel && effectivePanel !== 'browser' ? (
              <div className="panel-wrapper" style={{ height: '100%', width: '100%', overflow: 'auto' }}>
                {(() => {
                  switch (effectivePanel) {
                    case 'security': return <SecurityCenterPanel language={language} vaultUnlocked={vaultUnlocked} />;
                    case 'traffic': return <TrafficPanel language={language} />;
                    case 'inspector': return <InspectorPanel language={language} currentUrl={isActive && !isWelcome && url && url.startsWith('https') ? url : ''} />;
                    case 'passaudit': return <PassAuditPanel language={language} vaultUnlocked={vaultUnlocked} onOpenVault={() => { console.log('[Vault] Opening Vault panel from PassAudit'); onNavigate('panel://vault'); }} />;
                    case 'proxy': return <ProxyPanel language={language} />;
                    case 'history': return <HistoryPanel language={language} onNavigate={onNavigate} />;
                    case 'vault': return <VaultPanel language={language} onNavigate={onNavigate} vaultUnlocked={vaultUnlocked} vaultSetup={vaultSetup} onVaultUnlock={onVaultUnlock} onVaultSetup={onVaultSetup} onVaultLock={onVaultLock} />;
                    case 'settings': return <SettingsPanel language={language} appearance={appearance} setAppearance={setAppearance} />;
                    // SettingsPanel receives language again for i18n.
                    default: return <div>Unknown Panel: {effectivePanel}</div>;
                  }
                })()}
              </div>
            ) : tab.hibernated && !isActive ? (
              <div className="webview-container">
                <div className="webview-notice glass">
                  <span className="notice-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 48, height: 48, color: 'var(--aurora-primary)' }}>
                      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                    </svg>
                  </span>
                  <div>
                    <strong>{i18n[language].hibernation.title}</strong>
                    <p style={{ color: 'var(--aurora-text-muted)', marginTop: 4, fontSize: 12 }}>{i18n[language].hibernation.subtitle}</p>
                  </div>
                </div>
              </div>
            ) : isElectron ? (
              <div className="webview-wrapper">
                {preloadPath ? (
                  <ElectronWebview
                    url={url}
                    partition={tab.partition}
                    preloadPath={preloadPath}
                    onLoadStart={onLoadStart}
                    onLoadStop={onLoadStop}
                    onTitleChange={(title) => onTitleUpdate(title, tab.id)}
                    onUrlUpdate={(newUrl) => onUrlUpdate(newUrl, tab.id)}
                    onFaviconUpdate={(favicon) => onFaviconUpdate(favicon, tab.id)}
                    onRef={(ref) => {
                      webviewRefsMap.current[tab.id] = ref;
                      // If this is the active tab, sync immediately
                      if (isActive) webviewRef.current = ref;
                    }}
                  />
                ) : (
                  <div className="webview-placeholder glass">
                    <div className="spinner-aurora"></div>
                    <strong>Securing Connection...</strong>
                  </div>
                )}
              </div>
            ) : (
              <div className="webview-container">
                <div className="webview-notice glass">
                  <span className="notice-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 48, height: 48, color: 'var(--aurora-primary)' }}>
                      <circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                  </span>
                  <div>
                    <strong>Webview Restricted</strong>
                    <p style={{ color: 'var(--aurora-text-muted)', marginTop: 4, fontSize: 12 }}>{url}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </main>
  );
}

export { WELCOME_URL };
