// Dados jurídicos da plataforma, usados nos Termos de Uso e na Política de Privacidade.
// Preencha pelas variáveis de ambiente na Vercel (não precisa mexer no código):
//   LEGAL_CONTROLADOR  razão social de quem opera a plataforma
//   LEGAL_CNPJ         CNPJ (ou deixe vazio se pessoa física)
//   LEGAL_EMAIL        e-mail do encarregado / canal de privacidade
//   LEGAL_FORO         cidade/UF do foro (ex.: "São Paulo/SP")
//
// Mudou o texto dos termos ou da política? Troque a VERSÃO: todos os usuários
// precisam aceitar de novo no próximo acesso.
export const TERMOS_VERSAO = "2026-12-11";
export const TERMOS_DATA = "11 de dezembro de 2026";

export const LEGAL = {
  controlador: process.env.LEGAL_CONTROLADOR?.trim() || "o responsável pela plataforma Energia Dados",
  cnpj: process.env.LEGAL_CNPJ?.trim() || "",
  email: process.env.LEGAL_EMAIL?.trim() || "",
  foro: process.env.LEGAL_FORO?.trim() || "",
};
