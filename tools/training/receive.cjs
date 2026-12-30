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
const mediaLimit = 32 * 1024 * 1024;
const pixelLimit = 64000000;
const grantsKeys = ['weight', 'measure', 'meal', 'mealPhotos', 'progressPhotos'];
const planKey = 'plans';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const canonicalName = stamp => '健身计划自动备份_' + stamp + '.json';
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
        ...fields(entry, ['name', 'part', 'unit', 'equipmentId', 'exerciseId', 'id', 'basis', 'variant', 'mode']),
        sets: entry.sets.map(set => ({
          ...fields(set, ['weight', 'reps', 'done', 'skipped', 'rir', 'afterRestReps', 'afterRestIncluded', 'seconds']),
          ...(set.actual?.afterRestReps == null ? {} : { actual: { afterRestReps: set.actual.afterRestReps } })
        }))
      }))
    })),
    ui: reviewFields(data.ui || {})
  };
}

function validatePlans(index) {
  if (!Array.isArray(index.plans) || !Array.isArray(index.logs)) throw issue('invalid_backup');
  const logs = new Map();
  for (const log of index.logs) {
    if (!object(log)) throw issue('invalid_backup');
    if (log.id == null) continue;
    if (!planId(log.id) || logs.has(log.id)) throw issue('invalid_backup');
    logs.set(log.id, log.date);
  }
  const ids = new Set();
  for (const plan of index.plans) {
    if (!object(plan) || !planId(plan.id) || ids.has(plan.id) || typeof plan.formal !== 'boolean' ||
        (plan.formal ? logs.get(plan.id) !== plan.date : logs.has(plan.id)) ||
        !object(plan.template) || plan.template.format !== 'form-atlas-template/1' ||
        !planId(plan.template.id) || !Number.isSafeInteger(plan.template.version) || plan.template.version < 1 ||
        typeof plan.template.name !== 'string' || !plan.template.name.trim() || plan.template.name.length > 512 ||
        !Array.isArray(plan.template.blocks) || !Array.isArray(plan.items)) throw issue('invalid_backup');
    Atlas.day(plan.date);
    ids.add(plan.id);
    const blocks = new Set(), original = new Set(), actual = new Set();
    for (const block of plan.template.blocks) {
      if (!object(block) || !planId(block.id) || blocks.has(block.id) || !Array.isArray(block.items))
        throw issue('invalid_backup');
      blocks.add(block.id);
      for (const item of block.items) {
        if (!object(item) || !planId(item.id) || original.has(item.id) ||
            (item.sets != null && !Array.isArray(item.sets))) throw issue('invalid_backup');
        original.add(item.id);
      }
    }
    for (const item of plan.items) {
      if (!object(item) || !planId(item.id) || actual.has(item.id) || !Array.isArray(item.sets) ||
          !item.sets.every(set => object(set) && planId(set.id))) throw issue('invalid_backup');
      actual.add(item.id);
    }
  }
}

function planId(id) {
  return typeof id === 'string' && id.length <= 96 && !!id.trim() && !/[\u0000-\u001f\u007f]/u.test(id);
}

