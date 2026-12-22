// Spec 074: the form's endpoint, run against a real SQLite with D1's few calls on top.
// @ts-expect-error no @types/node here, as in the app
import { readFileSync } from "node:fs";
// @ts-expect-error as above
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import worker from "../../static/_worker.js";

const SITE = "https://intportal.app";
const schema = readFileSync(new URL("../../feedback.sql", import.meta.url), "utf8");
let db: any;
const d1 = () => ({
  prepare: (sql: string) => ({
    args: [] as unknown[],
    bind(...args: unknown[]) {
      return { ...this, args };
    },
    async first(col: string) {
      return db.prepare(sql).get(...this.args)?.[col] ?? null;
    },
    async run() {
      db.prepare(sql).run(...this.args);
    },
  }),
});
const rows = () => db.prepare("SELECT kind, message, contact, version, platform FROM feedback").all().map((r: object) => ({ ...r }));
const post = (body: unknown, { headers = {}, env = { FEEDBACK: d1() } as object, method = "POST" } = {}) =>
  worker.fetch(
    new Request(`${SITE}/api/feedback`, {
      method,
      headers: { "Content-Type": "application/json", Origin: SITE, ...headers },
      body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    }),
    env,
  );
const good = { kind: "problem", message: "The schedule is blank after I sync.", contact: "", version: "0.7.0", platform: "android" };

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(schema);
});

describe("074 the feedback endpoint", () => {
  it("C3 keeps a message, and only what the form shows", async () => {
    const r = await post({ ...good, message: `  ${good.message}\n`, student: "2024-00001-MN-0" });
    expect(r.status).toBe(200);
    expect(rows()).toEqual([good]);
  });

  it("C3 works with only a kind and a message", async () => {
    expect((await post({ kind: "idea", message: "Dark icons" })).status).toBe(200);
    expect(rows()).toEqual([{ kind: "idea", message: "Dark icons", contact: "", version: "", platform: "" }]);
  });

  it("C6 refuses what isn't a message", async () => {
    for (const bad of [{ ...good, message: " a " }, { ...good, message: "x".repeat(2001) }, { ...good, kind: "spam" }, { ...good, message: 5 }, { ...good, contact: "x".repeat(101) }, "nope", "null", "[]"]) {
      expect((await post(bad)).status).toBe(400);
    }
    expect((await post({ ...good, extra: "x".repeat(20_000) })).status).toBe(413);
    expect((await post(good, { method: "GET" })).status).toBe(405);
    expect(rows()).toEqual([]);
  });

  it("C6 drops a version or a phone it doesn't know, and keeps the message", async () => {
    await post({ ...good, version: "<b>", platform: "fridge" });
    expect(rows()).toEqual([{ ...good, version: "", platform: "" }]);
  });

  it("C6 takes out control characters, so a message can't drive the terminal that prints it", async () => {
    await post({ ...good, message: "one\r\ntwo\u001b[2J\u0007 \u009bthree\u202e", contact: "a\u001b[31m\nb" });
    expect(rows()[0]).toMatchObject({ message: "one\ntwo[2J three", contact: "a[31mb" });
  });

  it("C6 only answers this site's own form", async () => {
    expect((await post(good, { headers: { Origin: "https://example.com" } })).status).toBe(403);
    expect((await post(good, { headers: { "Content-Type": "text/plain" } })).status).toBe(415);
    expect(rows()).toEqual([]);
  });

  it("C6 a bot that fills the hidden field is told it worked, and nothing is kept", async () => {
    expect((await post({ ...good, website: "http://spam" })).status).toBe(200);
    expect(rows()).toEqual([]);
  });

  it("C6 stops at 100 an hour", async () => {
    const at = Math.floor(Date.now() / 1000);
    const add = (n: number, when: number) => {
      for (let i = 0; i < n; i++) db.prepare("INSERT INTO feedback (at, kind, message, contact, version, platform) VALUES (?, 'idea', 'x', '', '', '')").run(when);
    };
    add(200, at - 4000);
    add(99, at - 60);
    expect((await post(good)).status).toBe(200);
    expect((await post(good)).status).toBe(429);
  });

  it("C7 a message is deleted after a year", async () => {
    const day = 86_400;
    const at = Math.floor(Date.now() / 1000);
    for (const [m, when] of [["old", at - 366 * day], ["kept", at - 364 * day]]) db.prepare("INSERT INTO feedback (at, kind, message, contact, version, platform) VALUES (?, 'idea', ?, '', '', '')").run(when, m);
    await post(good);
    expect(rows().map((r: { message: string }) => r.message)).toEqual(["kept", good.message]);
  });

  it("C5 says so when it isn't connected or the database fails", async () => {
    expect((await post(good, { env: {} })).status).toBe(503);
    db.exec("CREATE TRIGGER stuck BEFORE DELETE ON feedback BEGIN SELECT RAISE(ABORT, 'no'); END");
    db.exec("INSERT INTO feedback (at, kind, message, contact, version, platform) VALUES (0, 'idea', 'old', '', '', '')");
    expect((await post(good)).status).toBe(503);
    expect(rows().length, "not kept, so sending again doesn't store it twice").toBe(1);
    db.exec("DROP TABLE feedback");
    expect((await post(good)).status).toBe(503);
  });

  it("leaves every other path to the files", async () => {
    const r = await worker.fetch(new Request(`${SITE}/help`), { ASSETS: { fetch: async () => new Response("page") } });
    expect(await r.text()).toBe("page");
  });
});
