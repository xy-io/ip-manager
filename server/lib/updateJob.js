'use strict';

// One transient systemd unit owns the update, independent of the web server.
// Only allowlisted progress goes to the browser. Never forward npm, Git or
// systemd output, which can contain private URLs or credentials.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const unit = 'ip-manager-web-update.service';
const script = path.resolve(__dirname, '../../scripts/update.sh');
const stateFile = path.resolve(__dirname, '../.update-job.json');
const resultFile = path.resolve(__dirname, '../.update-result.json');
const stages = [
  'Check compatibility',
  'Prepare recovery files',
  'Download release',
  'Build and install',
  'Restart service',
  'Verify installation',
];
const version = /^\d+\.\d+\.\d+$/;

function load(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function save(job) {
  job.timestamp = new Date().toISOString();
  const tmp = stateFile + '.' + crypto.randomUUID();
  fs.writeFileSync(tmp, JSON.stringify(job), { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, stateFile);
}

function record(job, message) {
  job.message = message;
  job.events.push({ time: new Date().toISOString(), message });
}

function progress(job, line) {
  const step = /^STAGE:([1-6])$/.exec(line);
  if (step && Number(step[1]) > job.step) {
    job.step = Number(step[1]);
    record(job, stages[job.step - 1]);
    return true;
  }
  const known = {
    'OK:Frontend dependencies ready': 'Frontend dependencies installed',
    'OK:App built': 'Application built',
    'OK:Server packages ready': 'Server dependencies installed',
    'LOG:Restoring previous installation': 'Attempting recovery',
    'LOG:API responding': 'API responding',
    'LOG:Application checkout verified': 'Server files checked',
    'LOG:Update shortcut verified': 'Update shortcut checked',
  };
  const message = Object.hasOwn(known, line) ? known[line] : null;
  if (!message || job.events.length >= 30) return false;
  record(job, message);
  return true;
}

function finish(job, code, result) {
  job.status = 'failed';
  if (code === 75) return record(job, 'An update is already running. Wait for it to finish.');
  if (result?.runId !== job.id) {
    record(
      job,
      'The updater stopped without a result. Check the service and update journal before retrying.',
    );
    return;
  }
  const msg = result.message || '';
  if (
    code === 0 &&
    result.status === 'success' &&
    job.step === 6 &&
    /^API responding\. Node v[\d.]+\. Checkout and shortcut verified\. Installation [\d.,A-Za-z]+ including private runtime [\d.,A-Za-z]+\.$/.test(
      msg,
    )
  ) {
    job.status = 'success';
    record(job, msg);
    return;
  }
  const reasons = [
    [/^Local changes|^Local files/, 'Preserve local changes before updating.'],
    [/^Custom sparse/, 'Review the custom checkout rules.'],
    [/^Custom service/, 'Review the custom Node service configuration.'],
    [/^git pull/, 'Git could not download the release. Check connectivity and local changes.'],
    [/^Another update/, 'An update is already running. Wait for it to finish.'],
    [/^Release mismatch/, 'The downloaded version differs from the requested release. Check GitHub again.'],
    [/^Node 22|^Incomplete private/, 'Check Node installation and available disk space.'],
    [/^SQLite/, 'The SQLite module failed its startup check.'],
    [/^Build failed/, 'The application build failed. Check memory and disk space.'],
    [/npm install failed/, 'Dependency installation failed. Check network access and disk space.'],
    [/^Updated service|^Running Node|^Version check/, 'The service did not pass its restart checks.'],
    [
      /^Application updated|^Post-update/,
      'The app restarted. Run the installation check to review remaining issues.',
    ],
    [/^Insufficient/, 'Free disk space before updating.'],
  ];
  let reason =
    reasons.find(([match]) => match.test(msg))?.[1] ||
    stages[job.step - 1] + ' failed. Review the update journal.';
  if (msg.endsWith('Previous version restored.')) {
    job.status = 'rolledback';
    reason += ' Previous installation restored and responding.';
  } else if (msg.includes('Recovery failed.')) {
    reason += ' Recovery failed. Keep the backup and inspect the service before retrying.';
  }
  record(job, reason);
}

async function worker(id) {
  const job = load(stateFile);
  if (!job || job.id !== id || job.status !== 'running') throw Error('Invalid job');
  const child = spawn('/usr/bin/bash', [script, '--api-mode'], {
    env: {
      ...process.env,
      IPM_JOB_ID: id,
      IPM_TARGET: job.target,
      IPM_PREVIOUS: job.installed,
      GIT_TERMINAL_PROMPT: '0',
    },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  require('node:readline')
    .createInterface({ input: child.stdout })
    .on('line', (line) => {
      if (progress(job, line)) save(job);
    });
  const code = await new Promise((resolve) => {
    child.once('error', () => resolve(1));
    child.once('close', resolve);
  });
  let result;
  try {
    result = load(resultFile);
  } catch {
    /* missing or incomplete result */
  }
  finish(job, code, result);
  save(job);
  if (job.status !== 'success') process.exitCode = 1;
}

async function readJob() {
  const job = load(stateFile);
  if (job?.status !== 'running' || Date.now() - Date.parse(job.timestamp) < 15000) return job;
  // Never infer failure just from the elapsed time of a slow build.
  try {
    const { stdout } = await run('/usr/bin/systemctl', ['show', unit, '-p', 'ActiveState', '--value'], {
      timeout: 4000,
    });
    if (['inactive', 'failed'].includes(stdout.trim())) {
      const latest = load(stateFile);
      if (latest?.id !== job.id || latest.status !== 'running') return latest;
      return {
        ...job,
        status: 'interrupted',
        message: 'Update service stopped without confirmation. Check the installation before retrying.',
      };
    }
  } catch (error) {
    if (error.stdout?.trim() === 'inactive')
      return {
        ...job,
        status: 'interrupted',
        message: 'Update service is inactive. Verify the installation before retrying.',
      };
    return { ...job, uncertain: true };
  }
  return job;
}

function preflight(uid, available, installed, target) {
  if (uid !== 0)
    return 'This service lacks update permissions. Ask the server administrator to check the service account.';
  if (!available)
    return 'This installation needs the standard Linux updater and systemd. Check the server setup.';
  if (
    !version.test(installed) ||
    !version.test(target) ||
    target.localeCompare(installed, 'en', { numeric: true }) <= 0
  )
    return 'Check for a newer release first.';
}

let starting = false;
async function start(installed, target) {
  if (starting) return { error: 'An update is starting.', code: 409 };
  starting = true;
  try {
    const current = await readJob();
    if (current?.status === 'running') return { error: 'An update is already running.', code: 409 };
    const available = [
      script,
      '/usr/bin/systemd-run',
      '/usr/bin/systemctl',
      '/usr/bin/bash',
      '/run/systemd/system',
      '/opt/ip-manager/.git',
      '/usr/bin/flock',
    ].every((f) => fs.existsSync(f));
    const error = preflight(process.getuid?.(), available, installed, target);
    if (error) return { error, code: 409 };
    const job = {
      id: crypto.randomUUID(),
      installed,
      target,
      status: 'running',
      startedAt: new Date().toISOString(),
      step: 1,
      events: [],
    };
    record(job, stages[0]);
    save(job);
    try {
      await run(
        '/usr/bin/systemd-run',
        ['--no-block', '--collect', '--unit=' + unit, process.execPath, __filename, job.id],
        { timeout: 10000 },
      );
    } catch (error) {
      if (error.killed || error.code === 'ETIMEDOUT') return { ok: true, job }; // A late launch may still be in progress.
      job.status = 'failed';
      record(
        job,
        'Could not start the independent update service. Check systemd permissions and the service journal.',
      );
      save(job);
      return { error: job.message, code: 503 };
    }
    return { ok: true, job };
  } finally {
    starting = false;
  }
}

if (require.main === module)
  worker(process.argv[2]).catch(() => {
    process.exitCode = 1;
  });
module.exports = { start, readJob, progress, finish, preflight, stages };