function readTrainingIndex(bytes) {
  const index = decode(bytes);
  if (!object(index)) throw issue('invalid_backup');
  const v2 = index.format === 'form-atlas-training/2';
  const keys = v2 ? ['format', 'logs', 'ui', 'health', 'grants', 'publication', planKey] : ['format', 'logs', 'ui', 'health'];
  if ((!v2 && index.format !== 'form-atlas-training/1') ||
      Object.keys(index).some(key => !keys.includes(key))) throw issue('invalid_backup');
  const health = Object.hasOwn(index, 'health') ? normalizeHealth(index.health, true) : undefined;
  if (!v2) {
    if (health?.some(row => row.photos?.some(photo => typeof photo !== 'string'))) throw issue('invalid_backup');
    return { index, health };
  }
  if (Object.hasOwn(index, 'publication') &&
      (typeof index.publication !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(index.publication))) {
    throw issue('invalid_backup');
  }
  const grants = index.grants;
  if (!object(grants) || Object.keys(grants).some(key => key !== planKey && !grantsKeys.includes(key)) ||
      grantsKeys.some(key => !Object.hasOwn(grants, key) || typeof grants[key] !== 'boolean')) {
    throw issue('invalid_backup');
  }
  if ((Object.hasOwn(grants, planKey) && typeof grants[planKey] !== 'boolean') ||
      (grants[planKey] === true) !== Object.hasOwn(index, planKey)) throw issue('invalid_backup');
  if (grants[planKey] === true) validatePlans(index);
  const media = new Map();
  for (const row of health || []) {
    const allowed = row.kind === 'meal' ? grants.meal || grants.mealPhotos :
      grants[row.kind === 'progress' ? 'progressPhotos' : row.kind];
    if (!allowed ||
        (row.kind === 'meal' && ((row.photos.length && !grants.mealPhotos) || (row.note && !grants.meal))) ||
        (row.kind === 'progress' && (!row.photos.length || row.note))) throw issue('invalid_backup');
    for (const photo of row.photos || []) {
      if (!object(photo) || !/^[a-f0-9]{64}$/u.test(photo.sha256) ||
          !Number.isInteger(photo.bytes) || photo.bytes < 1 || photo.bytes > mediaLimit ||
          !Number.isInteger(photo.width) || !Number.isInteger(photo.height) ||
          photo.width < 1 || photo.height < 1 || photo.width * photo.height > pixelLimit ||
          !['original', 'compact', 'legacy'].includes(photo.quality)) throw issue('invalid_backup');
      const previous = media.get(photo.sha256);
      if (previous && (photo.bytes !== previous.bytes || photo.width !== previous.width ||
          photo.height !== previous.height)) throw issue('invalid_backup');
      media.set(photo.sha256, photo);
    }
  }
  return { index, health, media };
}

function jpegDimensions(bytes) {
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) throw issue('invalid_media');
  let dimensions;
  let entropy = false;
  for (let i = 2; i < bytes.length;) {
    if (entropy && bytes[i] !== 0xff) { i++; continue; }
    if (bytes[i++] !== 0xff) break;
    while (bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    if (entropy && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    if (marker === 0xd9 && entropy && dimensions && i === bytes.length) return dimensions;
    if (i + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(i);
    if (length < 2 || i + length >= bytes.length) break;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8 || dimensions) break;
      dimensions = {width: bytes.readUInt16BE(i + 5), height: bytes.readUInt16BE(i + 3)};
    }
    entropy = marker === 0xda;
    if (entropy && !dimensions) break;
    i += length;
  }
  throw issue('invalid_media');
}

function readMedia(inbox, photo) {
  if (!/^[a-f0-9]{64}$/u.test(photo.sha256)) throw issue('invalid_media');
  const file = path.join(inbox, 'atlas-media-' + photo.sha256 + '.bin');
  let bytes;
  try { bytes = readRegular(file, photo.bytes); }
  catch (error) {
    if (error.code === 'ENOENT') throw issue('missing_media');
    throw error;
  }
  if (bytes.length !== photo.bytes || digest(bytes) !== photo.sha256) throw issue('invalid_media');
  const {width, height} = jpegDimensions(bytes);
  if (width !== photo.width || height !== photo.height) throw issue('invalid_media');
  return bytes;
}

// Keep only verified file identity in memory. Queries reread and hash the requested photo.
let mediaCache = new Map();
function verifyMedia(inbox, media) {
  const verified = new Map();
  for (const [hash, photo] of media) {
    const file = path.join(inbox, 'atlas-media-' + hash + '.bin');
    let info;
    try { info = fs.lstatSync(file, {bigint: true}); }
    catch (error) {
      if (error.code === 'ENOENT') throw issue('missing_media');
      throw error;
    }
    const cached = mediaCache.get(file);
    if (!cached || !sameFile(cached.info, info) ||
        cached.bytes !== photo.bytes || cached.width !== photo.width || cached.height !== photo.height) {
      readMedia(inbox, photo);
      if (!sameFile(info, fs.lstatSync(file, {bigint: true}))) throw issue('settling');
    }
    verified.set(file, {...photo, info});
  }
  mediaCache = verified;
}

function validatedCandidate(file, stableAt, training) {
  const bytes = readRegular(file, maxBytes, stableAt);
  let data;
  let projected;
  let media;
  try {
    if (training) {
      const { index, health, media: refs } = readTrainingIndex(bytes);
      data = {version:4, exercises:[], logs:index.logs, ui:index.ui, health};
      if (index.grants?.[planKey] === true) data.plans = index.plans;
      if (refs) {
        data.grants = index.grants;
        media = refs;
      }
    } else {
      data = decode(bytes);
    }
    Atlas.parse(data);
    projected = project(data);
    if (training && data.plans !== undefined) projected.plansAuthorized = true;
    if (training && data.health !== undefined) {
      projected.health = data.health.map(({photos, ...row}) => ({...row, photoCount: photos?.length || 0}));
    }
    Atlas.parse(projected);
  } catch {
    throw issue('invalid_backup');
  }
  return {
    data: projected,
    media,
    snapshotSha256: digest(bytes),
    revision: digest(JSON.stringify(data))
  };
}

