'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {scan} = require('./receive.cjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-media-test-'));
const [inbox, out, receipts] = ['Inbox', 'Private', 'Receipts'].map(name => path.join(root, name));
for (const dir of [inbox, out, receipts]) fs.mkdirSync(dir);

const jpeg = Buffer.from(fs.readFileSync(path.join(__dirname, 'synthetic-pixel.txt'), 'utf8'), 'base64');
const digest = value => createHash('sha256').update(value).digest('hex');
const photo = {sha256:digest(jpeg), bytes:jpeg.length, width:1, height:1, quality:'original'};
const mediaName = sha256 => path.join(inbox, 'atlas-media-' + sha256 + '.bin');
const media = mediaName(photo.sha256);
const receipt = path.join(receipts, 'atlas-receipt.json');
const stampStart = Date.now() - 60_000;
const pad = n => String(n).padStart(2, '0');
const day = d => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const date = day(new Date(stampStart));
const snapshot = {
  format:'form-atlas-training/2', publication:require('node:crypto').randomUUID(), logs:[], ui:{},
  grants:{weight:true, measure:false, meal:false, mealPhotos:true, progressPhotos:true},
  health:[
    {id:'e', kind:'meal', at:date + 'T08:00', mealType:'meal', photos:[photo, photo]},
    {id:'p', kind:'progress', at:date + 'T08:01', pose:'side', photos:[photo]},
    {id:'l', kind:'progress', at:date + 'T08:02', pose:'sideLeft', photos:[photo]},
    {id:'r', kind:'progress', at:date + 'T08:03', pose:'sideRight', photos:[photo]}
  ]
};
function save(second, data) {
  const d = new Date(stampStart + second * 1000);
  const stamp = day(d).replaceAll('-','') + '_' + [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join('');
  const file = path.join(inbox, '健身计划自动备份_' + stamp + '.json');
  const raw = Buffer.from(JSON.stringify(data));
  fs.writeFileSync(file, raw);
  fs.utimesSync(file, d, d);
  return {file, raw};
}
const tick = () => scan(inbox, out, Date.now(), true, receipts);
function query(name, args) {
  const messages = [
    {method:'initialize', id:1, params:{protocolVersion:'2025-06-18'}},
    {method:'notifications/initialized'},
    {method:'tools/call', id:2, params:{name, arguments:args}}
  ];
  const input = messages.map(msg => JSON.stringify({jsonrpc:'2.0', ...msg})).join('\n') + '\n';
  const output = execFileSync(process.execPath, [path.join(__dirname, 'live.cjs'),
    '--out', out, '--days', '92', '--training'], {input, encoding:'utf8'});
  return JSON.parse(output.trim().split('\n').at(-1)).result;
}
const records = kind => query('health_records', {from:date, to:date, kind});
const image = source => query('health_photo', {recordId:'p', index:1, source});
const noReceipt = () => assert(!fs.existsSync(receipt));
try {
  const first = save(1, snapshot);
  assert.equal(tick().reason, 'missing_media');
  noReceipt();
  fs.writeFileSync(media, jpeg);
  assert.equal(tick().reason, 'accepted');
  assert.deepEqual(JSON.parse(fs.readFileSync(receipt)), {
    format:'form-atlas-receipt/1', snapshotSha256:digest(first.raw)
  });
  const {rows, snapshot:{source}} = records('meal').structuredContent;
  assert.equal(rows[0].photoCount, 2);
  assert(!Object.hasOwn(rows[0], 'photos'));
  assert.deepEqual(Object.fromEntries(records('progress').structuredContent.rows.map(row => [row.id, row.pose])),
    {p:'side', l:'sideLeft', r:'sideRight'});
  assert.equal(image(source).content.find(x => x.type === 'image').data, jpeg.toString('base64'));
  const current = fs.readFileSync(path.join(out,'current.json'), 'utf8');
  assert(!current.includes(photo.sha256) && !current.includes(jpeg.toString('base64')));
  fs.unlinkSync(media);
  assert(image(source).isError);
  assert.equal(tick().reason, 'missing_media');
  noReceipt();
  fs.writeFileSync(media, jpeg);
  assert.equal(tick().reason, 'duplicate');

  const invalid = structuredClone(snapshot);
  invalid.health[1].photos[0].width = 2;
  invalid.health[0].photos.forEach(ref => {ref.width = 2;});
  const invalidIndex = save(2, invalid);
  assert(image(source).isError);
  assert.equal(tick().reason, 'invalid_media');
  noReceipt();
  fs.unlinkSync(invalidIndex.file);
  assert.equal(tick().reason, 'older_ignored');
  assert(image(source).isError);

  const revoke = {...snapshot, grants:{...snapshot.grants, mealPhotos:false, progressPhotos:false}, health:[]};
  const replacement = save(3, revoke);
  assert.equal(tick().reason, 'accepted');
  assert.deepEqual(records('progress').structuredContent.rows, []);
  assert(image(source).isError);
  assert.equal(JSON.parse(fs.readFileSync(receipt)).snapshotSha256, digest(replacement.raw));
  assert(fs.existsSync(media));
  fs.unlinkSync(replacement.file);
  assert.equal(tick().reason, 'older_ignored');
  noReceipt();
  assert(image(source).isError);

  const unsafe = save(4, snapshot);
  const corrupt = Buffer.from(jpeg);
  corrupt[corrupt.length - 3] ^= 1;
  fs.writeFileSync(media, corrupt);
  assert.equal(tick().reason, 'invalid_media');
  noReceipt();
  fs.unlinkSync(media);
  fs.mkdirSync(media);
  assert.equal(tick().reason, 'unsafe_file');
  noReceipt();
  fs.rmdirSync(media);
  fs.writeFileSync(media, jpeg);
  const hardlink = path.join(root, 'linked.bin');
  try {
    fs.linkSync(media, hardlink);
  } catch (error) {
    if (!['EPERM', 'ENOTSUP'].includes(error.code)) throw error;
    console.log('SKIP: filesystem blocked creating a hard link');
  }
  if (fs.existsSync(hardlink)) {
    assert.equal(tick().reason, 'unsafe_file');
    noReceipt();
    fs.unlinkSync(hardlink);
  }
  assert.equal(tick().reason, 'accepted');
  assert.equal(JSON.parse(fs.readFileSync(receipt)).snapshotSha256, digest(unsafe.raw));

  const unauthorized = structuredClone(snapshot);
  unauthorized.grants.mealPhotos = false;
  unauthorized.health[0].note = 'Unauthorized';
  save(5, unauthorized);
  assert.equal(tick().reason, 'invalid_backup');
  noReceipt();
  const traversal = structuredClone(snapshot);
  traversal.health[1].photos[0].sha256 = '../outside';
  save(6, traversal);
  assert.equal(tick().reason, 'invalid_backup');
  noReceipt();
  const oversized = structuredClone(snapshot);
  oversized.health[1].photos[0].bytes = 32 * 1024 * 1024 + 1;
  save(7, oversized);
  assert.equal(tick().reason, 'invalid_backup');
  noReceipt();
  const tooManyPixels = structuredClone(snapshot);
  tooManyPixels.health[1].photos[0].width = 8000;
  tooManyPixels.health[1].photos[0].height = 8001;
  save(8, tooManyPixels);
  assert.equal(tick().reason, 'invalid_backup');
  noReceipt();
  save(9, {format:'form-atlas-training/1', logs:[], ui:{}});
  assert.equal(tick().reason, 'accepted');
  noReceipt();
  console.log('PASS: v2 media retry, raw index receipt, deduplication, on-demand MCP, revocation, replay, corruption, links, paths, and legacy receipt isolation');
} finally {
  fs.rmSync(root, {recursive:true, force:true});
}
