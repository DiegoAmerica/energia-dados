import type { Metadata } from "next";
import Link from "next/link";
import Documento from "@/components/Documento";
import { BRAND } from "@/lib/brand";
import { LEGAL, TERMOS_DATA } from "@/lib/legal";

export const metadata: Metadata = { title: "Termos de Uso" };

export default function PaginaTermos() {
  return (
    <Documento titulo="Termos de Uso" atualizado={TERMOS_DATA}>
      <p>
        Estes termos regulam o uso da plataforma <b>{BRAND.nome}</b>, operada por <b>{LEGAL.controlador}</b>
        {LEGAL.cnpj ? <>, CNPJ {LEGAL.cnpj}</> : null}. Ao pedir acesso e marcar o aceite, você declara que leu e concorda
        com estes termos e com a <Link href="/privacidade">Política de Privacidade</Link>.
      </p>

      <h2>1. O serviço</h2>
      <p>
        A plataforma reúne, num painel, informações do setor elétrico: tarifas das distribuidoras, bandeiras
        tarifárias, PLD, tributos e cotações de fornecedores de energia. As tarifas, as bandeiras e o PLD vêm de dados
        abertos da ANEEL e da CCEE. As cotações e os tributos são informados pela administração da plataforma.
      </p>

      <h2>2. Cadastro e acesso</h2>
      <ul>
        <li>O acesso depende de aprovação do administrador, que pode negá-lo, suspendê-lo ou encerrá-lo.</li>
        <li>Você deve informar dados verdadeiros e mantê-los atualizados.</li>
        <li>A conta é <b>pessoal e intransferível</b>. Não compartilhe a senha. Você responde pelo uso feito com ela.</li>
        <li>Avise o administrador imediatamente se suspeitar de uso indevido da sua conta.</li>
      </ul>

      <h2>3. Confidencialidade das cotações</h2>
      <p>
        As cotações de fornecedores são informações comerciais recebidas em caráter reservado. Você se compromete a
        usá-las só para a sua atividade profissional e a <b>não divulgar, publicar, revender ou repassar</b> esses
        preços, no todo ou em parte, a terceiros, nem identificá-los por fornecedor fora da plataforma, salvo
        autorização por escrito.
      </p>

      <h2>4. Uso proibido</h2>
      <ul>
        <li>Extrair dados de forma automatizada (robôs, scraping) ou copiar a base em massa.</li>
        <li>Tentar acessar áreas, contas ou dados sem permissão, ou burlar mecanismos de segurança.</li>
        <li>Sobrecarregar, interferir ou fazer engenharia reversa do sistema.</li>
        <li>Usar a plataforma para fins ilícitos ou contrários a estes termos.</li>
      </ul>

      <h2>5. Natureza das informações</h2>
      <p>
        O conteúdo tem caráter <b>informativo</b>. Buscamos manter os dados corretos e atualizados, mas as fontes
        públicas podem ter atrasos, correções ou erros, e as cotações valem só nas condições e na data informadas
        pelo fornecedor. As informações <b>não são recomendação</b> de compra, venda, migração para o mercado livre,
        investimento, nem aconselhamento jurídico ou tributário. Confira os valores nas fontes oficiais e com os
        fornecedores antes de decidir.
      </p>

      <h2>6. Disponibilidade</h2>
      <p>
        O serviço pode ficar indisponível por manutenção, falhas de terceiros (hospedagem, bancos de dados, fontes
        públicas) ou motivos de força maior. Não garantimos funcionamento ininterrupto. Funcionalidades podem ser
        criadas, alteradas ou removidas.
      </p>

      <h2>7. Notificações</h2>
      <p>
        Os avisos no aparelho são opcionais. Você liga e desliga quando quiser, e a ausência ou o atraso de um aviso
        não gera responsabilidade: confira sempre o painel.
      </p>

      <h2>8. Propriedade intelectual</h2>
      <p>
        O software, o layout, as marcas e o tratamento e organização dos dados pertencem ao operador da plataforma.
        Os dados públicos da ANEEL e da CCEE seguem as licenças das respectivas fontes.
      </p>

      <h2>9. Responsabilidade</h2>
      <p>
        Na máxima extensão permitida pela lei, o operador não responde por decisões tomadas com base nas
        informações da plataforma, por lucros cessantes ou por danos indiretos. Nada nestes termos afasta direitos
        que a lei não permita limitar.
      </p>

      <h2>10. Encerramento</h2>
      <p>
        Você pode pedir o encerramento da conta a qualquer momento. O descumprimento destes termos, em especial o
        item 3, autoriza o bloqueio imediato do acesso, sem prejuízo de outras medidas cabíveis.
      </p>

      <h2>11. Alterações</h2>
      <p>
        Estes termos podem ser atualizados. Quando houver mudança relevante, pediremos um novo aceite no seu próximo
        acesso. Se não concordar, você pode deixar de usar a plataforma.
      </p>

      <h2>12. Lei e foro</h2>
      <p>
        Estes termos seguem as leis brasileiras.
        {LEGAL.foro
          ? <> Fica eleito o foro da comarca de {LEGAL.foro} para resolver eventuais conflitos, ressalvado o foro do domicílio do consumidor quando a lei o assegurar.</>
          : <> Eventuais conflitos serão resolvidos no foro competente segundo a lei.</>}
      </p>
    </Documento>
  );
}
