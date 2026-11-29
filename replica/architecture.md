# Arquitetura — Réplica interna do módulo de Prazos de Entregas

Lê `replica/recon.md` e `replica/features.csv`. SQL completo em `replica/schema.sql`.

## 1. Stack

| camada | escolha | por quê |
|---|---|---|
| web app | Next.js 15 (App Router) + TypeScript | pedido do usuário; telas e API no mesmo projeto, Server Actions para formulários |
| estilo | Tailwind CSS, tokens do replica-design | componentes sem CSS solto, tema trocável |
| banco | **MySQL 8 já instalado neste computador** | decisão do usuário; um banco só. Requer 8.0.16+ (CHECK constraints) |
| ORM | Drizzle ORM (`drizzle-orm/mysql2`) + drizzle-kit | tipado, próximo do SQL, migrations versionadas em `drizzle/` |
| auth | Auth.js v5, provedor Credentials (e-mail + senha com bcrypt), sessão JWT em cookie http-only | uso interno, sem serviço externo. Depois: Microsoft Entra ID (o escritório usa M365) |
| e-mail | Nodemailer via SMTP do Microsoft 365 (ou Graph API `sendMail` se o SMTP AUTH estiver desligado no tenant) | já existe a conta, envio do domínio do escritório |
| jobs | processo worker no mesmo repo (`npm run worker`) com `node-cron` | geração mensal de demandas e fila de e-mails, sem serviço pago |
| arquivos | pasta local `FILES_DIR` fora de `public/`, servida por rota autenticada | guias ficam no servidor do escritório; backup junto com o banco |
| feriados | BrasilAPI `/api/feriados/v1/{ano}` para nacionais + cadastro manual de estaduais/municipais | API pública e gratuita; nunca usar endpoints do Acessórias |
| CNPJ (could) | BrasilAPI `/api/cnpj/v1/{cnpj}` | consulta pública, preenche razão social e endereço |
| hospedagem | o próprio computador/servidor Windows com o MySQL: `next build` + `next start` e o worker sob PM2 (ou NSSM como serviço) | acesso pela rede interna; sem nuvem nesta fase |
| pagamentos | nenhum | ferramenta interna |

Fuso: o app roda com `TZ=America/Sao_Paulo` para regras de calendário; timestamps gravados em UTC (`DATETIME(3)`, conexão com `timezone: 'Z'`). Prazos e competências são **datas puras** (`DATE`), sem hora.

## 2. Esquema (resumo — SQL completo em `schema.sql`)

Convenções MySQL: InnoDB, `utf8mb4_0900_ai_ci`, `id BIGINT UNSIGNED AUTO_INCREMENT`, `created_at`/`updated_at DATETIME(3)` em UTC, dinheiro em centavos (`INT`), enums com `ENUM`, FKs com regra de `ON DELETE` explícita.

**Controle de acesso:** MySQL não tem row level security. Toda tabela de negócio leva `escritorio_id` (ou chega nele por FK), e **toda consulta passa por uma função da camada de dados** que recebe a sessão e filtra por `escritorio_id`; ações sensíveis (dispensar, voltar para pendente, alterar prazo) checam a permissão do usuário na mesma função. Nenhuma consulta Drizzle é feita fora de `src/data/`.

| tabela | papel |
|---|---|
| `escritorios` | o escritório contábil (multi-escritório pronto, caso a Cubo Tech implante em mais de um cliente) |
| `usuarios` | colaboradores; `papel` (admin/colaborador), `pode_dispensar` (nao/sim/sim_justificativa) |
| `departamentos` | Fiscal, Contábil, Pessoal...; responsável padrão; horário do envio agendado |
| `regimes_tributarios` + `regime_obrigacoes` | regime → obrigações padrão |
| `obrigacoes` | regra da obrigação (competência, lembrete, dia não útil, sábado útil, flags) |
| `obrigacao_prazos` | 12 linhas por obrigação: `tipo` (nao_tem/dia_util/ultimo_dia_util/dia_fixo) + `dia` |
| `empresas` | carteira de clientes |
| `empresa_obrigacoes` | obrigações da empresa (padrão do regime + avulsas), `a_partir_de`, override de tempo |
| `empresa_responsaveis` | responsável por departamento em cada empresa |
| `contatos` | e-mails que recebem guias |
| `feriados` | nacional/estadual/municipal |
| `demandas` | uma por empresa × obrigação × competência; status, prazos, protocolo, baixa/dispensa |
| `demanda_anexos` | guias anexadas, modo de envio, status do envio, leitura |
| `demanda_eventos` | histórico/auditoria (o "balão") |
| `configuracoes` | por escritório: comportamento do protocolo vazio, remetente de e-mail |

