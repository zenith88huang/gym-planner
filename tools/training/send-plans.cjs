// Local-only publisher. Keep inputs outside the project and never print their contents.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const root = path.resolve(__dirname, "../..");
const filename = "atlas-plans-v1.json";
const code = ["templates.js", "delivery.js"].map(name =>
  fs.readFileSync(path.join(root, name), "utf8")).join("\n;\n");
const { parseTemplateFile, createDelivery } = new Function(code + "\nreturn {parseTemplateFile,createDelivery}")();

function readLimited(file, max) {
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.nlink !== 1 || info.size > max) throw Error("Unexpected source");
  const data = fs.readFileSync(file);
  if (data.length > max) throw Error("File size changed");
  return new TextDecoder("utf-8", {fatal:true}).decode(data);
}

async function publish(directory, inputs) {
  const target = path.resolve(directory);
  if (path.basename(target) !== "Plans" || fs.realpathSync(target) !== target ||
      target === root || target.startsWith(root + path.sep)) throw Error("Invalid destination");
  const rules = readLimited(path.join(target, ".stignore"), 4096).trim().split(/\r?\n/);
  if (rules.join("|") !== "/*/**|!/" + filename + "|*") throw Error("Verify sharing rules");
  if (!inputs.length || inputs.length > 16) throw Error("Invalid batch size");
  const templates = inputs.map(input => parseTemplateFile(readLimited(input, 262144)));
  const text = await createDelivery(templates);
  const output = path.join(target, filename);
  const lock = path.join(target, ".publish.lock");
  const temporary = path.join(target, "." + randomUUID() + ".tmp");
  const lease = fs.openSync(lock, "wx", 0o600);
  let pending = false;
  try {
    if (fs.existsSync(output)) {
      const prior = readLimited(output, 1048576);
      if (prior === text) return "unchanged";
      const previous = JSON.parse(prior).templates;
      if (await createDelivery(previous) !== prior) throw Error("Invalid prior batch");
      for (const old of previous) {
        const next = JSON.parse(text).templates.find(t => t.id === old.id);
        if (!next || next.version < old.version ||
            (next.version === old.version && JSON.stringify(next) !== JSON.stringify(old))) {
          throw Error("Version conflict or missing template");
        }
      }
    }
    const fd = fs.openSync(temporary, "wx", 0o600);
    pending = true;
    try {
      fs.writeFileSync(fd, text);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    if (readLimited(temporary, 1048576) !== text) throw Error("Incomplete write");
    fs.renameSync(temporary, output);
    pending = false;
    return "published";
  } finally {
    fs.closeSync(lease);
    fs.unlinkSync(lock);
    if (pending) fs.unlinkSync(temporary);
  }
}

module.exports = publish;
if (require.main === module) {
  publish(process.argv[2], process.argv.slice(3)).then(status => {
    console.log(status, process.argv.length - 3, "templates");
  }).catch(() => {
    console.error("批次未发布。请核对目录规则、原文件、版本与写入权限。");
    process.exitCode = 1;
  });
}
