/** Allontana i punti più vicini di `minimo`, ciascuno di metà strada, finché nessuno si tocca. */
export function separa(punti, minimo) {
  const q = punti.map((p) => ({ x: p.x, y: p.y }));
  for (let giro = 0; giro < 40; giro += 1) {
    let mosso = false;
    for (let i = 0; i < q.length; i += 1) for (let j = i + 1; j < q.length; j += 1) {
      let dx = q[j].x - q[i].x, dy = q[j].y - q[i].y, d = Math.hypot(dx, dy);
      if (d >= minimo - 0.5) continue;
      if (d < 0.01) { dx = 1; dy = 0; d = 1; }   // proprio nello stesso punto: uno a destra, uno a sinistra
      const k = (minimo - Math.hypot(q[j].x - q[i].x, q[j].y - q[i].y)) / 2 / d;
      q[i].x -= dx * k; q[i].y -= dy * k; q[j].x += dx * k; q[j].y += dy * k; mosso = true;
    }
    if (!mosso) break;
  }
  return q;
}
