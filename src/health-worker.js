import { scanTextStream, scanZipStream } from "./lib/health-scan.js";

let lastProgress = 0;

function report(progress) {
  const now = Date.now();
  if (now - lastProgress < 180) return;
  lastProgress = now;
  self.postMessage({ type: "progress", ...progress });
}

self.onmessage = async (event) => {
  const { file, since } = event.data || {};
  try {
    if (!file) throw new Error("Choose an export.zip or export.xml file.");
    const name = String(file.name || "").toLowerCase();
    const zip = name.endsWith(".zip") || file.type === "application/zip" || file.type === "application/x-zip-compressed";
    const payload = zip
      ? await scanZipStream(file.stream(), since || null, report)
      : await scanTextStream(file.stream(), since || null, report);
    self.postMessage({ type: "done", payload });
  } catch (error) {
    self.postMessage({ type: "error", message: error?.message || "Could not read that export." });
  }
};
