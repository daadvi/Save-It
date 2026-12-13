const assert = require("node:assert/strict");
const { chromium, devices } = require("playwright-core");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const html = readFileSync(join(__dirname, "Save-It.html"), "utf8");
const url = "https://appassets.androidplatform.net/Save-It.html";

async function open(browser, native = false) {
  const page = await browser.newPage({ ...devices["Pixel 7"] });
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: html }));
  if (native) {
    await page.addInitScript(() => {
      window.messages = [];
      window.SaveItAndroid = {
        postMessage(raw) {
          const message = JSON.parse(raw);
          window.messages.push(message);
          if (message.action === "ready") {
            this.onmessage({ data: JSON.stringify(window.androidBootstrap) });
          }
          if (message.action === "shared") {
            window.androidBootstrap.shared = window.androidBootstrap.shared.filter(url => url !== message.url);
          }
        },
      };
      window.androidBootstrap = {};
    });
  }
  await page.goto(url);
  return page;
}

async function test() {
  const browser = await chromium.launch(process.env.SAVE_IT_CHROMIUM
    ? { executablePath: process.env.SAVE_IT_CHROMIUM }
    : { channel: "chrome" });
  try {
    const htmlPage = await open(browser);
    const apkPage = await open(browser, true);
    for (const page of [htmlPage, apkPage]) {
      assert.equal(await page.locator(".local-badge").count(), 0);
    }
    for (const tab of ["home", "folders", "done", "settings"]) {
      const selector = `[data-nav="${tab}"]`;
      for (const page of [htmlPage, apkPage]) {
        await page.locator(selector).click();
        await page.evaluate(async () => {
          await document.fonts.ready;
          const entrances = document.getAnimations().filter(animation => Number.isFinite(animation.effect.getComputedTiming().endTime));
          await Promise.all(entrances.map(animation => animation.finished));
        });
      }
      const layout = (page) => page.evaluate(() =>
        [...document.querySelectorAll(".topbar, main, main *, .dock, .dock *")].map((node) => {
          const rect = node.getBoundingClientRect();
          const css = getComputedStyle(node);
          return [node.tagName, rect.x, rect.y, rect.width, rect.height,
            css.color, css.backgroundColor, css.fontSize, css.boxShadow];
        }));
      assert.deepEqual(await layout(apkPage), await layout(htmlPage), `Mobile layouts differ in ${tab}`);
    }

    const requested = [];
    await htmlPage.route("https://api.microlink.io/**", async (route) => {
      requested.push(new URL(route.request().url()).searchParams.get("url"));
      await route.fulfill({ json: { status: "success", data: {
        title: "Do site", description: "Descrição publicada", image: { url: "https://example.org/nova.jpg" },
      } } });
    });
    async function importBookmarks(name, text) {
      await htmlPage.locator("#import-file").setInputFiles({
        name, mimeType: name.endsWith("json") ? "application/json" : "text/html", buffer: Buffer.from(text),
      });
      await htmlPage.locator("#confirm-import").click();
    }
    const photo = "https://example.org/foto.jpg";
    await importBookmarks("links.json", JSON.stringify({ folders: [], bookmarks: [
      { url: "https://example.org/sem-descricao", title: "Meu título", image: photo, note: "Nota pessoal" },
      { url: "https://example.org/completa", image: photo, description: "Do backup" },
    ] }));
    await importBookmarks("links.html", '<DL><DT><A HREF="https://example.org/html">Página</A></DL>');
    await htmlPage.locator('[data-nav="home"]').click();
    await htmlPage.waitForFunction(() =>
      [...document.querySelectorAll(".card-description")].filter(el => el.textContent === "Descrição publicada").length === 2);
    await htmlPage.reload();
    const imported = await htmlPage.evaluate(() => JSON.parse(localStorage.getItem("save-it:desktop:v1")).bookmarks);
    assert.deepEqual(requested.sort(), ["https://example.org/html", "https://example.org/sem-descricao"]);
    assert.equal(imported[0].note, "Nota pessoal");
    assert.equal(imported[0].image, photo);
    assert.equal(imported[0].title, "Meu título");
    assert.equal(imported[0].description, "Descrição publicada");
    assert.equal(imported[1].description, "Do backup");

    // Recover from Settings, cancel the preview once, then confirm and reopen the Mural.
    await htmlPage.locator('[data-nav="settings"]').click();
    await htmlPage.locator("#remote").uncheck();
    const damaged = { name: "danificado.json", mimeType: "application/json", buffer: Buffer.from(
      '{"items":["https://example.org/html","https://example.net/a","https://example.net/a","https://example.net/b"'
    ) };
    await htmlPage.locator("#import-file").setInputFiles(damaged);
    await htmlPage.getByText(/formato Somente links/).waitFor();
    await htmlPage.locator("#modal").getByRole("button", { name: "Cancelar" }).click();
    assert.equal(await htmlPage.evaluate(() => JSON.parse(localStorage.getItem("save-it:desktop:v1")).bookmarks.length), 3);
    await htmlPage.locator("#import-file").setInputFiles(damaged);
    await htmlPage.locator("#confirm-import").click();
    await htmlPage.locator('[data-nav="home"][aria-current="page"]').waitFor();
    assert.equal(await htmlPage.locator("article.card").count(), 5);
    await htmlPage.reload();
    const recovered = await htmlPage.evaluate(() => JSON.parse(localStorage.getItem("save-it:desktop:v1")).bookmarks.slice(3));
    assert.deepEqual(recovered.map(b => [b.url, b.folderId, b.done]), [
      ["https://example.net/a", null, false], ["https://example.net/b", null, false],
    ]);

    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL><p><DT><H3>Pesquisa</H3><DL><p>
        <DT><H3>Vídeos</H3><DL><p><DT><A HREF="https://youtu.be/dQw4w9WgXcQ">Aula</A></DL>
        <DT><A HREF="https://example.org/artigo?a=1&amp;b=2">Artigo</A>
        <P>Material extra em https://example.net/referencia.</P>
        <IMG SRC="https://example.org/nao-e-link.png">
      </DL><DT><A HREF="https://example.com/fora">Fora da pasta</A></DL>`;
    await importBookmarks("pastas.html", html);
    await htmlPage.locator("#modal").waitFor({ state: "hidden" });
    const library = page => page.evaluate(() => JSON.parse(localStorage.getItem("save-it:desktop:v1")));
    const structured = await library(htmlPage);
    const [research, videos] = structured.folders;
    assert.equal(research.name, "Pesquisa");
    assert.equal(videos.name, "Vídeos");
    assert.equal(videos.parentId, research.id);
    assert.deepEqual(structured.bookmarks.slice(5).map(b => [b.url, b.folderId]), [
      ["https://youtu.be/dQw4w9WgXcQ", videos.id],
      ["https://example.org/artigo?a=1&b=2", research.id],
      ["https://example.com/fora", null],
      ["https://example.net/referencia", research.id],
    ]);

    await htmlPage.locator('[data-nav="folders"]').click();
    const parentCard = htmlPage.locator(".folder-card").filter({ hasText: "Pesquisa" });
    assert.equal(await parentCard.locator(".folder-mini").count(), 2);
    assert.equal(await parentCard.locator(".folder-preview a, .folder-preview button").count(), 0);
    assert.equal(await parentCard.locator(".folder-mini").filter({ hasText: "youtu.be" }).count(), 0);
    await parentCard.locator("[data-edit-folder]").click();
    assert.equal(await htmlPage.locator('input[name="color"]').count(), 8);
    await htmlPage.locator('.folder-colors label[title="Menta"]').click();
    assert.equal(await htmlPage.getByRole("radio", { name: "Menta" }).isChecked(), true);
    await htmlPage.locator("#folder-form button[type=submit]").click();
    await htmlPage.locator("#modal").waitFor({ state: "hidden" });
    assert.equal((await library(htmlPage)).folders[0].color, "#bce5c8");
    await parentCard.locator(".folder-open").click();
    assert.equal(await htmlPage.locator(".folder-mini").filter({ hasText: "youtu.be" }).count(), 1);
    await htmlPage.locator('[data-nav="settings"]').click();
    await htmlPage.route("https://i.ytimg.com/**", route => route.fulfill({
      contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
    }));
    await htmlPage.locator("#remote").check();
    await htmlPage.locator('[data-nav="folders"]').click();
    const thumbnail = htmlPage.locator('.folder-mini img[src*="i.ytimg.com"]');
    if (!await thumbnail.count()) await parentCard.locator(".folder-open").click();
    await thumbnail.waitFor();
    assert.match(await thumbnail.getAttribute("src"), /i\.ytimg\.com/);

    await htmlPage.locator('[data-nav="settings"]').click();
    await htmlPage.locator("#remote").uncheck();
    await importBookmarks("pagina.html", '<main>Referências http://example.org/solto e “https://example.net/texto”. <a href="https://example.com/link?x=1&amp;y=2">Link</a></main>');
    await htmlPage.locator("#modal").waitFor({ state: "hidden" });
    assert.deepEqual((await library(htmlPage)).bookmarks.slice(-3).map(b => [b.url, b.folderId]), [
      ["https://example.com/link?x=1&y=2", null], ["http://example.org/solto", null], ["https://example.net/texto", null],
    ]);

    await apkPage.evaluate(() => {
      window.androidBootstrap = {
        legacy: {
          folders: [
            { id: "folder", name: "Favoritos", parentId: null },
            { id: "sub", name: "Vídeos", parentId: "folder" },
          ],
          bookmarks: [{
            id: "saved", url: "https://example.org", title: "Meu link", folderId: "folder",
            note: "Uma nota", done: true, completedAt: 42, createdAt: 1, image: "",
          }],
        },
        compact: true,
        accent: "#ffb6cb",
        shared: ["https://example.net", "https://example.org/", "https://example.com/cancelar"],
        videos: ["https://example.net"],
      };
      window.dispatchEvent(new Event("save-it-android-resume"));
    });
    const dialog = apkPage.locator("#modal");
    await dialog.getByRole("heading", { name: "Onde quer salvar?" }).waitFor();
    assert.equal((await library(apkPage)).bookmarks.length, 1);
    const choose = async (path) => {
      await dialog.locator(".choice-trigger").click();
      await apkPage.locator("#choice-dialog").getByRole("button", { name: path, exact: true }).click();
      await apkPage.locator("#choice-dialog").waitFor({ state: "hidden" });
    };
    await choose("Favoritos / Vídeos");
    await dialog.getByRole("button", { name: "Salvar marcador" }).click();
    await dialog.getByRole("heading", { name: "Link já salvo" }).waitFor();
    await dialog.getByText("Favoritos", { exact: true }).first().waitFor();
    await choose("Favoritos / Vídeos");
    await dialog.getByRole("button", { name: "Mover marcador" }).click();
    await dialog.getByRole("heading", { name: "Onde quer salvar?" }).waitFor();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await dialog.waitFor({ state: "hidden" });
    const state = await library(apkPage);
    assert.equal(state.bookmarks.length, 2);
    assert.equal(state.bookmarks[0].note, "Uma nota");
    assert.equal(state.bookmarks[0].folderId, "sub");
    assert.equal(state.bookmarks[0].completedAt, 42);
    assert.equal(state.bookmarks[1].folderId, "sub");
    assert.equal(state.bookmarks[1].type, "video");
    await apkPage.waitForFunction(() => window.messages.filter(message => message.action === "shared").length === 3);
    assert.equal(state.prefs.accent, "#ffb6cb");
    assert.equal(state.prefs.density, "compact");

    await apkPage.locator('[data-nav="settings"]').click();
    await apkPage.locator('[data-export="json"]').click();
    const exported = await apkPage.evaluate(() => window.messages.find((message) => message.action === "export"));
    assert.ok(exported.name.endsWith(".json"));
    assert.equal(JSON.parse(exported.content).bookmarks.length, 2);

    await apkPage.reload();
    assert.equal(await apkPage.evaluate(() => document.documentElement.style.getPropertyValue("--accent")), "#ffb6cb");
  } finally {
    await browser.close();
  }
}

test().catch((error) => { console.error(error); process.exitCode = 1; });
