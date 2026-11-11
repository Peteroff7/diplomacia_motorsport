# Diplomacia Motorsport v1.0 🏎️

Plataforma multiplayer de competição automobilística integrada ao universo do
**Diplomacia**.

## Stack e Arquitetura

- **Frontend & Backend**: Next.js 14 (App Router + Route Handlers) + React 18 +
  TypeScript
- **Estilização**: Tailwind CSS (Identidade Visual _Dark Motorsport Broadcast_)
- **Banco de Dados & ORM**: Prisma ORM (`prisma/schema.prisma` pré-configurado
  para execução local imediata com SQLite em `dev.db` e
  `prisma/schema.postgresql.prisma` pronto para PostgreSQL em produção)
- **Motor de Simulação Isolado (`src/engine/`)**: Simulador determinístico
  baseado em semente (`SeededRandom`) com cálculo de Classificação (Qualifying),
  ritmo volta a volta, compostos de pneus (`SOFT`, `MEDIUM`, `HARD`, `WET`),
  estratégia de pit stops, clima, duelos de ultrapassagem/defesa, incidentes e
  distribuição de pontos/XP.

## Como Executar Localmente

```bash
# 1. Instalar dependências
npm install

# 2. Gerar Prisma Client, criar tabelas e popular dados iniciais (Temporada 1)
npm run db:setup

# 3. Iniciar servidor de desenvolvimento
npm run dev
```

Acesse `http://localhost:3000`.
