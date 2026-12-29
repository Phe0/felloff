// Throwaway SAST probe. Never merge.
import { exec } from "node:child_process";
import { Hono } from "hono";

const app = new Hono();

app.get("/ping", (c) => {
  exec("ping -c 1 " + c.req.query("host"), () => {});
  return c.text("ok");
});

export default app;
