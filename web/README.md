# web — painel em Next.js

Site mobile-first que lê as mesmas tabelas que as ETLs em Python gravam.

| Rota | O que é |
|---|---|
| `/` | home pública (apresentação, com números reais de ANEEL e CCEE) |
| `/login`, `/solicitar-acesso` | entrada e pedido de acesso |
| `/app` | mapa de tarifas por UF, ranking, tabela de distribuidoras e filtro por distribuidora (todas as classes vigentes + histórico) |
| `/app/reajustes` | data prevista do próximo reajuste (aniversário) de cada distribuidora, seguir e avisos no celular |
| `/app/pld` | PLD por submercado, média mensal, perfil horário e mapa de calor |
| `/app/precos` | melhor preço por produto, fornecedor × produto e evolução |
| `/app/admin` | (só admin) aprovar, bloquear, promover e criar usuários; histórico de acessos |
| `/app/conta` | dados da conta e troca de senha |

Os filtros ficam na URL, então qualquer tela pode ser salva ou compartilhada como link.

## Tema claro

Botão sol/lua no topo do painel. A escolha fica num cookie (`tema`) por aparelho. A home e o login
continuam sempre escuros. As cores vêm de variáveis CSS em `app/globals.css` (`[data-tema="claro"]`),
inclusive as dos gráficos: escreva `"var(--g-eixo)"` nas opções do ECharts que o `Grafico` resolve.

## Avisos de reajuste (Web Push)

- Em `/app/reajustes`, cada usuário segue distribuidoras (🔔) e liga os avisos no aparelho.
  No iPhone, só funciona com o app instalado (Compartilhar → Adicionar à Tela de Início).
- Todo dia às 08:17 a Vercel chama `/api/cron/aniversarios` (`vercel.json`), que avisa
  **7 dias antes, na véspera e no dia** do reajuste. Cada aviso sai uma única vez
  (`energia.notificacoes_enviadas`, `sql/003_notificacoes.sql`).
- Data prevista = início da próxima vigência, se a ANEEL já publicou; senão, fim da vigência atual + 1 dia.
- Variáveis: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (mailto:) e `CRON_SECRET`.
  Gerar chaves: `npx web-push generate-vapid-keys`.

## Acesso

- O login é próprio do site e fica nas tabelas `energia.usuarios` e `energia.acessos`
  (`../sql/002_usuarios_acessos.sql`). Senhas são guardadas com scrypt, e a sessão é um
  cookie httpOnly assinado com `AUTH_SECRET`, válido por 7 dias.
- **Primeiro admin:** defina `ADMIN_EMAIL` e se cadastre em `/solicitar-acesso` com esse
  e-mail. A conta nasce como admin, mas só enquanto não existir nenhum admin.
- Qualquer outra pessoa que solicitar fica **pendente** até o admin aprovar. O admin também
  pode criar acessos direto: o site gera uma senha temporária, e a pessoa é obrigada a
  trocá-la no primeiro login.
- Bloquear alguém, ou trocar a senha dele, derruba na hora as sessões abertas.
- Cada login, tentativa falha, saída, ação de admin e página visitada vai para
  `energia.acessos`. Visitas repetidas à mesma página são agrupadas a cada 5 minutos.
- 5 senhas erradas em 15 minutos travam o e-mail por 15 minutos.

## Rodar local

```bash
cd web
cp .env.example .env.local      # DATABASE_URL do banco, DB_SCHEMA=energia
npm install
npm run dev                     # http://localhost:3000
```

## Publicar na Vercel

1. Importe o repositório na Vercel com **Root Directory = `web`**.
2. Variáveis de ambiente: `DATABASE_URL` (usuário `leitura_web`), `DB_SCHEMA=energia`,
   `AUTH_SECRET` (gere com `openssl rand -base64 48`) e `ADMIN_EMAIL`.
3. No celular, abra o site e use **Adicionar à tela inicial**. Ele abre como app.

## Onde mexer

- `lib/queries.ts`: o SQL dos painéis · `lib/queries-admin.ts`: o SQL do admin
- `lib/auth.ts` / `lib/acoes-auth.ts` / `lib/acoes-admin.ts`: login, sessão e ações do admin
- `lib/brand.ts`: nome e textos da marca
- `app/globals.css`: tema (cores, vidro, botões)
- `app/*/page.tsx`: as páginas (server components: buscam os dados no servidor)
- `components/`: gráficos (ECharts) e filtros (client components)
