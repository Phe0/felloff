// Throwaway SAST probe. Never merge.
import { exec } from "node:child_process";
import express from "express";

const app = express();

app.get("/ping", (req, res) => {
  exec("ping -c 1 " + req.query.host, (_err, stdout) => {
    res.type("text/plain").send(stdout);
  });
});

app.listen(3001);