**Restrições que o recon exige:**
- `demandas UNIQUE (empresa_id, obrigacao_id, competencia)` — a geração mensal pode rodar quantas vezes for preciso sem duplicar (`INSERT ... ON DUPLICATE KEY UPDATE id = id`).
- `obrigacao_prazos CHECK` — `dia` obrigatório e entre 1–20 para `dia_util`, 1–31 para `dia_fixo`, nulo para os outros.
- `feriados UNIQUE (data, abrangencia, uf, municipio_ibge)` com `''` em vez de `NULL` (no MySQL, NULL não colide em índice único).
- "Atrasada" **não é coluna**: é `status = 'pendente' AND prazo_legal < CURDATE()`, calculado na consulta. Evita job para virar status.

## 3. API

Mutations são Server Actions (formulário → action → `revalidatePath`). Rotas HTTP só onde precisa (download, pixel de leitura, cron).

### Autenticação
| método caminho | faz | quem | entrada | saída | fluxo |
|---|---|---|---|---|---|
| POST `/api/auth/*` | login/logout (Auth.js) | público | e-mail, senha | cookie de sessão | — |

### Obrigações (F01)
| ação | faz | quem | entrada | saída |
|---|---|---|---|---|
| `listarObrigacoes` | lista com busca e paginação | logado | q, página | linhas + total |
| `salvarObrigacao` | cria/edita obrigação + 12 prazos em transação | admin | formulário S03 | id |
| `copiarPrazoParaMeses` | (cliente) replica o prazo de janeiro | — | — | — |
| `ativarObrigacao` | ativa/desativa | admin | id, ativa | ok |

### Empresas (F02)
| ação | faz | quem | entrada | saída |
|---|---|---|---|---|
| `listarEmpresas` | busca por nome/CNPJ/código, filtro por responsável | logado | q, filtros, página | linhas |
| `salvarEmpresa` | cria/edita; ao trocar regime, sugere obrigações padrão | admin | S05 | id |
| `definirObrigacoesEmpresa` | adiciona/remove obrigação avulsa, `a_partir_de` | admin | empresa, obrigação | ok |
| `definirResponsavel` | responsável por departamento | admin | empresa, depto, usuário | ok |
| `salvarContato` / `removerContato` | contatos que recebem guias | admin | contato | ok |
| `consultarCnpj` (could) | BrasilAPI | logado | cnpj | dados |
| `importarEmpresasCsv` (should) | importação em lote | admin | arquivo | relatório |

### Lista de Entregas (F04–F08)
| ação / rota | faz | quem | entrada | saída |
|---|---|---|---|---|
| `listarDemandas` | filtros: empresa, status[], 4 intervalos de data, responsável; 6 ordenações; paginação | logado | filtros | linhas + total |
| `darBaixa` | protocolo, anexo, vencimento, modo de envio, comentários → `entregue` (ou mantém pendente, conforme configuração) | responsável ou admin | S07 | demanda |
| `baixaRapida` | entrega sem documento; bloqueia se `exigir_robo` | responsável ou admin | id | demanda |
| `dispensar` | rápida ou com justificativa, conforme `pode_dispensar` | quem tem permissão | id, justificativa? | demanda |
| `dispensarEmLote` | várias de uma vez | quem tem permissão | ids[], justificativa? | contagem |
| `voltarParaPendente` | desfaz entrega/dispensa | admin | id, motivo | demanda |
| `alterarPrazo` | altera prazo técnico ou legal de uma demanda | admin | id, campo, data | demanda |
| `historicoDemanda` | eventos da demanda | logado | id | eventos |
| GET `/api/anexos/[id]` | download autenticado da guia | logado do escritório | id | arquivo |
| GET `/api/l/[token]` | pixel/link de leitura: marca `lido_em` | público (token aleatório) | token | 1×1 gif / redirect |
| GET `/api/export/entregas` | Excel (exceljs) ou PDF dos filtros atuais | logado | filtros | arquivo |

### Configurações e usuários
| ação | faz | quem |
|---|---|---|
| `salvarUsuario`, `salvarDepartamento`, `salvarRegime`, `salvarFeriado`, `importarFeriadosNacionais(ano)` | cadastros de base | admin |
| `salvarConfiguracoes` | protocolo vazio, remetente, horário padrão | admin |

