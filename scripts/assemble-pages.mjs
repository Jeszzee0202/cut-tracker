import { cpSync, rmSync } from "node:fs";

rmSync("dist/start", { recursive: true, force: true });
cpSync("dist-fresh", "dist/start", { recursive: true });
