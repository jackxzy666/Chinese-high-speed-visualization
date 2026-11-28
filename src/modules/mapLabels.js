// Reserve the measured text box before drawing the next label in a dense cluster.
export function drawMapLabel(ctx, occupied, bounds, point, text, offset) {
  const [x, y] = point;
  const width = ctx.measureText(text).width;
  const [w, h] = bounds;
  const right = x + 7;
  const left = x - width - 7;
  const xs = [x + offset[0], offset[0] < 0 ? right : left];
  for (const shift of [0, -14, 14, -28, 28, -42, 42, -56, 56, -70, 70, -84, 84]) {
    for (const candidate of xs) {
      const tx = Math.max(5, Math.min(w - width - 5, candidate));
      const ty = Math.max(14, Math.min(h - 4, y + offset[1] + shift));
      const box = { l: tx - 2, r: tx + width + 2, t: ty - 11, b: ty + 3 };
      if (occupied.some(a => box.l < a.r && box.r > a.l && box.t < a.b && box.b > a.t)) continue;
      if (Math.abs(ty - y) > 16) {
        ctx.save();
        ctx.strokeStyle = "rgba(152,171,167,0.55)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(Math.max(tx, Math.min(tx + width, x)), ty - 4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillText(text, tx, ty);
      occupied.push(box);
      return;
    }
  }
}
