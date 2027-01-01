// Exercise the complete template inbox route using only synthetic fixtures.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { webcrypto } = require("node:crypto");
const { JSDOM } = require("jsdom");

const read = file => fs.readFileSync(path.join(__dirname, file), "utf8");
const html = read("index.html");
const source = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => read(match[1])).join("\n;\n");
const library = [
  { id: "atlas-test-body", name: "合成计次", part: "肩", unit: "kg", py: "hcjc", order: 0 },
  { id: "atlas-test-local", name: "本机合成映射", part: "肩", unit: "kg", py: "bjhcys", order: 1 }
];
const templates = ["甲 <b>字面</b>", "乙", "丙", "丁"].map((name, index) => ({
  format: "form-atlas-template/1", id: "synthetic-delivery-" + index, version: 1, name: "批次 " + name,
  blocks: [{ id: "synthetic-block", name: "合成区块", items: [
    { id: "same-name", name: "合成计次", role: "work", mode: "body", sets: [{ reps: 8 }] },
    { id: "unknown", name: "合成原名称", role: "posture", mode: "time", sets: [{ seconds: 10 }] }
  ] }]
}));
let stored = JSON.stringify({ version: 4, exercises: library, logs: [], draft: null, ui: { part: "肩" } });
let dom;
let counts;
let saveAllowed = true;
const errors = [];
const windows = [];

function mount(native) {
  dom = new JSDOM(html, { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom;
  windows.push(window);
  window.TextEncoder = TextEncoder;
  Object.defineProperty(window.crypto, "subtle", { value: webcrypto.subtle });
  window.addEventListener("error", event => errors.push(String(event.error)));
  counts = { scans: [], pick: 0, forget: 0, saves: 0 };
  if (native) window.AndroidBridge = {
    loadData: () => stored,
    saveData: text => {
      counts.saves++;
      if (saveAllowed) stored = text;
      return saveAllowed;
    },
    scanPlanFolder: token => counts.scans.push(token),
    pickPlanFolder: () => { counts.pick++; },
    forgetPlanFolder: () => { counts.forget++; }
  };
  else window.localStorage.setItem("gymPlanner.v1", stored);
  window.eval(source + "\nwindow.readDeliveryTestState = () => state;");
}

function find(selector) { return dom.window.document.querySelector(selector); }
function get(selector) { const node = find(selector); assert.ok(node, selector); return node; }
function click(selector) { get(selector).click(); }
function tpl(action) { click('[data-tpl="' + action + '"]'); }
function response(token, status, text = "") { dom.window.__planFolderResult(token, status, text); }
function statusText() { return get(".tpl-delivery-entry [role=status]").textContent; }
function storedState() { return JSON.parse(stored); }
function appState() { return dom.window.readDeliveryTestState(); }
function makeBatch(input) {
  dom.window.deliveryFixture = JSON.stringify(input);
  return dom.window.eval("createDelivery(JSON.parse(deliveryFixture))");
}
function openInbox(fromDraft = false) {
  click("#startBtn");
  if (fromDraft) click('[data-act="restart"]');
  click("#openTemplates");
}
function waitFor(done) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    function check() {
      if (done()) resolve();
      else if (Date.now() - start > 2000) reject(new Error("DOM condition timed out"));
      else setTimeout(check, 5);
    }
    check();
  });
}
function waitForScan() { return waitFor(() => counts.scans.length > 0); }
function scanned(status, text) { response(counts.scans.at(-1), status, text); }
function ready() { return waitFor(() => find('[data-tpl="delivery-open"]')); }
function countVersions(id) { return storedState().templates.filter(template => template.id === id).length; }

async function openFirst() {
  const details = get('[data-delivery-row="0"]');
  details.open = true;
  await waitFor(() => details.querySelector(".tpl-delivery-detail h2"));
  return details;
}

function chooseMapping(id) {
  const select = get('[data-delivery-row="0"] [data-delivery-item="unknown"] select');
  select.value = id;
  select.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
}

function giveBrowserFile(value, name = "synthetic-delivery.json") {
  const input = get("#tplDeliveryFile");
  const file = new dom.window.File([value], name, { type: "application/json" });
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  input.dispatchEvent(new dom.window.Event("change"));
}

