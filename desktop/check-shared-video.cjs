// Run against the release APK on an Android emulator with adb on PATH.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { inspectDevice, adb } = require("./android-test-device.cjs");
const { setTimeout: delay } = require("node:timers/promises");

const pkg = "br.com.saveit";
const reel = "https://www.instagram.com/reel/SaveItTest/";
const video = "https://example.org/assistir/2";

function share(mime, extra, url) {
  // Resolve the implicit intent against the app's registered share filters.
  const output = adb("shell", "am", "start", "-W", "-a", "android.intent.action.SEND",
    "-p", pkg, "-t", mime, extra === "STREAM" ? "--eu" : "--es", "android.intent.extra." + extra, url);
  assert.match(output, /Status: ok/);
}

(async () => {
  share("text/plain", "TEXT", reel);
  const hasCard = (url) => `[...document.querySelectorAll("article a.cover")].some(el => el.href === ${JSON.stringify(url)})`;
  await inspectDevice(async (evaluate, waitFor) => {
    const shareForm = 'document.querySelector("#shared-form")';
    const closed = '!document.querySelector("#modal")?.open';
    const library = 'JSON.parse(localStorage.getItem("save-it:desktop:v1"))';
    const openedFor = (url) => `!(${closed}) && !!${shareForm} && document.querySelector(".shared-address")?.textContent === ${JSON.stringify(url)}`;
    await waitFor(openedFor(reel));
    assert.equal(await evaluate(hasCard(reel)), false);
    await evaluate(`${shareForm}.requestSubmit()`);
    await waitFor(closed);
    await waitFor(hasCard(reel));
    await evaluate('document.querySelector("[data-nav=folders]").click()');
    const filterGap = await evaluate(`document.querySelector('[data-status="pending"]').getBoundingClientRect().top
      - document.querySelector(".folder-grid + .empty").getBoundingClientRect().bottom`);
    assert.ok(Math.abs(filterGap - 16) < 1, "Espaço entre o quadro e os filtros de status: " + filterGap);
    for (const status of ["done", "all", "pending"]) {
      await evaluate(`document.querySelector('[data-status="${status}"]').click()`);
      assert.equal(await evaluate('document.querySelector("[data-status].active").dataset.status'), status);
    }
    const gap = await evaluate('innerHeight - document.querySelector(".dock").getBoundingClientRect().bottom');
    assert.ok(Math.abs(gap - 6) < 1, "Margem inferior da dock: " + gap);
    // A CSS-only check misses extra space between the WebView and the system bar.
    const display = adb("shell", "dumpsys", "window", "displays");
    const navbar = display.split("\n").find(line =>
      /(?:type=|mType=|ITYPE_)navigation_?bars?\b/i.test(line) && /(?:mFrame|frame)=\[0,\d+\]\[/.test(line));
    assert.ok(navbar, "Área da navegação do sistema disponível");
    const navTop = Number(navbar.match(/(?:mFrame|frame)=\[0,(\d+)\]/)[1]);
    const scale = await evaluate('devicePixelRatio');
    await evaluate('document.querySelector(".dock").style.borderBottomColor = "rgb(250, 0, 230)"');
    await delay(350);
    const frame = execFileSync("adb", ["exec-out", "screencap"], {maxBuffer: 64 * 1024 * 1024});
    const width = frame.readUInt32LE(0), height = frame.readUInt32LE(4);
    const header = frame.length - width * height * 4;
    assert.ok(header >= 12 && header <= 32, "Captura RGBA do emulador");
    const x = Math.floor(width / 2);
    let borderBottom = 0;
    for (let y = 0; y < height; y++) {
      const i = header + (y * width + x) * 4;
      if (frame[i] > 235 && frame[i + 1] < 15 && frame[i + 2] > 215) borderBottom = y + 1;
    }
    assert.ok(borderBottom > 0, "Borda inferior visível na captura");
    const physicalGap = (navTop - borderBottom) / scale;
    console.log("Distância entre a dock e a barra do sistema em dp:", physicalGap);
    assert.ok(Math.abs(physicalGap - 6) < 1.5, "Área segura contada uma vez");
    await evaluate('document.querySelector("[data-new-folder]").click()');
    await evaluate('document.querySelector("#folder-form").elements.name.value = "Estudos"');
    await evaluate('document.querySelector("#folder-form").requestSubmit()');
    await waitFor(closed);
    await evaluate('document.querySelector("[data-folder]").click()');
    await evaluate('document.querySelector("[data-new-folder]").click()');
    await evaluate('document.querySelector("#folder-form").elements.name.value = "Aulas"');
    await evaluate('document.querySelector("#folder-form").requestSubmit()');
    await waitFor(closed);
    const destination = await evaluate(`${library}.folders.find(f => f.name === "Aulas").id`);
    const saveToSubfolder = `(() => {
      const form = ${shareForm};
      form.elements.folder.value = ${JSON.stringify(destination)};
      form.requestSubmit();
    })()`;
    share("video/mp4", "STREAM", video);
    await waitFor(openedFor(video));
    await evaluate(saveToSubfolder);
    await waitFor(closed);
    share("text/plain", "TEXT", reel);
    await waitFor('document.querySelector("#modal h2")?.textContent === "Link já salvo"');
    await evaluate(saveToSubfolder);
    await waitFor(closed);
    assert.deepEqual(await evaluate(`${library}.bookmarks.map(b => [b.type, b.folderId])`), [
      ["video", destination], ["video", destination],
    ]);
    const canceled = "https://example.org/cancelado";
    share("text/plain", "TEXT", canceled);
    await waitFor(openedFor(canceled));
    await evaluate(`${shareForm}.querySelector("[data-close]").click()`);
    await waitFor(closed);
    await evaluate('document.querySelector("[data-nav=home]").click()');
    await evaluate('document.querySelector("[data-type=video]").click()');
    assert.deepEqual(await evaluate('[...document.querySelectorAll("article .type-badge")].map(el => el.textContent)'), ["Vídeo", "Vídeo"]);
  });

  adb("shell", "am", "force-stop", pkg);
  adb("shell", "am", "start", "-W", "-n", pkg + "/.MainActivity");
  await inspectDevice(async (evaluate, waitFor) => {
    await waitFor(hasCard(reel));
    assert.equal(await evaluate('document.querySelectorAll("article").length'), 2);
  });
  console.log("Reel e vídeo salvos via ACTION_SEND, classificados no mural e preservados após reiniciar.");
})().catch((error) => { console.error(error); process.exitCode = 1; });
