// NPS: % de promotores (9–10) menos % de detratores (0–6). Puro e testado.
export function calcularNps(notas: number[]) {
  const n = notas.length;
  const promotores = notas.filter((x) => x >= 9).length;
  const detratores = notas.filter((x) => x <= 6).length;
  return { respostas: n, promotores, neutros: n - promotores - detratores, detratores, nps: n ? Math.round(((promotores - detratores) / n) * 100) : null };
}
