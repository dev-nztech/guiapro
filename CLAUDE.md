# GuiaPro — contexto para o Claude Code

Leia este arquivo inteiro antes de mexer no projeto. Responda sempre em **português do Brasil**.

## O que é

GuiaPro é uma réplica, para uso interno, do sistema **Acessórias** (gestão de escritório contábil). Começou pelo
módulo de prazos de entregas e hoje cobre: demandas/entregas, empresas, obrigações, processos, solicitações, portal do
cliente, certificados, Leitor de guias, e-Contínuo (robô de documentos), relatórios, WhatsApp e e-mail.
Marca do fabricante: **NZ Tech** (azul e verde). Dono do projeto: Rafael.

Documentação do projeto, em `replica/`:

| arquivo | o que tem |
| --- | --- |
| `recon.md`, `recon-completo.md`, `features.csv` | mapa do sistema original (telas, fluxos, funcionalidades) |
| `architecture.md` | stack, modelo de dados, rotas, ordem de construção |
| `schema.sql` + `migrations/NNN_*.sql` | banco (schema 001 + migrações em ordem) |
| `build-log.md` | histórico de cada rodada de trabalho: **leia as últimas rodadas** para saber o estado atual |
| `seguranca.md` | auditoria de segurança e o que foi corrigido |
| `parity.md`, `bugs.md`, `design/` | paridade com o original, bugs, tokens de design |

## Stack

- Next.js 15 (App Router, Server Actions), TypeScript, Tailwind, `npm run dev` usa Turbopack.
- MySQL 8 com Drizzle ORM (`src/db/schema.ts`, exportado como `t` de `@/db`).
- Auth.js v5 (beta.32), nodemailer 10 (`overrides` no package.json resolve o peer opcional do next-auth).
- Sem dependências para PDF: `src/lib/pdf-texto.ts` extrai texto; OCR opcional (tesseract) em `src/lib/ocr.ts`.
- Rotinas agendadas: scripts em `scripts/` rodados por cron (com flock) no contêiner de rotinas em produção.

## Comandos

```bash
npm run dev          # desenvolvimento (Turbopack); dev:webpack = o antigo; local = build + start
npm run typecheck    # tsc --noEmit  (rodar sempre antes de dizer que terminou)
npm test             # testes unitários de src/lib/*.test.ts (node:test + tsx)
npm run migrar       # aplica migrações pendentes (ver "Banco local" abaixo)
npm run seed         # dados iniciais
```

## Banco local (desenvolvimento) — IMPORTANTE

- MySQL no Windows do Rafael, banco `prazos_entregas`. A conexão no MySQL Workbench chama **Banco_local**.
- O usuário do sistema (`prazos_app`, no `.env.local`) **só tem SELECT/INSERT/UPDATE/DELETE**, de propósito.
  Por isso `npm run migrar` falha em migração com ALTER/CREATE.
- Ao criar uma migração nova (`replica/migrations/NNN_nome.sql`), **aplique-a você mesmo** com um usuário
  administrador, e registre: `INSERT INTO migracoes (nome) VALUES ('NNN_nome');`. Alternativa no terminal, só para
  aquela execução: definir `DATABASE_USER`/`DATABASE_PASSWORD` de um admin nas variáveis do terminal (elas têm
  prioridade sobre o `.env.local`) e rodar `npm run migrar`. Nunca grave senha em arquivo.
- Migrações só **acrescentam** (não apagam dados). Última aplicada no local: **021_login_microsoft**.
- No Workbench, **nunca leia a aba "SQL File 10"**.

## Produção

