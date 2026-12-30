// Portable template schema and entry-point regression tests using synthetic data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const read = name => fs.readFileSync(path.join(__dirname, name), "utf8");
const index = read("index.html");
const dom = new JSDOM(index, { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
const window = dom.window;
window.templateAssertions = assert;
window.templateFixture = read("docs/v5.15/template-example.json");
const errors = [];
window.addEventListener("error", event => errors.push(String(event.error)));
const source = [...index.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => read(match[1])).join("\n;\n");

try {
  window.eval(source + "\n;(" + function () {
    const assert = window.templateAssertions;
    const fixture = window.templateFixture;
    const valid = parseTemplateFile(fixture);
    assert.equal(validateTemplate(valid), valid);
    assert.equal(parseTemplateFile("\uFEFF" + fixture).version, 2);
    assert.equal(templateReadTarget("8–12").join(","), "8,12");
    assert.equal(templateReadTarget("0"), 0);
    const invalid = [
      t => { t.format = "form-atlas-template/2"; }, t => { t.version = 0; }, t => { t.id = "../no"; },
      t => { t.name = " "; }, t => { t.actualFeedback = "x"; }, t => { t.blocks[0].budgetSec = [10, 20]; },
      t => { t.blocks[0].items[0].sets[0].reps = [9, 7]; }, t => { t.blocks[0].items[0].sets[0].reps = [1.5, 2]; },
      t => { t.blocks[0].items[0].sets[0].reps = "8"; }, t => { t.blocks[0].items[0].sets[0].weight = -1; },
      t => { t.blocks[0].items[0].sets[0].rir = null; }, t => { t.blocks[0].items[0].sets[0].seconds = Infinity; },
      t => { t.blocks[0].items[0].sets = Array(65).fill({}); }, t => { t.blocks[0].items[0].enabled = "false"; },
      t => { t.blocks[1].items[2].alternativeTo = "prep-reps"; }, t => { t.blocks[1].items[1].alternativeTo = "alt-work"; },
      t => { t.blocks[1].items[1].id = t.blocks[0].items[0].id; }, t => { t.blocks[1].id = t.blocks[0].id; },
      t => { t.blocks[1].items[0].unit = "stone"; }, t => { t.blocks[1].items[0].mode = ["load"]; },
      t => { t.blocks[1].items[0].role = "__proto__"; }, t => { t.blocks[1].items[0].sets[0].done = true; }
    ];
    for (const mutate of invalid) {
      const candidate = templateCopy(valid);
      mutate(candidate);
      assert.throws(() => validateTemplate(candidate));
    }
    assert.throws(() => parseTemplateFile(fixture.replace('"version": 2', '"version": 1, "ver\\u0073ion": 2')), /重复字段/);
    assert.throws(() => parseTemplateFile(fixture + " ".repeat(TEMPLATE_FILE_LIMIT)), /超过/);

    const oldStart = startPlan;
    const oldSave = saveState;
    const seen = { pick: 0, start: 0, export: [], saves: 0 };
    let canSave = true;
    startPlan = template => { seen.start++; seen.started = template; };
    saveState = () => { seen.saves++; return canSave; };
    window.AndroidBridge = {
      pickTemplate: () => { seen.pick++; },
      saveBackup: (text, name) => seen.export.push({ text, name })
    };
    state.exercises = [{ id: "synthetic-press", name: "合成台架推举", part: "肩" },
      { id: "local-demo-hold", name: "本机合成停留", part: "肩" }];
    const get = selector => currentScreen().querySelector(selector);
    const click = selector => {
      const node = get(selector);
      assert.ok(node, "missing: " + selector);
      node.click();
    };
    const action = (key, within = "") => click(within + '[data-tpl="' + key + '"]');
    const fill = (selector, value, type = "input") => {
      const node = get(selector);
      assert.ok(node, "missing: " + selector);
      node.value = value;
      node.dispatchEvent(new Event(type, { bubbles: true }));
    };
    navigate("startPicker");
    click("#openTemplates");
    assert.ok(get(".tpl-empty"));
    action("import");
    assert.equal(seen.pick, 1);
    window.__importTemplateJson(fixture);
    assert.equal(get(".title").textContent, "导入预览");
    assert.equal(state.templates.length, 0);
    action("cancel");
    assert.equal(state.templates.length, 0);
    action("import");
    window.__importTemplateJson(fixture);
    fill('[data-import-id="prep-hold"] select', "local-demo-hold", "change");
    action("confirm-import");
    const first = state.templates[0];
    assert.equal(first.version, 2);
    assert.equal(first.blocks[0].items[1].exerciseId, "local-demo-hold");
    assert.equal(first.blocks[0].items[1].name, "合成停留");
    assert.equal(first.blocks[0].items[0].exerciseId, undefined);
    assert.equal(first.blocks[1].items[0].exerciseId, "synthetic-press");
    assert.equal(seen.saves, 1);
    action("start");
    action("start");
    assert.equal(seen.start, 1);
    assert.equal(seen.started.id, first.id);
    action("export");
    assert.ok(seen.export[0].name.endsWith("-v2.json"));
    assert.equal(parseTemplateFile(seen.export[0].text).blocks[0].items[1].name, "合成停留");
    action("edit");
    fill('[data-owner="template"] [data-field="name"]', "合成候选 <测试>");
    action("review-save");
    assert.ok(get(".tpl-diff").textContent.includes("合成候选 <测试>"));
    assert.equal(state.templates[0].name, valid.name);
    canSave = false;
    action("save-update");
    assert.equal(state.templates.length, 1);
    canSave = true;
    action("save-update");
    assert.equal(state.templates[0].version, 3);
    click('[data-version="2"]');
    assert.equal(get(".tpl-head h1").textContent, valid.name);
    click("#tplBack");
    action("import");
    window.__importTemplateJson(fixture);
    assert.ok(get(".tpl-callout").textContent.includes("独立副本"));
    action("confirm-import");
    assert.equal(state.templates.length, 3);
    assert.equal(state.templates[0].version, 1);
    assert.notEqual(state.templates[0].id, first.id);
    click("#tplBack");
    action("new");
    fill('[data-owner="template"] [data-field="name"]', "全新合成模板");
    action("add-block");
    fill('[data-owner="block"] [data-field="name"]', "演示区块");
    action("add-item");
    fill('[data-owner="item"] [data-field="name"]', "合成动作");
    action("add-set");
    fill('[data-owner="set"] [data-field="reps"]', "6–9");
    fill('[data-owner="set"] [data-field="rir"]', "0");
    action("review-save");
    action("save-new");
    assert.equal(state.templates[0].blocks[0].items[0].sets[0].reps.join(","), "6,9");
    assert.equal(state.templates[0].blocks[0].items[0].sets[0].rir, 0);
    const after = templateCopy(state.templates[0]);
    after.blocks[0].items[0].sets[0].reps = 8;
    navigate("templates", { candidate: after });
    assert.match(get(".tpl-diff").textContent, /6–9.*8/);
    action("save-copy");
    assert.notEqual(state.templates[0].id, after.id);
    assert.equal(state.templates[0].blocks[0].items[0].sets[0].reps, 8);
    startPlan = oldStart;
    saveState = oldSave;
  }.toString() + ")();");
  assert.deepEqual(errors, []);
  console.log("模板测试通过 · 严格校验、入口、编辑、版本、导入映射、取消、回滚、导出和连点保护");
} finally {
  window.close();
}
