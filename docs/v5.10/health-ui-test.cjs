// Run with NODE_PATH pointing to playwright-core and BROWSER_BINARY pointing to a Chromium executable.
// Optional HEALTH_QA_SCREENSHOTS directory receives screenshots containing synthetic records only.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright-core");

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_BINARY });
  const screenshots = process.env.HEALTH_QA_SCREENSHOTS;
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 720 }, offline: true, colorScheme: "dark" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      let raw = "";
      window.atlasFailWrite = false;
      window.AndroidBridge = {
        loadData: () => raw,
        saveData: value => { if (window.atlasFailWrite) return false; raw = value; return true; },
        replaceData: value => { if (window.atlasFailWrite) return false; raw = value; return true; },
        autoBackup: value => { window.syntheticAutoBackup = JSON.parse(value); }
      };
    });
    await page.goto(pathToFileURL(path.join(__dirname, "../../index.html")).href);
    await page.locator("#openHealth").click();
    const records = () => page.evaluate(() => Array.from(state.health || []));
    const add = () => page.locator(".health-add").click();
    const save = () => page.getByRole("button", { name: "保存", exact: true }).click();
    const date = value => page.locator('input[name="at"]').fill(value);
    const select = kind => page.locator(`.health-categories [data-kind="${kind}"]`).click();
    const choose = async (source, files, multiple) => {
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"), page.locator(`[data-photo-source="${source}"]`).click()
      ]);
      assert.equal(chooser.isMultiple(), multiple);
      await chooser.setFiles(files);
    };
    const photoCount = async count => {
      await page.waitForFunction(number => document.querySelectorAll(".health-photo-thumb").length === number, count);
    };

    await page.getByText("还没有记录", { exact: true }).waitFor();
    await add();
    await date("2026-01-12T07:21");
    await page.locator('input[name="weight"]').fill("74.25");
    await page.evaluate(() => { window.atlasFailWrite = true; });
    await save();
    assert.deepEqual(await records(), []);
    assert.match(await page.locator(".health-error").innerText(), /未写入/);
    await page.evaluate(() => { window.atlasFailWrite = false; });
    await save();
    await page.locator(".health-record-row").click();
    await page.locator('input[name="weight"]').fill("74.05");
    await save();
    assert.equal((await records())[0].weight, 74.05);
    assert.equal((await records())[0].at, "2026-01-12T07:21");

    await select("measure");
    await add();
    await save();
    await page.getByText("请填写至少一项围度", { exact: true }).waitFor();
    await date("2026-01-12T07:22");
    await page.locator('input[name="armR"]').fill("34.5");
    await page.locator('textarea[name="note"]').fill("同一位置，软尺贴合");
    await save();
    await add();
    await date("2026-01-12T07:22");
    await page.locator('input[name="waist"]').fill("76.1");
    await save();
    assert.deepEqual((await records()).filter(item => item.kind === "measure").map(item => item.measurements), [{ waist: 76.1 }, { armR: 34.5 }]);

    // Generate a 1600px test image with a marker resembling private source metadata.
    const payload = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1600;
      canvas.height = 850;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ced2bf";
      ctx.fillRect(0, 0, 1600, 850);
      ctx.fillStyle = "#1a6147";
      ctx.fillRect(480, 210, 640, 430);
      return canvas.toDataURL("image/jpeg").split(",")[1];
    });
    const source = Buffer.from(payload, "base64");
    const marker = Buffer.from("SYNTHETIC-METADATA");
    const photo = { name: "synthetic.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([
      source.subarray(0, 2), Buffer.from([0xff, 0xfe, 0, marker.length + 2]), marker, source.subarray(2)
    ]) };

    await select("meal");
    await add();
    await date("2026-01-12T08:00");
    await page.locator('select[name="mealType"]').selectOption("drink");
    await choose("gallery", [{ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("broken") }], true);
    await page.getByText("照片无法读取，请重试或选择其他照片", { exact: true }).waitFor();
    await choose("gallery", [photo, photo], true);
    await photoCount(2);
    await page.getByRole("button", { name: "查看第 1 张照片" }).click();
    const renderedWidth = await page.locator(".health-photo-preview img").evaluate(async image => {
      await image.decode();
      return image.naturalWidth;
    });
    assert.equal(renderedWidth, 1280);
    await save();
    const meal = (await records()).find(item => item.kind === "meal");
    assert.equal(meal.mealType, "drink");
    assert.equal(meal.photos.length, 2);
    for (const data of meal.photos) {
      const raw = Buffer.from(data.split(",")[1], "base64");
      assert.ok(raw.length <= 180 * 1024 && !raw.includes(marker));
    }
    await page.locator(".health-record-row").click();
    await page.getByRole("button", { name: "移除第 1 张照片" }).click();
    await save();
    assert.equal((await records()).find(item => item.kind === "meal").photos.length, 1);

    await select("progress");
    await add();
    await date("2026-01-12T08:10");
    await page.getByText("可以在取景时避开脸部。", { exact: true }).waitFor();
    assert.equal(await page.locator('input[name="camera"]').getAttribute("capture"), "environment");
    await choose("camera", [], false);
    await photoCount(0);
    await choose("gallery", photo, true);
    await photoCount(1);
    assert.equal(await page.locator('[data-photo-pose] option[value]:not([value=""])').count(), 8);
    await page.locator('[data-photo-pose]').selectOption("backFlex");
    await save();
    await page.locator(".health-record-row").click();
    assert.equal(await page.locator('select[name="pose"]').inputValue(), "backFlex");
    assert.equal((await records()).find(item => item.kind === "progress").pose, "backFlex");
    await page.evaluate(() => hideToast());

    for (const [width, colorScheme] of [[320, "dark"], [390, "light"]]) {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.waitForFunction(mode => document.documentElement.dataset.atlasMode === mode, colorScheme);
      const overflow = await page.locator(".health-form").evaluate(form => form.scrollWidth > form.clientWidth);
      assert.equal(overflow, false);
      if (screenshots) {
        await fs.mkdir(screenshots, { recursive: true });
        await page.screenshot({ path: path.join(screenshots, `health-${width}-${colorScheme}.png`) });
      }
    }
    await page.getByRole("button", { name: "删除这条记录" }).click();
    await page.locator("#cfCancel").click();
    assert.ok((await records()).some(item => item.kind === "progress"));
    await page.getByRole("button", { name: "删除这条记录" }).click();
    await page.locator("#cfOk").click();
    await page.getByText("还没有记录", { exact: true }).waitFor();
    assert.ok(!(await records()).some(item => item.kind === "progress"));
    const backedUp = await page.evaluate(() => {
      const full = JSON.stringify(state);
      const old = JSON.stringify(defaultState());
      const kept = applyImportedJSON(old) && state.health.length > 0;
      const restored = applyImportedJSON(full) && JSON.stringify(state.health) === JSON.stringify(JSON.parse(full).health);
      return {kept,restored,mirrorHasHealth:Object.hasOwn(JSON.parse(localStorage.getItem(LS_KEY)),"health"),
        autoHasHealth:Object.hasOwn(window.syntheticAutoBackup,"health")};
    });
    assert.deepEqual(backedUp,{kept:true,restored:true,mirrorHasHealth:false,autoHasHealth:false});
    assert.deepEqual(errors, []);
    console.log("Health UI OK: offline real Chromium, 320/dark and 390/light, record CRUD, rollback, multi-image, resize, metadata removal, and delete confirmation.");
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
