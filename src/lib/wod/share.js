export async function downloadWodPng(wod, tier = "intermediate") {
  await document.fonts?.ready;
  const width = 1080;
  const pad = 64;
  const inner = width - pad * 2;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = "600 32px Poppins, sans-serif";
  const blocks = layout(ctx, wod, inner);
  canvas.width = width;
  canvas.height = blocks.height + pad;
  paint(canvas.getContext("2d"), wod, width, blocks);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't draw that card.");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "built-wod.png";
  link.click();
  URL.revokeObjectURL(url);
}

function layout(ctx, wod, inner) {
  const lines = [];
  const add = (text, font, color, gap) => {
    ctx.font = font;
    wrap(ctx, text, inner).forEach((line) => lines.push({ line, font, color, gap }));
  };
  add("BUILD A WOD", "700 28px Poppins, sans-serif", "#8b95a8", 18);
  add(wod.title, "800 italic 72px Poppins, sans-serif", "#f4f7fb", 16);
  add(wod.format, "700 36px Poppins, sans-serif", "#ff7a1a", 8);
  if (wod.cap) add(`CAP ${wod.cap}`, "700 28px Poppins, sans-serif", "#22d3ee", 28);
  if (wod.partnerNote) add(wod.partnerNote, "600 30px Poppins, sans-serif", "#f4f7fb", 20);
  if (wod.strength?.tiers) {
    add("STRENGTH", "700 26px Poppins, sans-serif", "#ffd23f", 10);
    add(wod.strength.tiers[tier].line, "600 32px Poppins, sans-serif", "#f4f7fb", 8);
    if (wod.strength.jesse) add(`Jesse · ${wod.strength.jesse}`, "500 28px Poppins, sans-serif", "#c6f531", 8);
    if (wod.strength.build) add(wod.strength.build, "500 28px Poppins, sans-serif", "#8b95a8", 24);
  }
  add("WORKOUT", "700 26px Poppins, sans-serif", "#c6f531", 12);
  wod.movements.forEach((movement) => {
    if (movement.slots?.length) {
      add(movement.who || movement.name, "700 32px Poppins, sans-serif", "#f4f7fb", 6);
      movement.slots.forEach((slot) => add(`${slot.name} · ${slot.text}`, "500 28px Poppins, sans-serif", "#c6f531", 8));
    } else {
      add(movement.tiers?.[tier]?.text || movement.line, "600 34px Poppins, sans-serif", "#f4f7fb", 8);
      if (movement.jesse) add(`Jesse · ${movement.jesse}`, "500 28px Poppins, sans-serif", "#c6f531", 14);
    }
  });
  add(wod.stimulus, "500 28px Poppins, sans-serif", "#8b95a8", 12);
  if (wod.loadNote) add(wod.loadNote, "500 26px Poppins, sans-serif", "#8b95a8", 20);
  add("WARM-UP", "700 26px Poppins, sans-serif", "#22d3ee", 10);
  wod.warmup.forEach((item) => add(item, "500 28px Poppins, sans-serif", "#f4f7fb", 8));
  let height = 80;
  lines.forEach((item) => {
    ctx.font = item.font;
    height += 42 + item.gap;
  });
  return { lines, height: height + 40 };
}

function paint(ctx, wod, width, blocks) {
  ctx.fillStyle = "#070c18";
  ctx.fillRect(0, 0, width, blocks.height + 64);
  ctx.fillStyle = "#10192c";
  roundRect(ctx, 36, 36, width - 72, blocks.height - 8, 28);
  ctx.fill();
  ctx.strokeStyle = "rgba(198,245,49,.45)";
  ctx.lineWidth = 3;
  ctx.stroke();
  let y = 100;
  blocks.lines.forEach((item) => {
    ctx.font = item.font;
    ctx.fillStyle = item.color;
    ctx.fillText(item.line, 72, y);
    y += 42 + item.gap;
  });
}

function wrap(ctx, text, max) {
  const words = String(text || "").split(" ");
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  });
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