### Jobs (worker)
| job | quando | faz |
|---|---|---|
| `gerarDemandas` | dia 1 de cada mês às 03:00 + sob demanda pelo admin | gera demandas da competência que vence no mês seguinte (janela de 2 meses), idempotente |
| `enviarFilaEmail` | a cada 5 min | envia anexos `imediato` pendentes; às horas de cada departamento envia os `agendado` agrupados por empresa; `pre_agendado` sai junto com o próximo agendado |
| `importarFeriados` | 2 de janeiro | importa feriados nacionais do ano (BrasilAPI) |
| `limpezaSessoesETemp` | diário | remove uploads órfãos |

## 4. Partes que mordem

- **Dia útil:** depende de feriado nacional + estadual + municipal da cidade da **empresa** (`municipio_ibge`). Uma função pura `calcularPrazo(regraMes, ano, mes, municipio, opções)` com testes unitários por caso (último dia útil em mês com feriado na sexta, carnaval, etc.).
- **Dia não útil em prazo fixo:** antecipar/postergar/manter; postergar pode cruzar o mês. Testar dezembro→janeiro.
- **Competência:** "mês anterior" etc. decide em qual mês do calendário a demanda vence. Uma tabela de casos no teste.
- **Idempotência da geração:** índice único + `ON DUPLICATE KEY`; mudar a regra de uma obrigação **não** reescreve demandas já geradas (só as futuras), igual a alterar prazo manual.
- **Corrida na baixa:** dois usuários dando baixa na mesma demanda → `UPDATE ... WHERE id = ? AND status = 'pendente'` e checar linhas afetadas.
- **Upload:** limite de 30 MB no Next (`bodySizeLimit`), validar MIME (PDF/imagem/zip), nome salvo aleatório, nunca o nome original no disco.
- **E-mail:** limites do Microsoft 365 (~10.000 destinatários/dia, 30 msgs/min por caixa); fila com retry e backoff; registrar falha na demanda. Rastreio de leitura por pixel é impreciso (Outlook bloqueia imagens) — preferir link "baixar guia" com token.
- **Fuso e datas:** `DATE` para prazos, nunca `new Date('2026-12-10')` sem fuso no JS (vira dia anterior); usar `date-fns` com `TZ` fixo.
- **Multi-escritório:** `escritorio_id` em toda consulta, testado com um segundo escritório na seed.
- **LGPD:** dados de clientes e guias ficam no servidor local; backup do MySQL + `FILES_DIR`; exclusão real de empresa apaga anexos do disco.
- **Disponibilidade:** rodando num PC, desligar o PC para o sistema e os envios. Documentar e, quando crescer, mover para um servidor.

## 5. Ordem de construção

**M1 — Fatia vertical (feia, ponta a ponta)**
Login → cadastrar 1 obrigação (prazo fixo simples) → 1 empresa com essa obrigação → rodar `gerarDemandas` → ver a demanda na Lista de Entregas → baixa rápida → status Entregue.
Telas: S01, S03 (mínima), S05 (mínima), S06 (mínima). Tabelas: escritorios, usuarios, departamentos, obrigacoes, obrigacao_prazos, empresas, empresa_obrigacoes, demandas, demanda_eventos. Ações: login, salvarObrigacao, salvarEmpresa, gerarDemandas, listarDemandas, baixaRapida.

**M2 — Motor de prazos completo**
Dias úteis, feriados, antecipar/postergar, competência, prazo técnico. `feriados`, `importarFeriadosNacionais`. Testes unitários. Telas: S03 completa.

**M3 — Must-haves de Empresas**
S04 completa, S05 com regime → obrigações padrão, responsáveis por departamento, contatos, avulsas. Tabelas: regimes_tributarios, regime_obrigacoes, empresa_responsaveis, contatos.

**M4 — Must-haves da Lista de Entregas**
Filtros e status com cores, painel de baixa (S07) com protocolo e anexo, envio imediato por e-mail, dispensa (rápida e com justificativa), voltar para pendente, histórico (S08), permissões. Tabelas: demanda_anexos, configuracoes. Worker `enviarFilaEmail` (só imediato).

**M5 — Should-haves**
Envio agendado/pré-agendado, dispensa em lote, alterar prazo (S09), ordenações, exportação Excel/PDF, importação CSV de empresas, tarefas agendadas, copiar prazo para os meses, marcador de multa.

**M6 — Could-haves**
Rastreio de leitura, consulta CNPJ, planejamento semanal, protocolo físico, tempo previsto, login Microsoft Entra ID.

**M7 — Melhorias próprias** (depois do replica-entrepreneur).
