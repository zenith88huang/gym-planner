'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const Atlas = require('./atlas.js');
const {normalizeHealth} = require('../../health-data.js');

const pattern = /^健身计划自动备份_(\d{8}_\d{6})( \(\d+\))?\.json$/u;
const stampPattern = /^\d{8}_\d{6}$/u;
const maxBytes = 16 * 1024 * 1024;
const settleMs = 2000;
const pollMs = 5000;
const freshnessMs = 24 * 3600 * 1000;
const futureMs = 5 * 60 * 1000;
const temporary = /^\.atlas-receiver-[0-9a-f-]{36}\.tmp$/u;
const ticketPattern = /^\.atlas-receiver-lock-([1-9]\d{0,9})-[0-9a-f-]{36}$/u;
const proposalPattern = /^\.atlas-receiver-prelock-([1-9]\d{0,9})-[0-9a-f-]{36}$/u;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function issue(code) {
  const error = new Error(code);
  error.receiverCode = code;
  return error;
}

function stampTime(stamp) {
  if (typeof stamp !== 'string' || !stampPattern.test(stamp)) return NaN;
  const fields = [stamp.slice(0, 4), stamp.slice(4, 6), stamp.slice(6, 8),
    stamp.slice(9, 11), stamp.slice(11, 13), stamp.slice(13, 15)].map(Number);
  const [y, m, d, h, min, s] = fields;
  const dt = new Date(y, m - 1, d, h, min, s);
  const actual = [dt.getFullYear(), dt.getMonth() + 1, dt.getDate(),
    dt.getHours(), dt.getMinutes(), dt.getSeconds()];
  return actual.every((value, index) => value === fields[index]) ? dt.valueOf() : NaN;
}

function sameFile(a, b) {
  return b.isFile() && b.nlink === 1n && a.ino === b.ino && a.dev === b.dev &&
    a.size === b.size && a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
}

function readRegular(file, limit, stableAt) {
  const a = fs.lstatSync(file, { bigint: true });
  if (!a.isFile() || a.nlink !== 1n) throw issue('unsafe_file');
  if (a.size < 1n || a.size > BigInt(limit)) throw issue('file_size');
  if (stableAt !== undefined && Number(a.mtimeMs) > stableAt) throw issue('settling');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    if (!sameFile(a, fs.fstatSync(fd, { bigint: true }))) throw issue('settling');
    const buffer = Buffer.alloc(Number(a.size) + 1);
    let used = 0;
    while (used < buffer.length) {
      const n = fs.readSync(fd, buffer, used, buffer.length - used, null);
      if (!n) break;
      used += n;
    }
    if (used !== Number(a.size) || !sameFile(a, fs.fstatSync(fd, { bigint: true })) ||
        !sameFile(a, fs.lstatSync(file, { bigint: true }))) throw issue('settling');
    return buffer.subarray(0, used);
  } finally {
    fs.closeSync(fd);
  }
}

function decode(bytes) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

function fields(record, names) {
  if (!object(record)) throw issue('invalid_backup');
  return Object.fromEntries(names.filter(name => Object.hasOwn(record, name)).map(name => [name, record[name]]));
}

function reviewFields(ui) {
  const mappings = ui.reviewMappings ?? {};
  const muscles = ui.reviewCustomMuscles ?? {};
  if (!object(mappings) || !object(muscles)) throw issue('invalid_backup');
  return {
    reviewMappings: Object.fromEntries(Object.entries(mappings).filter(([, v]) => object(v)).map(([key, value]) =>
      [key, Object.fromEntries(['primary', 'secondary'].filter(k => Array.isArray(value[k])).map(k =>
        [k, value[k].filter(id => typeof id === 'string')]))])),
    reviewCustomMuscles: Object.fromEntries(Object.entries(muscles).filter(([, v]) => typeof v === 'string'))
  };
}