function checkAuthorizedSource(inbox, meta, out) {
  if (out && observedWatermark(out) > meta.sourceStamp) throw issue('source_changed');
  const before = newestBackup(inbox, Date.now());
  if (before.stamp !== meta.sourceStamp || before.matches.length !== 1 ||
      !before.matches[0].canonical || !meta.snapshotSha256) throw issue('source_changed');
}

function readAuthorizedIndex(inbox, meta, out) {
  checkAuthorizedSource(inbox, meta, out);
  const bytes = readRegular(path.join(inbox, canonicalName(meta.sourceStamp)), maxBytes);
  if (digest(bytes) !== meta.snapshotSha256) throw issue('source_changed');
  const decoded = readTrainingIndex(bytes);
  checkAuthorizedSource(inbox, meta, out);
  return decoded;
}

function readAuthorizedHealth(inbox, meta, out) {
  return readAuthorizedIndex(inbox, meta, out).health || [];
}

function readAuthorizedPlans(inbox, meta, out) {
  const {index} = readAuthorizedIndex(inbox, meta, out);
  if (index.grants?.[planKey] !== true) throw issue('source_changed');
  const sessions = new Map();
  const count = new Map();
  const dated = index.logs.map(log => ({...log, date: log.date || Atlas.localDay(log.startAt)}));
  for (const log of dated.sort((a,b) => a.date.localeCompare(b.date) ||
      (a.openedAt || a.startAt || 0)-(b.openedAt || b.startAt || 0))) {
    const ordinal = (count.get(log.date) || 0) + 1;
    count.set(log.date, ordinal);
    if (log.id) sessions.set(log.id, ordinal);
  }
  return {plans:index.plans, sessions};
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
  return fields(data, ['sourceStamp', 'revision', 'acceptedAt', 'snapshotSha256', 'healthRevoked']);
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
  return {...watermark(data._atlasReceiver), hasHealth:Object.hasOwn(data,'health'), hasPlans:data.plansAuthorized === true};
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

function observedWatermark(out) {
  try {
    const saved = decode(readRegular(path.join(out, 'watermark.json'), 128));
    if (!Number.isFinite(stampTime(saved.sourceStamp))) throw issue('invalid_watermark');
    return saved.sourceStamp;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return '';
  }
}

function markObserved(out, observed, accepted) {
  const saved = observedWatermark(out);
  const high = accepted && accepted > saved ? accepted : saved;
  if (observed && (!high || observed > high)) {
    atomicJson(out, 'watermark.json', {sourceStamp: observed}, 128);
    return observed;
  }
  return high;
}

function updateReceipt(directory, snapshotSha256) {
  if (!directory) return;
  const file = path.join(directory, 'atlas-receipt.json');
  if (!snapshotSha256) {
    try { fs.unlinkSync(file); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    return;
  }
  const value = {format: 'form-atlas-receipt/1', snapshotSha256};
  try {
    const old = decode(readRegular(file, 512));
    if (old.format === value.format && old.snapshotSha256 === snapshotSha256 &&
        Object.keys(old).length === 2) return;
  } catch (error) {
    if (error.receiverCode === 'unsafe_file') throw error;
  }
  atomicJson(directory, 'atlas-receipt.json', value, 512);
}

function scan(inbox, out, now = Date.now(), training = false, receipts) {
  const statusBefore = previousStatus(out);
  let conflictStamp = Number.isFinite(stampTime(statusBefore.conflictStamp)) ? statusBefore.conflictStamp : null;
  let current = null;
  let last = statusBefore.last;
  let state = 'io_error';
  let reason = 'current_unavailable';
  let observedStamp = null;
  let receiptHash;
  try {
    current = readCurrent(out);
    if ((!current && (last || statusBefore.damaged)) || (current && last &&
        (last.sourceStamp > current.sourceStamp || (last.sourceStamp === current.sourceStamp &&
          last.revision !== current.revision)))) throw issue('current_unavailable');
    last = current;

    const inboxStat = fs.lstatSync(inbox);
    if (!inboxStat.isDirectory() || inboxStat.isSymbolicLink()) throw issue('unsafe_file');
    const realInbox = fs.realpathSync(inbox);
    separate(realInbox, out);
    const candidate = newestBackup(realInbox, now);
    observedStamp = candidate.stamp;
    if (candidate.future) throw issue('future_stamp');
    const highStamp = training ? markObserved(out, candidate.stamp, last?.sourceStamp) : last?.sourceStamp;
    if (!candidate.stamp || (highStamp && candidate.stamp < highStamp)) {
      if (training && (current?.hasHealth || current?.hasPlans)) {
        const data = decode(readRegular(path.join(out,'current.json'),maxBytes));
        delete data.health;
        delete data.plansAuthorized;
        data._atlasReceiver.healthRevoked = true;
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
      const [{ revision, data, media, snapshotSha256 }] = snapshots;
      if (!candidate.matches.some(item => item.canonical) ||
          snapshots.some(s => s.revision !== revision) ||
          (last && candidate.stamp === last.sourceStamp && last.revision !== revision)) {
        conflictStamp = candidate.stamp;
        throw issue('same_second_conflict');
      }
      if (media) {
        verifyMedia(realInbox, media);
        // Check again before acknowledging the raw index. A newer index can arrive during media validation.
        readAuthorizedHealth(realInbox, {sourceStamp: candidate.stamp, snapshotSha256});
      }
      const isNew = !last || candidate.stamp > last.sourceStamp;
      if (isNew || (training && !last.snapshotSha256 && !last.healthRevoked)) {
        const accepted = { sourceStamp: candidate.stamp, revision, acceptedAt: new Date(now).toISOString() };
        if (training) accepted.snapshotSha256 = snapshotSha256;
        atomicJson(out, 'current.json', { ...data, _atlasReceiver: accepted }, maxBytes);
        current = last = accepted;
        reason = 'accepted';
      } else {
        reason = 'duplicate';
      }
      if (media && !last.healthRevoked && last.snapshotSha256 === snapshotSha256) receiptHash = snapshotSha256;
      if (conflictStamp && last.sourceStamp > conflictStamp) conflictStamp = null;
      state = 'ready';
    }
  } catch (error) {
    reason = error.receiverCode || 'filesystem_or_current_error';
    if (reason === 'same_second_conflict') state = 'conflict';
    else if (['settling', 'missing_media', 'source_changed'].includes(reason)) state = 'waiting';
    else if (['future_stamp', 'invalid_stamp', 'invalid_backup', 'invalid_media', 'file_size', 'unsafe_file'].includes(reason)) state = 'invalid';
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
  if (training) updateReceipt(receipts, receiptHash);
  return status;
}

function argsOf(args) {
  const options = Object.create(null);
  while (args.length) {
    const flag = args.shift();
    if (!['--inbox', '--out', '--once', '--training', '--receipts'].includes(flag) || Object.hasOwn(options, flag)) throw issue('usage');
    options[flag] = flag === '--once' || flag === '--training' ? true : args.shift();
    if (!options[flag] || (typeof options[flag] === 'string' && options[flag].startsWith('--'))) throw issue('usage');
  }
  if (!options['--inbox'] || !options['--out']) throw issue('usage');
  if (options['--receipts'] && !options['--training']) throw issue('usage');
  return { inbox: path.resolve(options['--inbox']), out: path.resolve(options['--out']),
    once: options['--once'], training: options['--training'],
    receipts: options['--receipts'] && path.resolve(options['--receipts']) };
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
    if (options.receipts) {
      const receiptDir = fs.lstatSync(options.receipts);
      if (!receiptDir.isDirectory() || receiptDir.isSymbolicLink()) throw issue('unsafe_file');
      const realReceipts = fs.realpathSync(options.receipts);
      separate(resolveExistingParent(options.inbox), realReceipts);
      separate(options.out, realReceipts);
      options.receipts = realReceipts;
    }
  } catch (error) {
    const reason = error.receiverCode || 'directory_error';
    process.stderr.write('receiver: ' + reason + '\n');
    if (reason === 'usage') process.stderr.write('node receive.cjs --inbox DIR --out DIR [--once] [--training [--receipts DIR]]\n');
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
        const { state, reason, freshness } = scan(options.inbox, options.out, Date.now(), options.training, options.receipts);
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
module.exports = { scan, readMedia, readAuthorizedHealth, readAuthorizedPlans, readRegular };
