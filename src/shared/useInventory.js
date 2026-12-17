import { useCallback, useEffect, useRef, useState } from 'react';
import { reconcile } from './reconcile';

function choose(id, field, mine, saved) {
  const describe = value => value === undefined ? '(removed)' : JSON.stringify(value).slice(0, 350);
  const answer = window.prompt([
    id + ' • ' + field + ' changed elsewhere',
    '1 — Keep my change: ' + describe(mine),
    '2 — Use saved value: ' + describe(saved),
    'Enter 1 or 2, or cancel to keep changes pending.',
  ].join('\n'));
  if (answer === '1') return mine;
  if (answer === '2') return saved;
  throw new Error('Conflict pending');
}

export async function requestSnapshot(body) {
  const response = await fetch('/api/ips?sync=1', {
    method: body ? 'PUT' : 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!response.ok && response.status !== 409) {
    throw new Error(response.status === 401 ? 'Sign in again' : 'HTTP ' + response.status);
  }
  const snapshot = await response.json();
  if (!snapshot.revision) throw new Error('Server update required');
  return { snapshot, conflict: response.status === 409 };
}

export function useInventory({ mode, ipData, networks, setIpData, setNetworks, paused }) {
  const base = useRef(null);
  const busy = useRef(false);
  const [status, setStatus] = useState('Synced');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const latest = useRef();
  latest.current = { data: ipData, networks, paused };
  const dirty = () => base.current && (base.current.data !== latest.current.data ||
    base.current.networks !== latest.current.networks);

  const install = useCallback(snapshot => {
    base.current = snapshot;
    setIpData(snapshot.data);
    setNetworks(snapshot.networks);
  }, []);

  const sync = useCallback(async () => {
    if (busy.current || !base.current || latest.current.paused) return;
    busy.current = true;
    const local = latest.current;
    const writing = dirty();
    setError('');
    if (writing) setStatus('Saving…');
    try {
      const payload = writing ? {
        revision: base.current.revision, data: local.data, networks: local.networks,
      } : undefined;
      const { snapshot, conflict } = await requestSnapshot(payload);
      if (!writing && (dirty() || latest.current.paused || snapshot.revision === base.current.revision)) return;
      if (conflict || (writing && (local.data !== latest.current.data || local.networks !== latest.current.networks))) {
        // A new edit may have arrived while the previous request was in flight.
        const merged = reconcile(conflict ? base.current : local, latest.current, snapshot, choose);
        base.current = snapshot;
        setIpData(merged.data);
        setNetworks(merged.networks);
      } else {
        install(snapshot);
      }
      setStatus('Synced');
    } catch (e) {
      setError((dirty() ? 'Unsaved: ' : 'Sync paused: ') + e.message);
    } finally {
      busy.current = false;
      if (!writing && dirty()) setRetry(n => n + 1);
    }
  }, [install]);

  useEffect(() => {
    if (mode === 'local') {
      try {
        localStorage.setItem('ip-manager-ip-data', JSON.stringify(ipData));
        localStorage.setItem('ip-manager-networks', JSON.stringify(networks));
      } catch { setError('Browser storage full'); }
      return;
    }
    if (mode !== 'api' || paused || error) return;
    if (dirty()) {
      setStatus('Saving…');
      const timer = setTimeout(sync, 150);
      return () => clearTimeout(timer);
    }
    const timer = setInterval(sync, 10000);
    window.addEventListener('focus', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [mode, ipData, networks, paused, error, sync, retry]);

  useEffect(() => {
    function warn(event) {
      if (dirty()) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return { install, sync, status, error };
}