function project(data) {
  if (!object(data) || data.version !== 4 || !Array.isArray(data.logs) ||
      !Array.isArray(data.exercises) || (data.ui != null && !object(data.ui))) throw issue('invalid_backup');
  return {
    version: 4,
    exercises: data.exercises.map(exercise => fields(exercise, ['id', 'name', 'part'])),
    logs: data.logs.map(log => ({
      ...fields(log, ['date', 'startAt', 'openedAt', 'durationMin', 'durationCapped']),
      entries: log.entries.map(entry => ({
        ...fields(entry, ['name', 'part', 'unit', 'equipmentId', 'exerciseId', 'id']),
        sets: entry.sets.map(set => ({
          ...fields(set, ['weight', 'reps', 'done', 'skipped', 'rir', 'afterRestReps']),
          ...(set.actual?.afterRestReps == null ? {} : { actual: { afterRestReps: set.actual.afterRestReps } })
        }))
      }))
    })),
    ui: reviewFields(data.ui || {})
  };
}

function validatedCandidate(file, stableAt, training) {
  const bytes = readRegular(file, maxBytes, stableAt);
  let data;
  let projected;
  try {
    data = decode(bytes);
    if (training) {
      if (data.format !== 'form-atlas-training/1' ||
          Object.keys(data).some(k=>!['format','logs','ui','health'].includes(k))) throw issue('invalid_backup');
      const health = Object.hasOwn(data,'health') ? normalizeHealth(data.health,true) : undefined;
      data = {version:4, exercises:[], logs:data.logs, ui:data.ui, health};
    }
    Atlas.parse(data);
    projected = project(data);
    if (training && data.health !== undefined) projected.health = data.health;
    Atlas.parse(projected);
  } catch {
    throw issue('invalid_backup');
  }
  return {
    data: projected,
    revision: createHash('sha256').update(JSON.stringify(data)).digest('hex')
  };
}

