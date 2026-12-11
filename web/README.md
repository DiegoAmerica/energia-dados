# web — painel em Next.js

Site mobile-first que lê as mesmas tabelas que as ETLs em Python gravam.

| Página | O que mostra |
|---|---|
| `/` Tarifas | mapa do Brasil por UF (toque no estado → distribuidoras), ranking, filtros de vigência, tipo, classe, modalidade, componente e estatística |
| `/pld` | PLD do mês por submercado, média mensal, perfil horário e mapa de calor dia × hora |
| `/precos` | melhor preço por produto, tabela fornecedor × produto, evolução das cotações vs PLD |

Os filtros ficam na URL, então qualquer tela pode ser salva ou compartilhada como link.

## Rodar local

```bash
cd web
cp .env.example .env.local      # DATABASE_URL do banco, DB_SCHEMA=energia
npm install
npm run dev                     # http://localhost:3000
```

## Publicar na Vercel

1. Importe o repositório na Vercel com **Root Directory = `web`**.
2. Variáveis de ambiente: `DATABASE_URL` (usuário só-leitura, veja `../sql/001_schema_energia.sql`),
   `DB_SCHEMA=energia`, `SITE_USER` e `SITE_PASSWORD`.
3. No celular, abra o site e use **Adicionar à tela inicial**. Ele abre como app.

## Onde mexer

- `lib/queries.ts`: todo o SQL do site fica aqui
- `app/*/page.tsx`: as páginas (server components: buscam os dados no servidor)
- `components/`: gráficos (ECharts) e filtros (client components)
