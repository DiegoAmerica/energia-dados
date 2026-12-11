// Cores e nomes das bandeiras (servidor e navegador).
export const BANDEIRAS: Record<string, { nome: string; cor: string; texto: string }> = {
  verde:     { nome: "Verde",            cor: "#16a34a", texto: "#ffffff" },
  amarela:   { nome: "Amarela",          cor: "#facc15", texto: "#1f2937" },
  vermelha1: { nome: "Vermelha P1",      cor: "#ef4444", texto: "#ffffff" },
  vermelha2: { nome: "Vermelha P2",      cor: "#991b1b", texto: "#ffffff" },
  escassez:  { nome: "Escassez Hídrica", cor: "#7e22ce", texto: "#ffffff" },
};
export const corBandeira = (codigo: string) => BANDEIRAS[codigo] ?? { nome: codigo, cor: "#64748b", texto: "#fff" };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
  "setembro", "outubro", "novembro", "dezembro"];
/** "2026-12-01" -> "dezembro de 2026" */
export const mesExtenso = (d: string) => `${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;