function atomicJson(directory, name, data, limit) {
  const body = JSON.stringify(data) + '\n';
  if (Buffer.byteLength(body) > limit) throw issue('file_size');
  const temp = path.join(directory, '.atlas-receiver-' + randomUUID() + '.tmp');
  let fd;
  try {
    fd = fs.openSync(temp, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, body, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, path.join(directory, name));
  } finally {
    if (fd !== undefined && fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function watermark(data) {
  if (!object(data) || !Number.isFinite(stampTime(data.sourceStamp)) ||
      typeof data.revision !== 'string' || !/^[a-f0-9]{64}$/u.test(data.revision) ||
      typeof data.acceptedAt !== 'string' || !Number.isFinite(Date.parse(data.acceptedAt))) {
    throw issue('invalid_watermark');
  }
  return fields(data, ['sourceStamp', 'revision', 'acceptedAt']);
}

function readCurrent(directory) {
  let bytes;
  try {
    bytes = readRegular(path.join(directory, 'current.json'), maxBytes);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const data = decode(bytes);
  Atlas.parse(data);
  return {...watermark(data._atlasReceiver), hasHealth:Object.hasOwn(data,'health')};
}

function previousStatus(out) {
  try {
    const status = decode(readRegular(path.join(out, 'status.json'), 8192));
    if (status.version !== 1) throw issue('invalid_status');
    if (status.sourceStamp === null) return { last: null, conflictStamp: status.conflictStamp };
    return { last: watermark(status), conflictStamp: status.conflictStamp };
  } catch (error) {
    if (error.code === 'ENOENT') return { last: null, conflictStamp: null };
    return { last: null, conflictStamp: null, damaged: true };
  }
}

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return !relative || (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..');
}

function separate(inbox, out) {
  if (contains(inbox, out) || contains(out, inbox)) throw issue('overlapping_directories');
}

function resolveExistingParent(directory) {
  try {
    return fs.realpathSync(directory);
  } catch (error) {
    if (error.code !== 'ENOENT' || path.dirname(directory) === directory) throw error;
    return path.join(resolveExistingParent(path.dirname(directory)), path.basename(directory));
  }
}

function newestBackup(inbox, now) {
  let stamp = null;
  let matches = [];
  let invalidName = false;
  for (const name of fs.readdirSync(inbox)) {
    const match = pattern.exec(name);
    if (!match) continue;
    if (!Number.isFinite(stampTime(match[1]))) {
      invalidName = true;
      continue;
    }
    if (stamp !== null && match[1] < stamp) continue;
    if (match[1] !== stamp) {
      stamp = match[1];
      matches = [];
    }
    matches.push({ name, canonical: !match[2] });
  }
  return { stamp, matches, invalidName, future: stampTime(stamp) > now + futureMs };
}

function scan(inbox, out, now = Date.now(), training = false) {
  const statusBefore = previousStatus(out);
  let conflictStamp = Number.isFinite(stampTime(statusBefore.conflictStamp)) ? statusBefore.conflictStamp : null;
  let current = null;
  let last = statusBefore.last;
  let state = 'io_error';
  let reason = 'current_unavailable';
  let observedStamp = null;
  try {
    current = readCurrent(out);
    if ((!current && (last || statusBefore.damaged)) || (current && last &&
        (last.sourceStamp > current.sourceStamp || (last.sourceStamp === current.sourceStamp &&
          last.revision !== current.revision)))) throw issue('current_unavailable');
    last = current;

    const realInbox = fs.realpathSync(inbox);
    separate(realInbox, out);
    const candidate = newestBackup(realInbox, now);
    observedStamp = candidate.stamp;
    if (candidate.future) throw issue('future_stamp');
    if (!candidate.stamp || (last && candidate.stamp < last.sourceStamp)) {
      if (training && current?.hasHealth) {
        const data = decode(readRegular(path.join(out,'current.json'),maxBytes));
        delete data.health;
        atomicJson(out,'current.json',data,maxBytes);
      }
      const blocked = conflictStamp && (!last || conflictStamp >= last.sourceStamp);
      if (blocked) throw issue('same_second_conflict');
      if (!last && candidate.invalidName) throw issue('invalid_stamp');
      state = last ? 'ready' : 'waiting';
      reason = candidate.stamp ? 'older_ignored' : 'no_candidate';
    } else {
      if ((conflictStamp && candidate.stamp <= conflictStamp) ||
          (!candidate.matches.some(item => item.canonical) && candidate.matches.length === 1)) {
        if (!conflictStamp || candidate.stamp > conflictStamp) conflictStamp = candidate.stamp;
        throw issue('same_second_conflict');
      }
      const snapshots = candidate.matches.map(item =>
        validatedCandidate(path.join(realInbox, item.name), now - settleMs, training));
      const [{ revision, data }] = snapshots;
      if (!candidate.matches.some(item => item.canonical) ||
          snapshots.some(s => s.revision !== revision) ||
          (last && candidate.stamp === last.sourceStamp && last.revision !== revision)) {
        conflictStamp = candidate.stamp;
        throw issue('same_second_conflict');
      }
      if (!last || candidate.stamp > last.sourceStamp) {
        const accepted = { sourceStamp: candidate.stamp, revision, acceptedAt: new Date(now).toISOString() };
        atomicJson(out, 'current.json', { ...data, _atlasReceiver: accepted }, maxBytes);
        current = last = accepted;
        reason = 'accepted';
      } else {
        reason = 'duplicate';
      }
      if (conflictStamp && last.sourceStamp > conflictStamp) conflictStamp = null;
      state = 'ready';
    }
  } catch (error) {
    reason = error.receiverCode || 'filesystem_or_current_error';
    if (reason === 'same_second_conflict') state = 'conflict';
    else if (reason === 'settling') state = 'waiting';
    else if (['future_stamp', 'invalid_stamp', 'invalid_backup', 'file_size', 'unsafe_file'].includes(reason)) state = 'invalid';
  }
  const expires = current ? stampTime(current.sourceStamp) + freshnessMs : NaN;
  const status = {
    version: 1,
    state,
    reason,
    freshness: state === 'ready' && current ? (now < expires ? 'fresh' : 'stale') : 'unknown',
    sourceStamp: last?.sourceStamp ?? null,
    revision: last?.revision ?? null,
    acceptedAt: last?.acceptedAt ?? null,
    checkedAt: new Date(now).toISOString(),
    expiresAt: Number.isFinite(expires) ? new Date(expires).toISOString() : null,
    observedStamp,
    conflictStamp
  };
  atomicJson(out, 'status.json', status, 8192);
  return status;
}

function argsOf(args) {
  const options = Object.create(null);
  while (args.length) {
    const flag = args.shift();
    if (!['--inbox', '--out', '--once', '--training'].includes(flag) || Object.hasOwn(options, flag)) throw issue('usage');
    options[flag] = flag === '--once' || flag === '--training' ? true : args.shift();
    if (!options[flag] || (typeof options[flag] === 'string' && options[flag].startsWith('--'))) throw issue('usage');
  }
  if (!options['--inbox'] || !options['--out']) throw issue('usage');
  return { inbox: path.resolve(options['--inbox']), out: path.resolve(options['--out']), once: options['--once'], training: options['--training'] };
}

function processIdentity(pid) {
  if (process.platform === 'win32') {
    const response = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      "(Get-Process -Id " + pid + " -ErrorAction Stop).StartTime.ToUniversalTime().Ticks"],
    { encoding: 'utf8', windowsHide: true, timeout: 3000 });
    const ticks = response.stdout?.trim();
    return response.status === 0 && /^\d{15,20}$/u.test(ticks) ? ticks : null;
  }
  if (process.platform === 'linux') {
    try {
      const boot = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
      const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
      return boot + ':' + stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
    } catch {
      return null;
    }
  }
  return null;
}

function ticketIsActive(file, pid) {
  try {
    process.kill(pid, 0);
  } catch (error) {
    return error.code !== 'ESRCH';
  }
  try {
    const owner = readRegular(file, 128).toString('utf8');
    if (!owner || !/^[a-f0-9:-]+$/u.test(owner)) return true;
    const identity = processIdentity(pid);
    return identity === null || identity === owner;
  } catch (error) {
    return error.code !== 'ENOENT';
  }
}

function exclusiveScan(out, identity, work) {
  const ownName = '.atlas-receiver-lock-' + process.pid + '-' + randomUUID();
  const ownFile = path.join(out, ownName);
  const proposed = path.join(out, ownName.replace('-lock-', '-prelock-'));
  const fd = fs.openSync(proposed, 'wx', 0o600);
  let active = false;
  try {
    try {
      fs.writeFileSync(fd, identity || '', 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(proposed, ownFile);
    active = true;
    for (const name of fs.readdirSync(out)) {
      const match = ticketPattern.exec(name);
      if (name === ownName || !match) continue;
      const file = path.join(out, name);
      if (ticketIsActive(file, Number(match[1]))) throw issue('receiver_locked');
      try { fs.unlinkSync(file); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    work();
  } finally {
    fs.unlinkSync(active ? ownFile : proposed);
  }
}

function run() {
  let options;
  try {
    options = argsOf(process.argv.slice(2));
    separate(options.inbox, options.out);
    separate(resolveExistingParent(options.inbox), resolveExistingParent(options.out));
    fs.mkdirSync(options.out, { recursive: true, mode: 0o700 });
    options.out = fs.realpathSync(options.out);
  } catch (error) {
    const reason = error.receiverCode || 'directory_error';
    process.stderr.write('receiver: ' + reason + '\n');
    if (reason === 'usage') process.stderr.write('node receive.cjs --inbox DIR --out DIR [--once]\n');
    process.exitCode = 2;
    return;
  }

  const identity = processIdentity(process.pid);
  function tick() {
    try {
      exclusiveScan(options.out, identity, () => {
        for (const name of fs.readdirSync(options.out)) {
          const file = path.join(options.out, name);
          const proposal = proposalPattern.exec(name);
          if (temporary.test(name) || (proposal && !ticketIsActive(file, Number(proposal[1])))) {
            try { fs.unlinkSync(file); }
            catch (error) { if (error.code !== 'ENOENT') throw error; }
          }
        }
        const { state, reason, freshness } = scan(options.inbox, options.out, Date.now(), options.training);
        if (options.once) {
          process.stdout.write(JSON.stringify({ state, reason, freshness }) + '\n');
          process.exitCode = ['ready', 'waiting'].includes(state) ? 0 : 1;
        }
      });
    } catch (error) {
      const reason = error.receiverCode || 'output_unavailable';
      process.stderr.write('receiver: ' + reason + '\n');
      if (options.once) process.exitCode = 1;
    }
  }
  tick();
  if (!options.once) setInterval(tick, pollMs);
}

if (require.main === module) run();
module.exports = { scan };
