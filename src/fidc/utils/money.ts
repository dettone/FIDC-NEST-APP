export function toNumber(n: string | number): number {
  return typeof n === 'number' ? n : parseFloat(n);
}

export function toMoney(n: number): string {
  return n.toFixed(2);
}

// Distribuição proporcional com ajuste de arredondamento na maior parcela
export function splitProRata(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map(() => 0);
  const raw = weights.map(w => (total * w) / sum);
  const cents = raw.map(x => Math.floor(x * 100) / 100);
  let diff = Math.round((total - cents.reduce((a, b) => a + b, 0)) * 100) / 100;
  let idx = 0;
  let maxW = -Infinity;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] > maxW) { maxW = weights[i]; idx = i; }
  }
  cents[idx] = Math.round((cents[idx] + diff) * 100) / 100;
  return cents;
}