- VPS Hostinger (Ubuntu 24.04, Docker Manager, projetos em `/docker/<nome>/`), Traefik na frente (Let's Encrypt),
  Cloudflare com proxy. Domínio: `guiapro.maltez.com.br`.
- MySQL **compartilhado** da VPS (`mysql_shared`, rede `db-shared`), banco `prazos_entregas`, usuário `guiapro`
  com permissão só nesse banco. Há outras aplicações na mesma VPS e no mesmo MySQL: **cuidado máximo**.
- Segredos de produção só em `/docker/guiapro/.env` na VPS. Nunca em código, commit ou chat.
- Deploy: push na `main` do GitHub `dev-nztech/guiapro` → `.github/workflows/deploy.yml`:
  `verificar` (lock, tsc, testes, audit) → `imagens` (GHCR `ghcr.io/dev-nztech/guiapro` e `guiapro-nginx`, guarda
  `:anterior`) → `deploy` (API da Hostinger atualiza o projeto; confirma pela ação da Hostinger, não pelo site, porque
  o Cloudflare desafia os robôs do GitHub e o firewall só aceita o Cloudflare; volta para `:anterior` se falhar).
- O contêiner do app roda `scripts/migrar.ts` (com GET_LOCK) antes de subir: em produção as migrações são automáticas.

## Regras de trabalho com o Rafael

- **Não faça nada na Hostinger nem no GitHub (nem consultas) sem ele pedir explicitamente.** Pedido de alteração no
  ambiente de desenvolvimento = só código local.
- **Commit e push são dele**, pelo VS Code (conta GitHub `dev-nztech` neste repositório; não mexa na conta `ti-maltez`).
- Fique estritamente no que foi pedido; se algo fora do escopo parecer necessário, pergunte antes.
- Não envie e-mails/WhatsApp em nome dele. Senhas de teste só em localhost (admin/admin).
- Não grave dados de clientes em arquivos. Não rode `npm audit fix --force`.
- Não abra, execute nem descompile instaladores do Acessórias.
- Ao terminar: tsc + testes passando e, quando for tela, confira a tela no navegador.

## Convenções de código

- Textos de interface, comentários e nomes em português (sem acentos nos identificadores).
- Componentes de UI em `src/components/ui/` (`Field`, `Input`, `Select`, `Textarea`, `Button`, `AcaoAlinhada` para
  alinhar botões com campos em grids — use `items-start`). Cores por tokens (`text-muted`, `bg-surface`...).
- Confirmações: nunca `window.confirm`/`alert`; use `confirmar()`, `confirmarEnvio()` (onSubmit) ou `confirmarClique()` de
  `src/components/ui/confirmacao.tsx` (janela montada no layout raiz; `perigo: true` para exclusões).
- Server actions verificam sessão e permissão (`exigirSessao`, `exigirPermissao`, `s.perm.*`) e sempre filtram por
  `escritorioId` (multi-escritório; evitar IDOR).
- Lógica pura e testável em `src/lib/*.ts` com teste `*.test.ts` ao lado.
- **No pipeline os testes rodam com `node --experimental-strip-types`** (cópia de `src/lib` em `/tmp/t`), não com tsx.
  Em `src/lib` não use o que esse modo não aceita: propriedade no construtor (`constructor(private x: T)`), `enum`,
  `namespace`, `import x = require()`; importe tipos com `import type`. Arquivos de teste (fixtures) ficam em
  `src/lib/fixtures/` e são abertos relativos ao arquivo: `new URL("./fixtures/x", import.meta.url)`, nunca
  `process.cwd()`. Para conferir antes do push, rode o mesmo passo do `deploy.yml` ("Testes unitários").
- Uploads: `validarArquivo` (assinatura do arquivo), limite de server action 31 MB (`next.config.ts`).

## e-Contínuo (o módulo mais recente)

Agente Windows (`public/econtinuo/econtinuo.ps1`) envia PDFs para `/api/v1/robo/documentos` →
`processarDocumentoRobo` em `src/lib/robo-documentos.ts`.

- **Reconhecimento** (`src/lib/robo-templates.ts`): termos por **palavra inteira** (alternativas com `|`),
  "todas/alguma/nenhuma", cabeçalho (15 primeiras linhas), CNPJ do emissor, **assinatura do layout** (frases fixas +
  % mínimo), pontos mínimos. `escolherTemplate`: maior prioridade; **empate na mesma prioridade = conferir**.
- **Aprender com PDF** (`aprenderComTextos`): sugere termos, assinatura, emissor, rótulos de cliente/código/datas;
  nomes de clientes nunca viram termo; PDFs de exemplo não são guardados.
- **Datas** (`datasDoDocumento`): rótulo de competência/vencimento por template; sem achar = conferir.
- **Cliente** (`src/lib/robo-cliente.ts`, regra de ouro: documento nunca vai para o cliente errado): modos
  automático / CNPJ-CPF depois de rótulo / código depois de rótulo (tabela `empresa_codigos_documento`, aba
  "Códigos de clientes"). Só "ok" com exatamente um cliente possível e nenhum outro cliente cadastrado no documento;
  qualquer dúvida → status `conferir`/`sem_empresa`, nada é enviado. Opção "sempre conferir" por template.
- Templates do sistema podem ser **personalizados por escritório** (`robo_template_config.regras_proprias`,
  `prioridade_propria`, `inativo`; "Restaurar padrão"). Use sempre `templatesDoEscritorio`/`templatesAtivos`.
- Categorias de template não têm cadastro: nascem com o template (`categoriasTemplates`). GUIA muda a leitura de datas.

## Pendências conhecidas

- Validar a precisão do e-Contínuo com lotes de PDFs reais em "Testar PDFs" e recriar os templates usados com
  "Aprender com PDF".
- Ideia oferecida e não feita: tela para gerenciar categorias (renomear/juntar/apagar).
