const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(__dirname + "/Save-It.html", "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const context = vm.createContext({ URL, crypto, console, setTimeout, clearTimeout });
const start = script.indexOf("const uid");
assert.ok(start >= 0);
const end = script.indexOf("function parseHTML");
assert.ok(end > start);
const core = script.slice(start, end);
const detection = script.slice(script.indexOf("function detectType"), script.indexOf("function initialImage"));
vm.runInContext(core + detection + "\nglobalThis.scanLines = text => recoverJSONLinks(null, text, ''); globalThis.parse = parseJSONBackup; globalThis.merge = mergeBackup;", context);
const parse = (value) => JSON.parse(JSON.stringify(context.parse(typeof value === "string" ? value : JSON.stringify(value))));
const sample = {
  bookmarks: [
    { url: "https://example.org/a", title: "Artigo", description: "Minha nota", imageUrl: "https://example.org/a.jpg", createdAt: 1700000000000 },
    { url: "https://example.org/b", title: "Outro", createdAt: 1700000001000 },
  ],
  collections: [{ name: "Leituras", bookmarkUrls: ["https://example.org/a"] }],
};
test("Savr preserva títulos, notas, miniaturas, datas e pertencimento às coleções", () => {
  const data = parse(sample);
  assert.equal(data.format, "Savr");
  assert.equal(data.invalid, 0);
  assert.equal(data.bookmarks[0].folderId, data.folders[0].id);
  assert.equal(data.bookmarks[0].note, "Minha nota");
  assert.equal(data.bookmarks[0].image, sample.bookmarks[0].imageUrl);
  assert.equal(data.bookmarks[0].createdAt, sample.bookmarks[0].createdAt);
  assert.equal(data.bookmarks[1].folderId, null);
});
test("BOM, referências sem barra final, coleções vazias e duplicados são tratados", () => {
  const data = parse("\uFEFF" + JSON.stringify({
    bookmarks: [{ url: "https://example.org", title: "Teste" }, { url: "https://example.org/" }],
    collections: [{ name: "Pasta", bookmarkUrls: ["https://example.org/"] }, { name: "Vazia", bookmarkUrls: [] }],
  }));
  assert.equal(data.folders.length, 2);
  assert.equal(data.bookmarks[0].folderId, data.folders[0].id);
  assert.equal(context.merge({ bookmarks: [], folders: [] }, data).bookmarks.length, 1);
});
test("links inválidos são contados, e vínculos ambíguos são informados na prévia", () => {
  const data = parse({
    bookmarks: [...sample.bookmarks, { url: "javascript:alert(1)" }],
    collections: [
      ...sample.collections,
      { name: "Segunda", bookmarkUrls: ["https://example.org/a", "https://example.org/ausente"] },
    ],
  });
  assert.equal(data.invalid, 1);
  assert.equal(data.warnings.length, 2);
  assert.equal(data.bookmarks[0].folderId, data.folders[0].id);
});
test("backup Save It! preserva conclusão e distingue JSON malformado de formato desconhecido", () => {
  const native = parse({ folders: [], bookmarks: [{ url: "https://example.org", done: true, completedAt: 1234 }] });
  assert.equal(native.bookmarks[0].done, true);
  assert.equal(native.bookmarks[0].completedAt, 1234);
  assert.throws(() => parse("{bad"), /sintaxe/);
  assert.throws(() => parse({ other: [] }), /formato não foi reconhecido/);
});
test("títulos e descrições longos são preservados integralmente", () => {
  const bookmark = { ...sample.bookmarks[0], title: "Título ".repeat(100), description: "Descrição ".repeat(600) };
  const data = parse({ bookmarks: [bookmark], collections: sample.collections });
  assert.equal(data.bookmarks[0].title, bookmark.title);
  assert.equal(data.bookmarks[0].note, bookmark.description);
});
test("formato desconhecido recupera cada URL uma vez em Sem pasta, como pendente", () => {
  const data = parse({entries: [
    { href: "https://example.org", thumbnail_url: "https://cdn.example.org/thumb" },
    { children: ["https://example.org/", "http://example.net/watch?v=1#part"], done: true },
    { html: '<a href="https://example.com/?a=1&amp;b=2"><img src="https://example.com/mini"></a>' },
    { value: "https://user:password@example.org/privado" },
  ]});
  assert.equal(data.linksOnly, true);
  assert.deepEqual(data.folders, []);
  assert.deepEqual(data.bookmarks.map(b => b.url), ["https://example.org/", "http://example.net/watch?v=1#part", "https://example.com/?a=1&b=2"]);
  assert.ok(data.bookmarks.every(b => b.folderId === null && !b.done && !b.note && !b.image));
});
test("JSON truncado recupera strings escapadas e ignora imagens auxiliares", () => {
  const damaged = String.raw`{"items":[{"url":"https:\/\/example.org\/um","imageUrl":"https://example.org/mini"},{"url":"https:\u002f\u002fexample.net/dois"}`;
  assert.deepEqual(parse(damaged).bookmarks.map(b => b.url), ["https://example.org/um", "https://example.net/dois"]);
});
test("estrutura conhecida danificada recupera links sem recriar a pasta inválida", () => {
  const data = parse({ folders: [{name:"Pasta"}], bookmarks: [{url:"https://example.org", done:true}] });
  assert.equal(data.linksOnly, true);
  assert.equal(data.bookmarks[0].done, false);
  assert.deepEqual(parse({ folders: [], bookmarks: [{href:"https://example.net"}] }).bookmarks.map(x => x.url), ["https://example.net/"]);
  assert.throws(() => parse({folders:[], bookmarks:Array(20001).fill({url:"https://example.org"})}), /limite/);
  assert.throws(() => parse({entries:["file:///abc", "javascript:void(0)"]}), /Nenhum link HTTP/);
});

test("leitura linha por linha distingue páginas de miniaturas, texto auxiliar e domínios inválidos", () => {
  const backup = {
    bookmarks: [
      {url: "https://example.org/watch?v=1#x", imageUrl: "https://example.org/capa", description: "https://example.com/nota"},
      {url: "http://example.net/pagina", preview: {image: {url: "https://example.org/banner"}}},
      {url: "https://-invalido.example/"},
    ],
    collections: [{bookmarkUrls: ["http://example.net/pagina"]}],
  };
  for (const text of [JSON.stringify(backup), JSON.stringify(backup, null, 2)]) {
    const data = context.scanLines(text);
    assert.deepEqual(Array.from(data.bookmarks, b => b.url), ["https://example.org/watch?v=1#x", "http://example.net/pagina"]);
  }
  const damaged = '"título interrompido\r\n"url":"https://example.org/a"\n"url":"HTTP://example.net/b"';
  assert.deepEqual(Array.from(context.scanLines(damaged).bookmarks, b => b.url), ["https://example.org/a", "http://example.net/b"]);
});

test("JSON de outros exportadores mantém pastas, subpastas e referências a IDs", () => {
  const data = parse({
    groups: [
      { id: 1, title: "Estudos", children: [{ name: "Aulas", links: [{ href: "https://youtu.be/dQw4w9WgXcQ", title: "Vídeo" }] }] },
      { id: 2, name: "Referências", parentId: 1 },
    ],
    entries: [{ address: "https://example.org/b", title: "Artigo", folderId: 2 }],
    extra: "Veja também http://example.net/c e https://example.com/d.",
  });
  const [studies, classes, references] = data.folders;
  assert.deepEqual([studies.name, classes.name, references.name], ["Estudos", "Aulas", "Referências"]);
  assert.deepEqual([classes.parentId, references.parentId], [studies.id, studies.id]);
  assert.deepEqual(data.bookmarks.map(b => [b.title, b.folderId, b.type]), [
    ["Vídeo", classes.id, "video"], ["Artigo", references.id, "site"],
    ["example.net", null, "site"], ["example.com", null, "site"],
  ]);
  assert.equal(data.bookmarks.at(-1).url, "https://example.com/d");
});

test("JSON por linha combina registros completos com os links de linhas danificadas", () => {
  const data = parse([
    JSON.stringify({ type: "folder", title: "Aulas", items: ["Veja https://example.org/a agora"] }),
    '{"url":"https://example.net/b"',
    'Leia https://example.com/c;https://example.com/d hoje.',
  ].join("\n"));
  assert.equal(data.bookmarks[0].folderId, data.folders[0].id);
  assert.deepEqual(data.bookmarks.map(b => b.url), [
    "https://example.org/a", "https://example.net/b", "https://example.com/c", "https://example.com/d",
  ]);
});

test("JSON com nomes de pasta e caminhos mantém o destino dos marcadores", () => {
  const data = parse({
    folders: [{ id: "a", name: "Estudos" }, { id: "b", name: "Vídeos", parentId: "a" }],
    bookmarks: [
      { url: "https://example.org", folder: "Estudos" },
      { url: "https://example.net", folderPath: ["Estudos", "Vídeos"] },
    ],
  });
  assert.deepEqual(data.bookmarks.map(b => b.folderId), data.folders.map(f => f.id));
});
