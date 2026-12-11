import type { Metadata } from "next";
import Link from "next/link";
import Documento from "@/components/Documento";
import { BRAND } from "@/lib/brand";
import { LEGAL, TERMOS_DATA } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function PaginaPrivacidade() {
  const contato = LEGAL.email
    ? <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
    : <>o administrador da plataforma (pelo próprio painel ou pelo contato que você usou para pedir acesso)</>;
  return (
    <Documento titulo="Política de Privacidade" atualizado={TERMOS_DATA}>
      <p>
        Esta política explica como a plataforma <b>{BRAND.nome}</b> trata os seus dados pessoais, em conformidade com a
        Lei Geral de Proteção de Dados Pessoais (<b>LGPD, Lei nº 13.709/2018</b>) e com o Marco Civil da Internet
        (Lei nº 12.965/2014).
      </p>

      <h2>1. Quem é o controlador</h2>
      <p>
        O controlador dos dados é <b>{LEGAL.controlador}</b>{LEGAL.cnpj ? <>, CNPJ {LEGAL.cnpj}</> : null}. Dúvidas,
        pedidos e reclamações sobre dados pessoais podem ser enviados ao encarregado (art. 41 da LGPD): {contato}.
      </p>

      <h2>2. Quais dados coletamos</h2>
      <table>
        <thead><tr><th>Dado</th><th>Quando</th><th>Para quê</th></tr></thead>
        <tbody>
          <tr><td>Nome, e-mail e empresa (opcional)</td><td>No pedido de acesso</td><td>Identificar você, avaliar e liberar o acesso, falar com você sobre a conta</td></tr>
          <tr><td>Senha</td><td>No cadastro e na troca de senha</td><td>Autenticação. Guardamos só um código irreversível (hash scrypt), nunca a senha</td></tr>
          <tr><td>Registros de acesso: data e hora, IP, navegador/aparelho, páginas acessadas, entradas, saídas e tentativas de login com erro</td><td>A cada uso</td><td>Segurança, prevenção a fraudes e acessos indevidos e cumprimento do Marco Civil da Internet</td></tr>
          <tr><td>Preferências: distribuidoras que você segue, configuração do resumo de preços, tema claro/escuro</td><td>Quando você escolhe</td><td>Personalizar o painel e os avisos</td></tr>
          <tr><td>Inscrição de notificação do aparelho (endereço e chaves do serviço de push do navegador)</td><td>Só se você ativar as notificações</td><td>Enviar avisos de reajuste e o resumo de preços</td></tr>
          <tr><td>Aceite destes documentos: versão, data, hora e IP</td><td>No cadastro e a cada nova versão</td><td>Comprovar o aceite</td></tr>
        </tbody>
      </table>
      <p>
        Não coletamos dados sensíveis (art. 5º, II), não usamos cookies de publicidade ou de rastreamento e não
        vendemos dados. As tarifas, o PLD e as bandeiras exibidos vêm de bases públicas da ANEEL e da CCEE e não são
        dados pessoais.
      </p>

      <h2>3. Bases legais</h2>
      <ul>
        <li><b>Execução de contrato e procedimentos preliminares</b> (art. 7º, V): cadastro, login e uso do painel.</li>
        <li><b>Cumprimento de obrigação legal</b> (art. 7º, II): guarda dos registros de acesso exigida pelo art. 15 do Marco Civil da Internet.</li>
        <li><b>Legítimo interesse</b> (art. 7º, IX): segurança da conta, prevenção a fraudes e melhoria do serviço, sempre no limite do necessário.</li>
        <li><b>Consentimento</b> (art. 7º, I): notificações no aparelho. Você pode revogar a qualquer momento no botão “Desligar”.</li>
        <li><b>Exercício regular de direitos</b> (art. 7º, VI): guarda do aceite dos termos para eventual defesa.</li>
      </ul>

      <h2>4. Cookies</h2>
      <p>
        Usamos apenas cookies necessários: o de <b>sessão</b> (mantém você conectado por até 7 dias; não é acessível a
        scripts) e o de <b>tema</b> (lembra se você prefere o painel claro ou escuro). Sem eles o painel não funciona
        corretamente, por isso não pedimos consentimento separado.
      </p>

      <h2>5. Com quem compartilhamos</h2>
      <p>Só com fornecedores que operam a plataforma em nosso nome (operadores, art. 39), para as finalidades acima:</p>
      <ul>
        <li><b>Supabase</b>: banco de dados, hospedado na região de São Paulo.</li>
        <li><b>Vercel</b>: hospedagem do site, executado na região de São Paulo.</li>
        <li><b>Serviços de notificação</b> do seu navegador (Apple, Google, Mozilla ou Microsoft), só se você ativar os avisos. O conteúdo da notificação vai criptografado.</li>
      </ul>
      <p>
        Esses fornecedores são empresas com sede no exterior, o que pode configurar transferência internacional de
        dados (art. 33). Ela ocorre para executar o serviço e com as garantias contratuais de proteção de dados
        oferecidas por eles. Também podemos fornecer dados por ordem judicial ou de autoridade competente.
      </p>

      <h2>6. Por quanto tempo guardamos</h2>
      <ul>
        <li><b>Conta e preferências</b>: enquanto a conta existir. Pedida a exclusão, apagamos em até 30 dias.</li>
        <li><b>Registros de acesso</b>: pelo menos 6 meses (art. 15 do Marco Civil) e no máximo 12 meses, salvo pedido de autoridade.</li>
        <li><b>Inscrição de notificação</b>: até você desligar os avisos ou o aparelho deixar de aceitá-los.</li>
        <li><b>Registro do aceite</b>: pelo prazo em que possa ser necessário para defesa de direitos (até 5 anos após o fim da conta).</li>
      </ul>

      <h2>7. Seus direitos (art. 18)</h2>
      <p>Você pode, a qualquer momento e sem custo:</p>
      <ul>
        <li>confirmar se tratamos seus dados e acessá-los;</li>
        <li>corrigir dados incompletos, inexatos ou desatualizados;</li>
        <li>pedir anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade;</li>
        <li>pedir a portabilidade e a exclusão da conta e dos dados tratados com seu consentimento;</li>
        <li>saber com quem compartilhamos e revogar o consentimento;</li>
        <li>se opor a tratamento feito com base em legítimo interesse;</li>
        <li>reclamar à Autoridade Nacional de Proteção de Dados (<b>ANPD</b>).</li>
      </ul>
      <p>Para exercer um direito, fale com o encarregado ({contato}). Respondemos em até 15 dias.</p>

      <h2>8. Segurança</h2>
      <p>
        Conexão sempre criptografada (HTTPS), senhas guardadas com hash forte, sessão em cookie protegido, acesso ao
        banco com usuários de permissão mínima, liberação de contas por aprovação manual e bloqueio de tentativas
        repetidas de login. Em caso de incidente de segurança que possa causar risco relevante, avisaremos você e a
        ANPD (art. 48).
      </p>

      <h2>9. Crianças e adolescentes</h2>
      <p>A plataforma é profissional e não se destina a menores de 18 anos.</p>

      <h2>10. Alterações</h2>
      <p>
        Se esta política mudar de forma relevante, publicaremos uma nova versão e pediremos um novo aceite no seu
        próximo acesso. Veja também os <Link href="/termos">Termos de Uso</Link>.
      </p>
    </Documento>
  );
}
