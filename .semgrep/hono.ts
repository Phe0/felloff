// Test fixture for hono.yml. Intentionally vulnerable, never imported.
import { exec, execFile, spawn } from "node:child_process";
import * as cp from "child_process";
import { readFile } from "node:fs/promises";
import fs from "node:fs";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { html, raw } from "hono/html";

const app = new Hono();

app.get("/command/:id", async (c) => {
  const host = c.req.query("host");
  // ruleid: hono-command-injection
  exec("ping -c 1 " + host);
  // ruleid: hono-command-injection
  exec(`ping -c 1 ${c.req.param("id")}`, () => {});
  const { target } = await c.req.json();
  // ruleid: hono-command-injection
  cp.execSync(target);
  // ruleid: hono-command-injection
  spawn(getCookie(c, "bin"), []);
  // ruleid: hono-command-injection
  spawn("ping", [host], { shell: true });
  // ok: hono-command-injection
  execFile("ping", ["-c", "1", host]);
  // ok: hono-command-injection
  exec("ping -c " + Number(c.req.query("count")) + " localhost");
  // ok: hono-command-injection
  /^[a-z]+$/.exec(host);
  // ok: hono-command-injection
  exec("uptime");
});

app.get("/code", (c) => {
  // ruleid: hono-code-injection
  eval(c.req.query("js"));
  // ok: hono-code-injection
  eval("1 + 1");
});

app.get("/ssrf", async (c) => {
  // ruleid: hono-ssrf
  await fetch(c.req.query("url"));
  const body = await c.req.parseBody();
  // ruleid: hono-ssrf
  await fetch(`https://${body.host}/x`, { method: "POST" });
  // ok: hono-ssrf
  await fetch(`https://api.test/${encodeURIComponent(c.req.query("id"))}`);
  // ok: hono-ssrf
  await fetch("https://api.test", { body: c.req.query("q") });
});

app.get("/path", async (c) => {
  // ruleid: hono-path-traversal
  await readFile("./files/" + c.req.query("name"));
  // ruleid: hono-path-traversal
  fs.createReadStream(c.req.header("x-file"));
  // ok: hono-path-traversal
  await readFile("./files/a.txt");
});

app.get("/sql", async (c) => {
  const id = c.req.query("id");
  // ruleid: hono-sql-injection
  await db.query(`SELECT * FROM users WHERE id = '${id}'`);
  // ok: hono-sql-injection
  await db.query("SELECT * FROM users WHERE id = $1", [id]);
  // ok: hono-sql-injection
  await db.execute(sql`SELECT * FROM users WHERE id = ${id}`);
  // ruleid: hono-sql-injection
  await db.execute(sql.raw(id));
  // ruleid: hono-sql-injection
  await db.execute(sql`SELECT * FROM users ORDER BY ${sql.raw(id)}`);
});

app.get("/redirect", (c) => {
  // ruleid: hono-open-redirect
  if (c.req.query("a")) return c.redirect(c.req.query("redirect_uri"));
  // ok: hono-open-redirect
  return c.redirect("/login?next=" + encodeURIComponent(c.req.path));
});

app.get("/xss", (c) => {
  const name = c.req.query("name");
  // ruleid: hono-xss
  if (name === "a") return c.html(`<p>${name}</p>`);
  // ruleid: hono-xss
  if (name === "b") return c.html(html`<p>${raw(name)}</p>`);
  // ok: hono-xss
  return c.html(html`<p>${name}</p>`);
});
