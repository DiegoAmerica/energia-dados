// Monta as tabelas "ano × tipo de energia" da página de preços.
//
// Regras:
//  - horizonte: 5 anos a partir do ano vigente (ex.: 2026–2030);
//  - usa a cotação mais recente de cada fornecedor × submercado × tipo × período;
//  - preço anual = produto anual; se não houver, média ponderada (em meses) dos produtos
//    menores dentro do ano, do mais fino para o mais grosso (mês → trimestre → semestre);
//  - por coluna (tipo), vence o fornecedor com a menor média nos 5 anos, entre os que
//    cotaram todos os anos (se ninguém cotou todos, os de maior cobertura).

export type CotacaoBase = {
  fornecedor: string; submercado: string; tipo_energia: string;
  periodo_inicio: string; periodo_fim: string; preco: number; data_cotacao: string;
};

export type Coluna = {
  tipo: string;
  fornecedor: string | null;
  anos: (number | null)[];
  media: number | null;
  cobertura: number;          // anos cotados pelo vencedor
  concorrentes: { fornecedor: string; media: number; cobertura: number }[];
};

export type TabelaSub = { submercado: string; anos: number[]; colunas: Coluna[] };

const ORDEM_TIPOS = ["CONV", "I50", "I100", "I0", "CQ5"];

const meses = (ini: string, fim: string) => {
  const [a1, m1] = ini.split("-").map(Number);
  const [a2, m2] = fim.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) + 1;
};

/** Preço de um fornecedor num ano, a partir das cotações dele (já filtradas por sub e tipo). */
export function precoAnual(cots: CotacaoBase[], ano: number): number | null {
  const ini = `${ano}-01-01`, fim = `${ano}-12-31`;
  const anual = cots.find((c) => c.periodo_inicio === ini && c.periodo_fim === fim);
  if (anual) return anual.preco;
  const dentro = cots.filter((c) => c.periodo_inicio >= ini && c.periodo_fim <= fim);
  for (const tam of [1, 3, 6]) {                       // mês, trimestre, semestre
    const nivel = dentro.filter((c) => meses(c.periodo_inicio, c.periodo_fim) === tam);
    if (nivel.length) {
      // todos do mesmo tamanho: a média ponderada por meses vira média simples
      return nivel.reduce((s, c) => s + c.preco, 0) / nivel.length;
    }
  }
  return null;
}

export function montarTabelas(cotacoes: CotacaoBase[], anoInicial: number, nAnos = 5): TabelaSub[] {
  const anos = Array.from({ length: nAnos }, (_, i) => anoInicial + i);

  // cotação mais recente por fornecedor × sub × tipo × período
  const ultima = new Map<string, CotacaoBase>();
  for (const c of [...cotacoes].sort((a, b) => a.data_cotacao.localeCompare(b.data_cotacao))) {
    ultima.set([c.fornecedor, c.submercado, c.tipo_energia, c.periodo_inicio, c.periodo_fim].join("|"), c);
  }
  const base = [...ultima.values()];

  const ORDEM_SUBS = ["SE/CO", "S", "NE", "N"];
  const subs = [...new Set(base.map((c) => c.submercado))]
    .sort((a, b) => ORDEM_SUBS.indexOf(a) - ORDEM_SUBS.indexOf(b));
  return subs.map((submercado) => {
    const doSub = base.filter((c) => c.submercado === submercado);
    const rank = (t: string) => (ORDEM_TIPOS.includes(t) ? ORDEM_TIPOS.indexOf(t) : 99);
    const tipos = [...new Set(doSub.map((c) => c.tipo_energia))].sort((a, b) => rank(a) - rank(b));

    const colunas: Coluna[] = tipos.map((tipo) => {
      const doTipo = doSub.filter((c) => c.tipo_energia === tipo);
      const porForn = [...new Set(doTipo.map((c) => c.fornecedor))].map((fornecedor) => {
        const valores = anos.map((a) => precoAnual(doTipo.filter((c) => c.fornecedor === fornecedor), a));
        const ok = valores.filter((v): v is number => v != null);
        return { fornecedor, valores, cobertura: ok.length,
                 media: ok.length ? ok.reduce((s, v) => s + v, 0) / ok.length : Infinity };
      }).filter((f) => f.cobertura > 0);

      if (!porForn.length) {
        return { tipo, fornecedor: null, anos: anos.map(() => null), media: null, cobertura: 0, concorrentes: [] };
      }
      const maxCob = Math.max(...porForn.map((f) => f.cobertura));
      const elegiveis = porForn.filter((f) => f.cobertura === maxCob).sort((a, b) => a.media - b.media);
      const melhor = elegiveis[0];
      return {
        tipo, fornecedor: melhor.fornecedor, anos: melhor.valores, media: melhor.media, cobertura: melhor.cobertura,
        concorrentes: porForn
          .map((f) => ({ fornecedor: f.fornecedor, media: f.media, cobertura: f.cobertura }))
          .sort((a, b) => b.cobertura - a.cobertura || a.media - b.media),
      };
    });
    return { submercado, anos, colunas };
  });
}

export type MelhorAno = { ano: number; preco: number; fornecedor: string };
export type MelhoresTipo = { tipo: string; anos: (MelhorAno | null)[] };

/** Ultima cotação de cada fornecedor × sub × tipo × período. */
function maisRecentes(cotacoes: CotacaoBase[]): CotacaoBase[] {
  const ultima = new Map<string, CotacaoBase>();
  for (const c of [...cotacoes].sort((a, b) => a.data_cotacao.localeCompare(b.data_cotacao))) {
    ultima.set([c.fornecedor, c.submercado, c.tipo_energia, c.periodo_inicio, c.periodo_fim].join("|"), c);
  }
  return [...ultima.values()];
}

/**
 * Melhor (menor) preço de cada ano, por tipo de energia, num submercado — ano a ano,
 * podendo ser um fornecedor diferente em cada ano (é o que vai no aviso diário).
 */
export function melhoresPorAno(cotacoes: CotacaoBase[], submercado: string, anoInicial: number, nAnos = 5): MelhoresTipo[] {
  const anos = Array.from({ length: nAnos }, (_, i) => anoInicial + i);
  const doSub = maisRecentes(cotacoes).filter((c) => c.submercado === submercado);
  const rank = (t: string) => (ORDEM_TIPOS.includes(t) ? ORDEM_TIPOS.indexOf(t) : 99);
  const tipos = [...new Set(doSub.map((c) => c.tipo_energia))].sort((a, b) => rank(a) - rank(b));
  return tipos.map((tipo) => {
    const doTipo = doSub.filter((c) => c.tipo_energia === tipo);
    const fornecedores = [...new Set(doTipo.map((c) => c.fornecedor))];
    return {
      tipo,
      anos: anos.map((ano) => {
        let melhor: MelhorAno | null = null;
        for (const f of fornecedores) {
          const p = precoAnual(doTipo.filter((c) => c.fornecedor === f), ano);
          if (p != null && (!melhor || p < melhor.preco)) melhor = { ano, preco: p, fornecedor: f };
        }
        return melhor;
      }),
    };
  }).filter((t) => t.anos.some(Boolean));
}