async function run() {
  mount(true);
  const original = await makeBatch(templates);
  openInbox();
  await waitForScan();
  assert.match(statusText(), /正在检查/);
  scanned("unbound");
  tpl("delivery-folder");
  response("", "cancelled");
  assert.equal(counts.pick, 1);
  assert.match(statusText(), /取消/);
  tpl("delivery-folder");
  response("", "bound");
  assert.equal(counts.scans.length, 2);
  response(counts.scans[0], "ok", original);
  assert.match(statusText(), /正在检查/);
  scanned("ok", original.slice(0, -1));
  await waitFor(() => statusText().includes("校验"));
  assert.equal(appState().templates.length, 0);
  tpl("delivery-scan");
  scanned("ok", original);
  await ready();
  assert.match(statusText(), /4 份待接收/);
  tpl("delivery-open");
  assert.equal(dom.window.document.querySelectorAll(".tpl-delivery-template").length, 4);
  assert.match(get('[data-delivery-row="0"] summary').textContent, /甲 <b>字面<\/b>/);
  assert.equal(find('[data-delivery-row="0"] summary b'), null);
  let details = await openFirst();
  assert.match(details.querySelector("summary").textContent, /1 项待匹配/);
  assert.equal(details.querySelector('[data-delivery-item="same-name"] select').value, library[0].id);
  chooseMapping(library[1].id);
  assert.match(details.querySelector("summary").textContent, /动作已匹配/);
  assert.equal(dom.window.__androidBack(), true);
  assert.equal(appState().templates.length, 0);
  tpl("delivery-open");
  details = await openFirst();
  assert.equal(details.querySelector('[data-delivery-item="unknown"] select').value, "");
  chooseMapping(library[1].id);
  saveAllowed = false;
  tpl("delivery-confirm");
  await waitFor(() => get("[data-delivery-notice]").textContent.includes("保存失败"));
  assert.equal(appState().templates.length, 0);
  assert.equal(appState().deliveryReceipts?.length || 0, 0);
  assert.equal(details.querySelector('[data-delivery-item="unknown"] select').value, library[1].id);
  saveAllowed = true;
  const accept = get('[data-tpl="delivery-confirm"]');
  accept.click();
  accept.click();
  await waitFor(() => find(".tpl-delivery-entry"));
  assert.equal(counts.saves, 2);
  assert.match(statusText(), /已接收 4 份模板/);
  assert.equal(get("#tplBack").disabled, false);
  assert.equal(storedState().templates.length, 4);
  assert.deepEqual(storedState().templates[0].blocks[0].items.map(item => item.exerciseId), library.map(ex => ex.id));
  assert.equal(storedState().templates[1].blocks[0].items[1].exerciseId, undefined);
  assert.equal(storedState().logs.length, 0);

  click('[data-tpl="preview"][data-id="synthetic-delivery-0"]');
  tpl("start");
  const draft = storedState().draft;
  assert.equal(draft.plan.template.version, 1);
  click('[data-act="restart"]');
  click("#openTemplates");
  const update = { ...templates[0], version: 2, cue: "合成更新提示" };
  const next = await makeBatch([update, templates[1]]);
  scanned("ok", next);
  await ready();
  tpl("delivery-open");
  details = await openFirst();
  assert.match(details.querySelector("summary").textContent, /更新（本机 v1）/);
  assert.match(details.querySelector(".tpl-diff").textContent, /合成更新提示/);
  assert.match(get('[data-delivery-row="1"] summary').textContent, /内容相同/);
  tpl("delivery-confirm");
  await waitFor(() => find(".tpl-delivery-entry"));
  assert.equal(countVersions(update.id), 2);
  assert.deepEqual(storedState().draft, draft);

  mount(true);
  openInbox(true);
  await waitForScan();
  scanned("ok", next);
  await waitFor(() => statusText().includes("暂无待接收"));
  assert.equal(counts.saves, 0);
  const conflict = await makeBatch([{ ...update, name: "不同内容的同版本" }, { ...templates[2], version: 2 }]);
  tpl("delivery-scan");
  scanned("ok", conflict);
  await ready();
  tpl("delivery-open");
  assert.match(get('[data-delivery-row="0"] summary').textContent, /版本冲突/);
  assert.equal(get('[data-tpl="delivery-confirm"]').disabled, true);
  tpl("cancel");
  tpl("delivery-scan");
  scanned("ok", original);
  await ready();
  tpl("delivery-open");
  assert.match(get('[data-delivery-row="0"] summary').textContent, /版本较旧/);
  assert.equal(get('[data-tpl="delivery-confirm"]').disabled, true);
  tpl("cancel");
  tpl("delivery-scan");
  scanned("denied");
  assert.match(statusText(), /重新授权/);
  tpl("delivery-folder");
  response("", "bound");
  scanned("empty");
  tpl("delivery-forget");
  assert.equal(counts.forget, 1);
  response("", "forgotten");
  assert.match(statusText(), /已取消目录授权/);
  assert.equal(find('[data-tpl="delivery-forget"]'), null);
  tpl("delivery-folder");
  response("", "bound");
  scanned("invalid");
  assert.match(statusText(), /批次未能通过校验/);
  tpl("delivery-scan");
  const obsolete = counts.scans.at(-1);
  click("#tplBack");
  click("#openTemplates");
  await waitFor(() => counts.scans.at(-1) !== obsolete);
  response(obsolete, "ok", next);
  assert.match(statusText(), /正在检查/);
  scanned("empty");
  assert.equal(counts.saves, 0);
  assert.deepEqual(storedState().draft, draft);

  mount(false);
  openInbox(true);
  assert.match(statusText(), /批次文件/);
  tpl("delivery-file");
  get("#tplDeliveryFile").dispatchEvent(new dom.window.Event("cancel"));
  assert.match(statusText(), /批次文件/);
  tpl("delivery-file");
  giveBrowserFile(" ".repeat(1048577));
  await waitFor(() => statusText().includes("校验"));
  const browserTemplate = { ...templates[3], id: "browser-delivery", name: "网页批次合成模板" };
  const browserText = await makeBatch([browserTemplate]);
  tpl("delivery-file");
  giveBrowserFile(browserText);
  await ready();
  tpl("delivery-open");
  assert.match(get(".tpl-delivery-template summary").textContent, /网页批次合成模板/);
  tpl("delivery-confirm");
  await waitFor(() => find('.tpl-row[data-id="browser-delivery"]'));
  assert.equal(appState().draft.plan.template.version, 1);
  assert.equal(appState().logs.length, 0);
  assert.ok(find('[data-tpl="import"]'));
  assert.deepEqual(errors, []);
  console.log("PASS: inbox route, 4-template confirmation, mapping cancel/rollback, update/restart/dedup, conflict, SAF and browser fallback");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  windows.forEach(window => window.close());
  process.exit(process.exitCode || 0);
});
