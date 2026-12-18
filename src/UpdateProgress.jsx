import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Loader2 } from 'lucide-react';
import './updates.css';

const stages = [
  'Check compatibility',
  'Prepare recovery files',
  'Download release',
  'Build and install',
  'Restart service',
  'Verify installation',
];
const titles = {
  running: 'In progress',
  success: 'Verified',
  failed: 'Update failed',
  interrupted: 'Check installation',
  rolledback: 'Rolled back',
};

async function request(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      credentials: 'include',
      cache: 'no-store',
      ...options,
      signal: controller.signal,
    });
    if (res.status === 401) return { login: true };
    const data = await res.json();
    if (!res.ok && !data.error) throw Error('Connection unavailable');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export default function UpdateProgress({ release, onRefresh, children }) {
  const [job, setJob] = useState(null);
  const [notice, setNotice] = useState('Checking update status…');
  const [action, setAction] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [starting, setStarting] = useState(false);
  const [ready, setReady] = useState(false);
  const pending = useRef(false);
  const expected = useRef(null);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    let disposed = false,
      timer,
      errors = 0;
    const began = Date.now();
    function retry() {
      if (Date.now() - began >= 15 * 60000 || errors >= 20) {
        setAction('retry');
        setNotice(
          'Monitoring paused. The server may still be updating. Check status before starting another update.',
        );
        return;
      }
      timer = setTimeout(poll, 2000);
    }
    async function poll() {
      try {
        const data = await request('/api/update/result?job=1');
        if (disposed || pending.current) return;
        if (data.login) {
          setNotice('Sign in again after the restart, then open Settings → Updates to see the result.');
          setAction('login');
          return;
        }
        if (!data.runningVersion || data.error) throw Error();
        const current = data.job;
        if (expected.current && current?.id !== expected.current) {
          setNotice('The requested update could not be identified. Review the latest server status.');
          setAction('retry');
          expected.current = null;
          return;
        }
        errors = 0;
        setReady(true);
        setNotice(current?.uncertain ? 'Waiting for the update service to respond…' : '');
        if (current?.status === 'running') {
          setJob(current);
          expected.current = current.id;
          retry();
          return;
        }
        if (current?.status === 'success' && current.target !== data.runningVersion) {
          setJob({
            ...current,
            status: 'interrupted',
            message: 'The last update target differs from the running version. Check the installation.',
          });
        } else setJob(current);
        if (expected.current) refresh.current(true);
        expected.current = null;
      } catch {
        if (disposed || pending.current) return;
        errors++;
        setNotice('Reconnecting to the server… You do not need to start the update again.');
        retry();
      }
    }
    poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [attempt]);

  function resume() {
    setAction('');
    setReady(false);
    setNotice('Checking update status…');
    setAttempt((n) => n + 1);
  }

  async function start() {
    if (pending.current || !ready || !release) return;
    pending.current = true;
    setStarting(true);
    setNotice('Checking compatibility…');
    try {
      const data = await request('/api/update/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: release.latest }),
      });
      if (data.login) {
        setNotice('Sign in again to continue.');
        setAction('login');
        return;
      }
      if (data.error) {
        setNotice(data.error);
        setAction('retry');
        refresh.current(true);
        return;
      }
      if (!data.job?.id) throw Error();
      expected.current = data.job.id;
      setJob(data.job);
      resume();
    } catch {
      setNotice('The server did not confirm the request. Check status before trying again.');
      setAction('retry');
    } finally {
      pending.current = false;
      setStarting(false);
    }
  }

  const running = job?.status === 'running';
  const success = job?.status === 'success';
  const completed = success ? stages.length : (job?.step || 1) - 1;
  return (
    <div className="update-view">
      {notice && (
        <div className="up-note" role="status">
          {notice}
          {action === 'login' && <button onClick={() => window.location.reload()}>Reload to sign in</button>}
          {action === 'retry' && <button onClick={resume}>Check status</button>}
        </div>
      )}
      {!running && !starting && children}
      {job && !starting && (
        <article className="up-card" aria-label="Update status">
          <div className="up-head">
            <div className="up-versions">
              <div>
                <small>{running ? 'Installed' : 'From'}</small>v{job.installed}
              </div>
              <span>→</span>
              <div>
                <small>Target</small>v{job.target}
              </div>
            </div>
            <b className={'up-badge ' + (success ? 'up-ok' : running ? '' : 'up-bad')}>
              {titles[job.status]}
            </b>
          </div>
          {running && (
            <>
              <div className="up-line" role="status">
                <strong>{stages[job.step - 1]}</strong>
                <span>Step {job.step} of 6</span>
              </div>
              <div className="up-track" aria-hidden="true">
                {stages.map((name, i) => (
                  <i key={name} className={i < completed ? 'filled' : ''} />
                ))}
              </div>
              <ol>
                {stages.map((name, i) => (
                  <li key={name} className={i < completed ? 'up-ok' : i === completed ? 'up-current' : ''}>
                    {i < completed ? (
                      <Check size={18} />
                    ) : i === completed ? (
                      <Loader2 className="animate-spin" size={18} />
                    ) : (
                      <em>{i + 1}</em>
                    )}
                    {name}
                    <span>{i < completed ? 'Complete' : i === completed ? 'Running' : 'Waiting'}</span>
                  </li>
                ))}
              </ol>
              <p>You can close this window. The update will continue on the server.</p>
            </>
          )}
          {!running && (
            <div role="status">
              <strong>
                {success ? 'Installation verified' : titles[job.status]} ·{' '}
                {new Date(job.timestamp).toLocaleString()}
              </strong>
              <p>{job.message}</p>
              {!success && (
                <p>
                  Review the log before retrying. If needed, ask the server administrator to run{' '}
                  <code>bash /opt/ip-manager/scripts/update.sh --check</code>.
                </p>
              )}
            </div>
          )}
          <details>
            <summary>
              <ChevronRight size={16} />
              View update log
            </summary>
            {job.events.map((event, i) => (
              <p key={i}>
                <time>{new Date(event.time).toLocaleTimeString()}</time> {event.message}
              </p>
            ))}
          </details>
        </article>
      )}
      {running && (
        <div className="up-note">
          After restart, IP Manager checks the version, API and Node runtime. You may need to sign in again.
        </div>
      )}
      {ready && !notice && !running && !starting && release?.updateAvailable && (
        <div className="up-note">
          <strong>{release.latest} is available</strong>
          <p>Keep a current backup. The API will restart briefly during installation.</p>
          <button className="up-start" onClick={start}>
            Update now
          </button>
          <a href={release.releaseUrl} target="_blank" rel="noopener noreferrer">
            Release notes ↗
          </a>
        </div>
      )}
      {!running && !starting && (
        <p>
          Terminal alternative: <code>ip-manager-update</code>
        </p>
      )}
    </div>
  );
}
