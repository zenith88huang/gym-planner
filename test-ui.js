// jsdom 集成测试启动器
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const dir = __dirname;
const files = ["data.js", "health-data.js", "templates.js", "delivery.js", "plans.js", "store.js", "ui.js", "atlas.js", "interactions.js", "screens.js", "settings.js", "review.js", "lens.js", "feedback.js", "share.js", "health.js", "main.js"];

const dom = new JSDOM(
  '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div id="app"></div></body></html>',
  { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true }
);

const w = dom.window;
const errors = [];
w.addEventListener("error", e => errors.push(String(e.error || e.message)));

const src = files.map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n;\n");
const body = fs.readFileSync(path.join(dir, "test-ui-body.js"), "utf8");

try {
  w.eval(src + "\n;\n" + body);
} catch (e) {
  console.log("运行异常:", e && e.message);
  console.log(e && e.stack && e.stack.split("\n").slice(0, 6).join("\n"));
  process.exit(1);
}
if (errors.length) {
  console.log("窗口错误:", errors.join(" | "));
  process.exit(1);
}
process.exit(0);
