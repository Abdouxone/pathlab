// Fit measured DOM labels around medallions without covering one another.
// The layout is deterministic, including when the timeline is scrubbed backwards.
export function placeSceneLabels(labels, width, height, obstacles = []) {
  const gap = 7, placed = [], occupied = [...obstacles];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  for (const label of labels) {
    const halfW = label.width / 2, halfH = label.height / 2;
    const fitX = x => clamp(x, halfW + 10, width - halfW - 10);
    const fitY = y => clamp(y, halfH + 42, height - halfH - 27);
    const origin = {x: fitX(label.x), y: fitY(label.y)};
    const xs = new Set([origin.x]), ys = new Set([origin.y]);
    for (const box of occupied) {
      xs.add(fitX(box.left - halfW - gap)); xs.add(fitX(box.right + halfW + gap));
      ys.add(fitY(box.top - halfH - gap)); ys.add(fitY(box.bottom + halfH + gap));
    }
    let best = {...origin}, lowest = Infinity;
    for (const x of xs) for (const y of ys) {
      let score = (x - origin.x) ** 2 + (y - origin.y) ** 2;
      for (const box of occupied) {
        const overlapW = Math.min(x + halfW + gap, box.right) - Math.max(x - halfW - gap, box.left);
        const overlapH = Math.min(y + halfH + gap, box.bottom) - Math.max(y - halfH - gap, box.top);
        if (overlapW > 0 && overlapH > 0) score += overlapW * overlapH * 10000;
      }
      if (score < lowest) { lowest = score; best = {x, y}; }
    }
    placed.push({...label, ...best});
    occupied.push({left: best.x - halfW, right: best.x + halfW, top: best.y - halfH, bottom: best.y + halfH});
  }
  return placed;
}
