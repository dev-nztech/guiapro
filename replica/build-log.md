# Build log

| data | marco / tela | estado | falta | mais difícil que o esperado |
|---|---|---|---|---|
| 27/11/2026 | Motor de prazos (`src/lib/prazos.ts`) | feito, 14 testes passando | feriados estaduais/municipais dependem de cadastro manual | "dia útil N" em mês com menos dias úteis que N → decidido: usa o último dia útil |
| 27/11/2026 | Esqueleto: Next.js, Drizzle/MySQL, login, shell com menu e atalhos F2/F3/F6 | feito (não compilado aqui) | `/design` com os primitivos completos; Entra ID | sem acesso ao npm neste ambiente: build e typecheck rodam na máquina do usuário |
| 27/11/2026 | S02/S03 Obrigações (lista + cadastro com 12 prazos e "repetir janeiro") | feito | tarefa agendada sem tela própria | — |
| 27/11/2026 | S04/S05 Empresas (lista com chips de responsáveis + cadastro com obrigações e responsáveis) | parcial | regime → obrigações padrão, contatos, consulta CNPJ, importação CSV | — |
| 27/11/2026 | Geração de demandas (botão + script mensal) | feito | — | contagem de inseridas: mysql2 conta linhas "encontradas", então a contagem é feita por diferença |
| 27/11/2026 | S06 Lista de entregas (filtros, status por cor, atrasada derivada, ordenação, paginação, baixa rápida, dispensa rápida com confirmação) | parcial | painel de baixa (S07) com protocolo/anexo/e-mail, histórico (S08), alterar prazo (S09), exportação | — |
| 27/11/2026 | S07 Painel da demanda (`/entregas/[id]`): baixa com protocolo, anexo até 30 MB, envio imediato por e-mail (SMTP M365), regra de protocolo vazio | feito (não compilado aqui) | envio agendado / pré-agendado (fila no worker) | e-mail falho não desfaz a baixa: fica registrado no anexo e no histórico |
| 27/11/2026 | S08 Histórico + comentários; S09 alterar prazo; voltar para pendente; dispensa com justificativa | feito | dispensa em lote | — |
| 27/11/2026 | Download autenticado de anexos (`/api/anexos/[id]`) | feito | — | checagem de escritório no join e trava de caminho fora do FILES_DIR |
| 27/11/2026 | Contatos da empresa; regime → obrigações padrão (marca no cadastro da empresa) | feito | importação CSV | — |
| 27/11/2026 | Filtros de data: competência, prazo técnico, prazo legal, entregue/dispensada em | feito | — | dia da baixa convertido para horário de Brasília no SQL |
| 27/11/2026 | Usuários e permissões, Meu perfil (troca de senha), Feriados (lista por ano, inclusão estadual/municipal, importação nacional) | feito | tela de departamentos | permissões ficam no token: valem no próximo login |
| 27/11/2026 | Configurações: departamentos (responsável padrão, horário do envio agendado) e regras (protocolo vazio, janela de geração) | feito (não compilado aqui) | — | — |
| 27/11/2026 | Lista de entregas: dispensa em lote (até 500), exportação CSV para Excel (até 20 mil linhas), paginação nas listas | feito | PDF: usar Imprimir → Salvar como PDF do navegador | exportação neutraliza fórmulas (=, +, -, @) nas células |
| 27/11/2026 | Importação de empresas por CSV (modelo em /modelo-empresas.csv) com obrigações padrão do regime | feito, leitor de CSV testado | — | aceita ";" ou "," e células com quebra de linha |
| 27/11/2026 | Envio agendado e pré-agendado: fila agrupada por empresa + departamento, 5 tentativas (`npm run enviar-fila`) | feito | rastreio de leitura | — |

## 27/11/2026 — Núcleo, partes 1 e 2

**Parte 1:** tipos de usuário e permissões, visibilidade de demandas, último acesso/IP, transferência de responsabilidades, cadastro completo da empresa, tags, honorário, contatos por departamento, filtros por depto/responsável/tag, tela de regimes, painel de indicadores e planejamento semanal imprimível. Migração 002.

**Parte 2 (migração 003):**
- ações em lote na lista: justificar atraso, dispensar, alterar prazos (datas ou ±dias), trocar responsável;
- status "justificada" funcional (continua em aberto até a baixa);
- demanda avulsa (/entregas/nova) e geração retroativa;
- na demanda: justificar atraso, trocar responsável, cancelar envio agendado, excluir arquivo;
- Configurações: responsável ao dar baixa, opção padrão de envio, envio de hora em hora por departamento, modelos de e-mail editáveis;
- alocar obrigação em várias empresas (/obrigacoes/alocar);
- arquivos da empresa (upload, download, exclusão).

Verificado: tsc sem erros; 18 testes unitários passando; navegador: configurações, avulsa, justificativa, lote de prazos, alocação.

## 27/11/2026 — Fase 2: Gestão de processos (migração 004)

- modelos de processo com passos ordenados, prazo em dias após o início, responsável (ou o gestor), "gestor precisa autorizar" e aviso ao cliente por e-mail ao concluir;
- processos por empresa: gestor, início, previsão, status (em andamento, concluído, suspenso, desistência), passos copiados do modelo, incluir passo avulso, trocar responsável/prazo do passo, concluir/reabrir/autorizar, conclusão automática quando todos os passos terminam;
- arquivos por processo ou por passo, histórico com comentários, impressão/PDF;
- lista com filtros (status, gestor, modelo, quem tem passo pendente, atrasados), lote (transferir gestor, mudar status, excluir) e exportação CSV;
- recorrentes (mensal a anual) com geração idempotente, botão "Iniciar os que venceram" e `npm run gerar-processos`;
- permissão nova "Gestão de processos" (0 a 3), menu F10, cartões no painel, atalhos na empresa.

Não feito nesta fase: desdobramentos (ramificações) e sub-modelos dentro de um modelo.
Verificado: tsc sem erros; 22 testes unitários; navegador: modelo, processo, autorização, conclusão automática, recorrência.

## 27/11/2026 — Fase 3: Solicitações e portal do cliente (migração 005)

- Solicitações internas ou "com o cliente": empresa, departamento, responsável principal (automático pelo responsável da empresa), prazo, status (aberta, em andamento, aguardando cliente, finalizada); conversa com anexos, notas internas, respostas padrão, aviso por e-mail ao cliente (opcional), marcação de não lidas, virar processo, ações em lote, filtros e exportação;
- Portal do cliente em /portal com login próprio (e-mail do contato + senha gerada pelo escritório, bloqueio após 5 erros por 15 min, sessão de 8 h em cookie httpOnly), documentos enviados (marca "aberto pelo cliente"), solicitações (abrir, responder, anexar, avaliar de 1 a 5), troca de senha e de empresa;
- Na empresa: liberar/bloquear acesso ao portal por contato; na demanda: "aberto pelo cliente em".
- Permissão nova "Solicitações" (0 a 2), menu com contador de não lidas, cartão no painel.

Verificado: tsc sem erros; navegador: liberar acesso, login no portal, abrir solicitação pelo cliente, resposta do escritório, aviso de resposta nova no portal.

## 27/11/2026 — Fase 4: AC Docs, relatórios e APLA (migração 006)

- AC Docs: matrizes (documentos pedidos, mensal ou único, dia limite, dias de lembrete, empresas), geração idempotente das cobranças, painel por status (pendente, vencido, recebido, recusado, validado, dispensado), validar / recusar com motivo / dispensar / reabrir, lote, CSV, link de envio sem login (60 dias), envio também pelo portal, lembretes por e-mail com link (`npm run cobrar-documentos`).
- Relatórios: insights (no prazo, com atraso, vencidas, dispensadas por mês e por obrigação), performance por analista (com passos de processos, solicitações e avaliação) e por departamento, responsáveis por departamento, e-mails dos contatos; todos com CSV.
- APLA: custo mensal e minutos úteis por colaborador; capacidade (tempo previsto × disponível no mês, descontando feriados nacionais); lucratividade por cliente (honorário − tempo previsto × custo/minuto do responsável); dashboard.
- Correção: botões que dependiam do valor do botão clicado (validar/recusar/dispensar, pausar/excluir recorrência, restaurar modelo, excluir resposta) passaram a usar campo oculto.

Verificado: tsc sem erros; 26 testes unitários; navegador: matriz, geração, link de envio, upload pelo link, validação, insights, analistas, APLA.
Cobertura (features.csv, ponderada): 71%; essenciais 44 de 47 feitas, 2 parciais, 1 faltando.

## 27/11/2026 — Pendências essenciais e teste com colaborador (migração 007)

- Gestores de departamento (Configurações): veem todas as demandas, processos (pelo departamento do modelo) e solicitações do departamento.
- Remetente: nome do remetente e e-mail de resposta (Reply-To) em Configurações, usados em todos os e-mails.
- Obrigações anuais: atalho "Anual: só em <mês>" no cadastro; competência mostrada como "Ano AAAA".
- Sem permissão agora leva à tela "Sem acesso" (antes: erro genérico); tela de erro amigável.
- Empresa: quem tem só "ver" abre o cadastro em modo somente leitura (antes: sem acesso).

Teste com usuário "Teste Analista" (tipo analista): menu sem Usuários, Configurações, Relatórios e APLA; essas telas dão "Sem acesso"; sem ser responsável não vê demandas; ao virar gestor do Fiscal passa a ver as 3 demandas do Fiscal; honorário oculto; empresa em somente leitura.

## 28/11/2026 — Portal, caminhos alternativos, certificados, API, leitor de guias, WhatsApp, tema e backup (migração 008)

- Portal: comunicados (agendar, expirar, fixar, por empresa, contagem de leitura; "novo" e contador no menu do cliente) e calendário mensal (vencimentos das obrigações da empresa, eventos do escritório, feriados nacionais); início do portal mostra comunicados e próximos 15 dias. Tela interna "Portal: avisos".
- Processos: passo de decisão com respostas; passos condicionados a uma resposta; ao decidir, os outros caminhos são pulados; reabrir a decisão desfaz o pulo.
- Certificados digitais: cadastro, leitura do .cer público (titular, CNPJ, validade, AC; .pfx recusado), situação por faixa, avisos por e-mail ao responsável e aos contatos (faixas em Configurações, uma vez por faixa), cartões no painel, CSV, `npm run avisar-certificados`.
- API com token: tokens por sistema (só leitura ou leitura+baixa, revogáveis, contador de uso), rotas /api/v1 de empresas, obrigações, demandas (filtros), baixa, processos e certificados; limite 120/min; documentação na própria tela.
- Leitor de guias em PDF (sem dependências, sem OCR): extrai texto de PDFs digitais (Flate, ASCII85, object streams, fontes CID com ToUnicode), identifica tipo, CNPJ, competência, vencimento, valor e linha digitável; acha a empresa e a demanda; baixa individual ou em lote, respeitando a regra "baixa sem protocolo" e a opção de envio.
- WhatsApp: celular e "recebe pelo WhatsApp" no contato; envio pela Cloud API da Meta (modelo aprovado com documento) na demanda e junto da fila de e-mails; sem credenciais, atalho wa.me com o link do portal.
- Tema claro/escuro (cookie, contraste AA) no sistema e no portal.
- Armazenamento e backup: uso de disco e banco, arquivos órfãos (mover para _orfaos), download do banco em .sql e dos arquivos em .zip.

Verificado: tsc sem erros; 38 testes unitários; navegador: certificado importado e cadastrado, comunicado e evento vistos no portal, tema escuro, DARF de teste lido e anexado à demanda, API (leitura, 401, 400, baixa 200, repetição 409, revogação), decisão em processo com pulo e reabertura, contato com WhatsApp e atalho, backups .sql (49 tabelas) e .zip.
Não testado: envio real pelo WhatsApp (sem credenciais da Meta) e envio dos avisos de certificado (mandaria e-mail).
Cobertura (features.csv, ponderada): 76%; essenciais 47 de 47.

## Rodada 009: completar 100% (28/11/2026)

Migração `009_completar.sql` (aplicada no Workbench sem erros): restrições, janela de acesso, 2FA, SMTP por usuário e logs de usuário; sub-departamentos; regras gerais (lembrete de vencimento, envelope, expediente, logo); grupos de obrigações e data própria por empresa; apelido, CPF, CEI/CNO, envio unificado, bloqueio de envio, e-mails bloqueados, histórico da empresa; filtros salvos; sub-modelos e visibilidade de processos no portal; pedido de documentos no processo; silenciar solicitação; formulários do portal; NPS; origem da leitura de guia (manual/robô).

Novo: e-Contínuo completo (robô de pasta `npm run robo-guias [-- --vigiar]`, OCR com poppler + tesseract quando instalados, botão Ler a pasta agora), menu com seção Sistema, portal instalável (PWA).
Verificado: tsc sem erros; 45 testes unitários (inclui OCR de DAS escaneado lendo todos os campos); 30 telas respondendo 200 sem erro; formulário do portal criado.
Não testado: envio real por WhatsApp (sem credenciais da Meta), envios de e-mail a contatos reais (avisos, forçar envio, planejamento), robô na pasta real (precisa de ROBO_PASTA no .env.local) e OCR no Windows (sem tesseract instalado).
Cobertura (features.csv, ponderada): 100%; 117 de 117 itens (2 fora do escopo: app de loja e integrações de terceiros).

Rotinas para o cron no Docker:
- gerar-demandas: diário 00:30
- enviar-fila: a cada 15 min no expediente
- gerar-processos: diário 01:00
- cobrar-documentos: diário 08:00
- avisar-certificados: diário 07:30
- lembrar-vencimentos: diário 08:30
- planejamento-semanal: segunda 07:00
- robo-guias: a cada 5 min (ou um contêiner com --vigiar)
- backup: diário 23:00 (mysqldump + pasta de anexos)

## Rodada 010: e-Contínuo como no original (28/11/2026)

Como o original: um agente no Windows vigia a pasta onde o sistema contábil salva os PDFs e manda cada um ao servidor; o servidor reconhece o documento por template, liga à obrigação e aplica a configuração do template.
Migração `010_econtinuo.sql` (aplicada): robo_templates (39 padrão), robo_template_config, robo_template_obrigacoes, robo_documentos.
Telas: Sistema › e-Contínuo › Configurar obrigações (lista, filtro, testar um PDF, novo template), página do template (obrigações correspondentes, cópia local, caminho, mini-nome, e-mail, ao reenviar, sem demanda, antecipar vencimento, mensagem), Consulta documentos, Instalar agente.
API: GET /api/v1/robo/ping e POST /api/v1/robo/documentos (token de escrita).
Agente: public/econtinuo/{instalar.cmd, econtinuo.ps1, econtinuo.json}; PowerShell do Windows, sem instalar nada; move originais para _processados/_nao_reconhecidos/_erros; nada é apagado.
Verificado: tsc sem erros; 48 testes; os 39 templates reconheceram 8 documentos de exemplo; API ponta a ponta no navegador: balancete reconhecido (empresa, competência, cópia local), reenvio ignorado, demanda criada quando faltava, duplicado ignorado, documento desconhecido, 401 sem token. Token de teste revogado e ligação de teste desfeita.
Não testado: o agente PowerShell rodando num Windows de verdade.

## Rodada 011: produção em Docker + rotinas com cron/flock (28/11/2026)

Correções nas rotinas:
- trava no MySQL (`GET_LOCK`) em todas as rotinas e na fila de envio; o botão "Forçar envio" também respeita a trava;
- registro de cada execução em `rotinas_execucoes`, com tela Sistema › Rotinas agendadas (último sucesso, atraso, histórico) e e-mail de alerta (`ALERTA_EMAIL`);
- planejamento semanal sem envio em dobro (`usuarios.planejamento_enviado_em`);
- envio imediato que falha volta para a fila e é reenviado pelo cron sem esperar o horário do departamento;
- scripts leem as variáveis do ambiente (Docker) ou do `.env.local` (Windows) via `scripts/_env.ts`;
- `tsx` passou para dependência de produção (também no package-lock);
- nova rotina `backup` (banco .sql.gz + anexos .zip, retenção `BACKUP_DIAS`).

Migração `011_rotinas.sql` aplicada.
Docker: `Dockerfile` (Node 22, poppler, tesseract-por, cron, flock, tzdata, tini), `docker-compose.yml` (app, rotinas, db opcional), `docker/crontab`, `docker/rodar-rotina.sh`, `docker/rotinas-entrypoint.sh`, `docker/migrar.sh`, `env.producao.example`, `requirements.txt`, `README.md`.
Verificado: tsc sem erros; sintaxe dos scripts; crontab validado campo a campo; `rodar-rotina.sh` testado com rotinas falsas (execução concorrente pulada pelo flock, tempo limite 124, erro 1, variáveis com espaço e aspas, nome inválido, falta do arquivo de ambiente); tela de rotinas.
Não testado: `docker compose build` (sem Docker neste ambiente) e uma rotina real gravando em `rotinas_execucoes`.

## Rodada 012: rebranding GuiaPro (por NZ Tech) (28/11/2026)

Nome GuiaPro em todo o sistema (títulos "Página · GuiaPro", login, portal, autenticador 2FA, alertas, manifesto, Docker e README).
Marca: ícone "G" com ponto verde (src/app/icon.svg = favicon, apple-icon.png, ícones do PWA), logo NZ Tech original e versão clara para fundo escuro (public/marca).
Paleta da logo: azul #0658AF (ação principal) e verde #5DB31F (só decorativo; verde escuro #2F7D12 para "concluir"); contraste AA conferido nos temas claro e escuro.
Componentes: botões redesenhados (azul = salvar/filtrar, verde = dar baixa/concluir), campos com anel de foco, selects com seta própria, selos de status em pílula, cartões com contorno suave, cabeçalhos de tabela, painel com cartões novos.
Interruptores deslizantes em todo checkbox de sim/não (regra CSS: checkbox sem "value"); caixinhas redesenhadas para listas e "selecionar todos" (.caixa).
Sidebar nova: seções, indicador verde do item ativo, recolher/expandir lembrado em cookie (sem piscar), dica ao passar o mouse no modo recolhido, gaveta no celular; barra superior com avatar e tema.
Login em duas colunas com painel da marca; portal do cliente com abas e rodapé GuiaPro/NZ Tech.
Verificado: tsc sem erros; telas em desktop 1440, celular 375, tema escuro, menu recolhido (corrigido: botão de expandir saía da tela).

## Rodada 013: certificado .pfx com senha + relatório diário aos administradores (28/11/2026)

Leitor de .pfx/.p12 próprio (src/lib/pkcs12.ts, sem bibliotecas): confere a senha pelo MAC (SHA-1/256/384/512); decifra certificados em PBES2 (AES-128/192/256, 3DES), 3DES/2DES PKCS#12 e RC2-40/128 (RC2 implementado conforme RFC 2268); BER indefinido; .pfx sem MAC confere a senha pela chave e descarta na hora. Escolhe o certificado do titular na cadeia.
Cadastro: escolher o .pfx + senha → "Ler certificado" preenche tudo (empresa achada pelo CNPJ); ao cadastrar, o arquivo fica cifrado (AES-256-GCM, CHAVE_CIFRA) e a senha só se marcar "Guardar a senha". Baixar o arquivo e "Mostrar senha" (30 s) só para administradores; cada ação registrada em certificado_acessos com IP. Arquivo e senha nunca vão para o navegador na listagem.
Formulário realinhado (grade de 4 colunas, rodapé com interruptor e botão).
Nova rotina relatorio-certificados (07:15): e-mail aos administradores com vencidos e vencendo em até N dias (padrão 5), configurável na tela, um envio por dia, botão "Enviar agora".
Migração 012 aplicada. Verificado: tsc; 50 testes (2 novos, .pfx RC2 e AES); na tela: senha errada recusada, dados preenchidos, cadastro com senha guardada, download idêntico ao original (mesmo SHA-256), senha mostrada certa, nada cifrado no HTML.
Não testado: envio real do relatório (mandaria e-mail).

## Rodada 014: controle das rotinas pela tela (28/11/2026)

Rodar agora: a tela registra o pedido; o vigia (cron a cada minuto, contêiner rotinas) executa num processo separado pelo rodar-rotina.sh (flock, timeout, log), nunca dentro do site; confirmação na linha (reforçada nas rotinas que mandam e-mail); pedido repetido recusado; cancelar enquanto aguarda; pedidos com mais de 1 h sem vigia são cancelados.
Pausar/Retomar: motivo obrigatório e prazo (4 h, 24 h, 3 ou 7 dias) com retomada automática; faixa amarela no topo para administradores; backup pede confirmação extra; pausada continua vigiada.
Avisos: destinatários e tipos na tela (vazio = ALERTA_EMAIL); atraso avisa uma vez ao atrasar e uma ao normalizar.
Saúde: /api/saude (200/503, SAUDE_TOKEN opcional) para monitor externo.
Migração 013 aplicada; scripts/vigia.ts; regra de atraso pura em rotinas-agenda.ts.
Verificado: tsc; 53 testes; crontab = código (horários e tempos limite); teste real de processos: rotina disparada pelo vigia não herda a trava do flock; na tela: pausa (motivo curto recusado), faixa, retomar, pedido, pedido repetido recusado, cancelar, avisos (e-mail inválido recusado), /api/saude 503 "nunca rodou" (sem cron no Windows).
Não testado: o vigia executando um pedido de verdade (precisa do cron do servidor, ou rodar npm run vigia).

## Rodada 015: auditoria de segurança (28/11/2026)

- Dependências conferidas com as bases de advisories (npm audit bloqueado pela rede): next-auth → 5.0.0-beta.32,
  nodemailer → ^10.6.0, drizzle-orm → ^0.45.2; next 15.5.29 e react 19.3.1 já corrigidos.
- Força bruta no login (por login e por IP, em `usuario_logs`), IP confiável (`X-Real-IP`/último XFF),
  seed sem admin/admin em produção.
- IDOR e escalada em Usuários corrigidos; 82 gravações das Server Actions revisadas.
- Upload com conferência de assinatura; downloads com CSP sandbox; path guard; e-mail HTML com aspas escapadas.
- CSV com função única contra injeção de fórmula; datas inválidas na URL não dão mais 500.
- Cabeçalhos de segurança no next.config; porta do compose só em 127.0.0.1.
- Migração 014 (índices). Testes: 57 unitários ok, tsc ok, fuzz de SQLi/XSS em 33 telas + 17 rotas sem sessão.
- Relatório: `replica/seguranca.md`.

## Rodada 016: experiência mobile (28/11/2026)

- Auditoria automática em 375px (58 telas, iframe no dev): antes 9 telas com rolagem lateral; depois nenhuma.
- Causa principal: texto `sr-only` (absoluto) das tabelas escapava do contêiner rolável. Agora todo `.overflow-x-auto` é `relative`.
- globals.css (bloco "Celular e tablet"): fonte 16px nos campos (sem zoom do iOS), campos com 40px, tabelas com
  coluna de identificação fixa à esquerda e sombra indicando rolagem, cabeçalhos de tela e filtros quebrando linha,
  filtros em 2 colunas, botão "Filtros" que recolhe os filtros extras (`data-filtro-extra`).
- Novos componentes: `MenuMais` (ações secundárias do cabeçalho), `BotaoFiltrosMobile`. Aplicados em Entregas.
- 6 tabelas sem contêiner rolável envolvidas; painel e detalhes em 2 colunas; atalhos F2/F4 escondidos em tela de toque.
- layout: `formatDetection` (CNPJ não vira link de telefone no iPhone), `appleWebApp`, themeColor claro/escuro.
- next.config: em dev o app pode se abrir em iframe da mesma origem (teste de layout); produção continua DENY.

## Rodada 017: WhatsApp por tipo de envio (28/11/2026)

- Credenciais continuam só no .env (+ WHATSAPP_BUSINESS_ACCOUNT_ID opcional). Tela Integrações: status das variáveis
  (sem mostrar valores), "Testar conexão" (consulta o número na Meta; não envia mensagem) e modelo por tipo.
- Migração 015: whatsapp_modelos (escritório, tipo, modelo, idioma, formato posicional/nomeado, ativo) + whatsapp_envios.tipo.
- Tipos: guia (agora/botão/leitor/e-Contínuo), guia_agendada (fila), lembrete_vencimento (sem anexo).
- Ao salvar, se houver WABA, confere na Meta: APPROVED, cabeçalho Documento, quantidade/nomes das variáveis.
- Envio da guia "agora" passa a mandar WhatsApp automático quando o tipo está ativo; lembrete também vai por WhatsApp.
- Testes: whatsapp-tipos.test.ts (62 testes no total).
- Ajuste: credenciais do WhatsApp saíram do .env e foram para a tela (migração 016, tabela whatsapp_conta, token cifrado
  AES-256-GCM, só os 4 últimos caracteres voltam à tela; "Testar conexão" usa o que está digitado; salvar já testa).

## Rodada 018: desempenho (28/11/2026)

- Medição no dev (webpack): 1ª abertura de cada tela 1,5–12 s (compilação; trace com até 22 s), depois 0,2–0,5 s.
  Memória do `next dev` cresceu de 0,5 GB para 6 GB de heap na sessão: causa das telas que "não abrem".
- `npm run dev` passa a usar Turbopack; `dev:webpack` mantém o antigo; `npm run local` = build + start (velocidade real).
- middleware: manifesto, ícones e /marca fora da autenticação (antes, sem login, cada um renderizava a tela de login).

## Rodada 019: e-Contínuo, reconhecimento e identificação do cliente (29/11/2026)

- Causa do falso positivo (conta de energia reconhecida como outro template): termos casavam dentro de palavras
  ("ISS" em "emissão", "DAS" em "todas"). Agora compara palavras inteiras, sem acento/pontuação; alternativas com `|`.
- Regras novas por template: termos no cabeçalho (início da 1ª página = layout), CNPJ do emissor (+5 pontos, nunca é o
  cliente) e pontos mínimos. "Testar um PDF" mostra pontos, termos casados e o que faltou em cada template.
- "Aprender com PDF" (criar/alterar template): 1 a 5 exemplos; sugere frases fixas comuns a todos, CNPJ que se repete
  (emissor), rótulos antes do CNPJ/CPF e de códigos; nomes de clientes cadastrados nunca viram termo; avisa conflito
  com outros templates e sugere prioridade. Os PDFs não são guardados.
- Cliente (robo-cliente.ts): modos automático, CNPJ/CPF depois de um rótulo, código depois de um rótulo (tabela
  empresa_codigos_documento, aba "Códigos de clientes", código único por escritório). Só dá baixa/envia com exatamente
  um cliente possível e nenhum outro cliente cadastrado no documento; senão status "conferir" (ou "sem_empresa") e
  nada é enviado. Opção "sempre conferir" por template. Leitor de guias manual: com 2+ empresas no PDF não escolhe.
- Migração 017. Testes: robo-cliente.test.ts + novos em robo-templates.test.ts (70 no total).
- Categoria do template: lista com as categorias em uso + "Nova categoria…" (antes era datalist fixo que só mostrava
  a opção igual ao texto digitado). Não há cadastro de categorias: a categoria nasce com o template.
- Migração 018: templates do sistema podem ser personalizados pelo escritório (regras, prioridade, ligado/desligado em
  robo_template_config; o padrão fica em robo_templates; "Restaurar padrão"). templatesDoEscritorio() aplica a
  personalização em todo lugar (robô, teste, lista com selo "personalizado").
- Precisão: assinatura do layout (até 60 frases fixas aprendidas dos exemplos, % mínimo, padrão 80%); empate de
  templates na mesma prioridade = "conferir" (antes desempatava por pontos/id em silêncio); rótulos de competência e
  vencimento por template (sem achar a data depois do rótulo = conferir, não adivinha); "Testar PDFs" em lote (até 20)
  com template, margem para o 2º, cliente, datas e se o robô faria sozinho. Sem migração (tudo no JSON de regras).
  74 testes.

## Rodada 020: importação de empresas completa (10/12/2026)

- Planilha modelo nova (`public/modelo-empresas.csv`) com as colunas da exportação do Acessórias: dados cadastrais,
  endereço, inscrições, datas, ativa, honorários, site, apelido, grupo, contato (nome, cargo, telefone, e-mail,
  departamentos), IE/isenta, outros identificadores, comentários, tags e uma coluna por departamento (responsável).
  Os cabeçalhos antigos (`cnpj`, `razao_social`, `ibge`...) continuam aceitos.
- Lógica pura em `src/lib/importar-empresas.ts` (cabeçalho, datas dd/mm/aaaa, Sim/Não, valores, listas, limites de
  tamanho) + testes. CSV do Excel em Windows-1252 agora é lido com acentos (`decodificarCsv`).
- Colunas extras com nome de departamento = responsável (usuário ativo por nome ou e-mail); demais são avisadas.
  CNPJ repetido na planilha acrescenta outro contato. Empresas já cadastradas continuam ignoradas (decisão do Rafael).
  Outros identificadores → CEI/CNO; acima de 20 caracteres (e IE acima de 40) vão para as observações.
  Inativa entra com motivo "Inativa na planilha de importação". Honorários só com permissão de ver honorários.
- Migração 019: `empresas.data_inscricao_municipal` (campo novo também no formulário da empresa).

- Ajustes após a primeira importação real: colunas depois de "Tags" que não são departamento cadastrado criam o
  departamento (precisa de permissão de departamentos); "Cadastro" é ignorada sem aviso; regime composto do Acessórias
  ("Lucro Presumido - ... - MATRIZ") entra no regime cujo nome é o começo do texto (com aviso); avisos repetidos são
  agrupados com as linhas.
- Contatos da empresa agora podem ser editados (lápis na lista): `salvarContato` inclui/altera, troca os
  departamentos, desliga o portal se o e-mail for apagado e grava "Cadastro alterado" no histórico com o antes/depois.
- Departamentos da coluna "Departamentos do Contato" que não existem também são criados. Responsável que não é
  usuário do GuiaPro vira um aviso só por pessoa (com os departamentos e as linhas); usuários não são criados.
## Rodada 021: importação de obrigações (11/12/2026)

- Tela `/obrigacoes/importar` (botão "Importar" na lista, permissão de obrigações nível 4) e modelo
  `public/modelo-obrigacoes.csv` com as 24 colunas do template do Acessórias (nome, mininome, departamento e
  responsável, entrega de cada mês, dias antes e tipo, dia não útil, sábado útil, competência, robô, multa, alerta de
  guia não lida, ativa).
- Lógica pura em `src/lib/importar-obrigacoes.ts` + testes: prazos "Não tem" / "5º dia útil" / "Último dia útil" /
  "Todo dia 20"; competência por texto; rodapé "Obrigações listadas: N" ignorado; valor não reconhecido = aviso e
  padrão do formulário.
- Departamento: texto inteiro; senão a parte antes de " - " / "(" quando ela existe ou o resto é um usuário
  ("Fiscal - Fulano"); departamento inexistente é criado. Nome já cadastrado = ignorada. Regimes e alocação ficam
  para a tela da obrigação.- A pedido do Rafael, a importação de obrigações aceita só Excel (.xlsx e .xls; CSV é recusado) e o modelo virou
  `public/modelo-obrigacoes.xlsx`. Leitor próprio, sem dependência, em `src/lib/planilha.ts` (xlsx = zip + XML com
  zlib; xls = OLE/CFB + BIFF8, com SST/CONTINUE, RK/MULRK, fórmulas); lê a primeira aba. Não usamos o pacote `xlsx`
  do npm porque a versão de lá tem alertas de segurança (travaria o audit do deploy). Testes com planilhas
  fictícias geradas pelo Excel em `src/lib/fixtures/`. A importação de empresas continua em CSV.
## Rodada 022: cadastro de grupos de empresas e de obrigações (11/12/2026)

- Migração 020: tabela `empresa_grupos` (já preenchida com os grupos usados nas empresas + "Geral"). A empresa continua
  guardando o NOME do grupo em `empresas.grupo` (restrições de usuário, filtros, relatório, API não mudaram).
- Tela nova `/grupos` (menu Sistema, "Grupos de empresas e obrigações"): grupos de empresas (permissão empresas 2) e
  grupos de obrigações (obrigações 4; saiu do bloco recolhido da lista de obrigações, que agora tem um link).
  Renomear grupo de empresa atualiza as empresas e `usuario_restricoes`; excluir só com o grupo vazio; "Geral" é fixo.
- Cadastro da empresa: o grupo virou lista dos grupos cadastrados (servidor valida; grupo antigo fora do cadastro
  continua aceito até ser trocado). Links "Cadastrar grupos" nos dois formulários. Restrições de usuário listam os
  grupos cadastrados. Importação de empresas cria o grupo que não existe e mostra no relatório.
## Rodada 023: confirmações no visual do sistema (11/12/2026)

- Componente `src/components/ui/confirmacao.tsx` (`<dialog>` nativo, sem dependência): `confirmar()`,
  `confirmarEnvio()` para onSubmit e `confirmarClique()` para botões; montado em `src/app/layout.tsx`.
- Trocados os 11 `window.confirm` da aplicação: lembretes do AC Docs, nova senha do portal, comunicado/evento,
  credenciais do WhatsApp, arquivos (empresa, entrega, processo), lote e recorrência de processos, resposta padrão.
- Cadastro de empresa (mesma leva): botão da Receita alinhado e em destaque; obrigações e departamentos do contato com
  interruptor (classe `.interruptor` no globals.css); departamentos do contato em colunas; formulário de contato só
  abre pelo botão "+ Novo contato".

## Rodada 024: exclusão segura de empresas (11/12/2026)

- Só exclui empresa **sem movimento**: demandas, processos (e recorrentes), solicitações, arquivos, AC Docs
  (cobranças, links, matrizes), comunicados, calendário, certificados, Leitor de guias, e-Contínuo, NPS, envios de
  WhatsApp. Com qualquer um deles, avisa o que impede e sugere inativar. O cadastro (contatos, tags, obrigações
  marcadas, responsáveis, códigos do e-Contínuo, histórico) sai junto em cascata.
- Regra em `src/lib/vinculos-empresa.ts` (+ teste); contagem em `src/data/vinculos-empresa.ts`; ação
  `excluirEmpresas` (perm. empresas ≥ 2, em transação com `FOR UPDATE`, filtra por escritório).
- Ficha da empresa: seção "Excluir empresa". Lista: botão "Excluir empresas" no cabeçalho liga o modo de exclusão
  (`ListaComExclusao`, coluna de caixas com `group-data-[sel=true]:table-cell`) e mostra a barra "N selecionadas ·
  Cancelar · Excluir"; exclui as livres e lista as bloqueadas com o motivo.
- Obrigações com as mesmas proteções: bloqueiam demandas e documentos do e-Contínuo; prazos, marcação nas empresas,
  regimes e templates saem junto (a ficha informa quantos). Ação `excluirObrigacoes` (perm. obrigações ≥ 4).
- Código comum: `src/lib/exclusao.ts` (tipos, textos, `descreverContagens`, `idsDoFormulario`),
  `src/data/exclusao.ts` (`contarPorConsultas`) e `src/components/exclusao.tsx` (`ListaComExclusao`,
  `BotaoModoExclusao`, `BarraExclusao`, `SelecionarItem`, `SelecionarTodas`, `ExcluirItem`). Para outro cadastro:
  definir vínculos em `src/lib/vinculos-*.ts`, consultas em `src/data/vinculos-*.ts` e uma ação no mesmo molde.
- A antiga "Excluir definitivamente" (empresa inativa, apaga tudo) continua na ficha da empresa.

## Rodada 025: integração Microsoft 365, login com a conta Microsoft (13/12/2026)

- Escopo fechado com o Rafael: só login; senha continua para todos; sem trava por grupo do Azure; configuração numa tela
  do sistema (nada em variável de ambiente). Só usuários do escritório (o portal dos clientes tem login próprio).
- Migração `021_login_microsoft`: `usuarios.azure_oid` (único) e tabela `microsoft365` por escritório (tenant, client id,
  segredo cifrado com `cifrar()`, 4 últimos caracteres, vencimento do segredo, modo desligado/cadastrados/automatico,
  testado_em). Locatário único entre escritórios.
- Tela Sistema → **Microsoft 365** (`/microsoft365`, perm. configurações): credenciais, "Testar conexão" (token
  client_credentials no Azure, erros AADSTS traduzidos), aviso de segredo vencendo (30 dias), passo a passo do registro
  no Azure com a URL de retorno `<APP_URL>/api/auth/callback/microsoft-<escritorioId>`, remover integração.
- `src/auth.ts` usa inicialização preguiçosa do Auth.js: um provedor `microsoft-<escritorioId>` por integração ligada,
  lido do banco por `integracoesMicrosoft()` (cache de 60 s, limpo ao salvar; sem a tabela, só o login por senha).
  Escopo pedido: `openid profile email`.
- Regra em `src/lib/login-microsoft.ts` (+ teste): locatário do token tem de ser o da integração; conta já vinculada
  (oid) entra; senão vincula pelo e-mail (UPN/e-mail) se o usuário for do escritório, ativo e sem outra conta; senão,
  no modo automático, cria usuário Contador (permissões padrão do tipo, sem departamentos/tags, senha aleatória);
  convidados #EXT# nunca são criados. Janela de horário vale; o 2FA do GuiaPro não é pedido (o MFA é o da Microsoft).
  Entradas e recusas no log de acessos ("Microsoft ...").
- Login separado em `page.tsx` (servidor) + `form.tsx` (botão "Entrar com Microsoft"); ficha do usuário → "Conta
  Microsoft" (desvincular).

## Rodada 026: teste de invasão (pentest) e correções (13/12/2026)

- Análise local (código + testes sem login no localhost; produção não foi tocada). Sem achados graves: todas as
  gravações e downloads filtram por escritório, consultas parametrizadas (sem SQL injection), nenhum segredo no código
  nem no histórico do git, rotas internas redirecionam para o login, força bruta e IP real ok.
- Corrigido (A): `/api/anexos/[id]`, `/api/empresa-arquivos/[id]` e `/api/leitor-guias/[id]` usavam só o JWT; agora
  `exigirSessao` (usuário inativo/fora do horário perde o acesso na hora). Anexo de demanda respeita
  `condVisibilidade`; arquivo da empresa respeita `condEmpresasRestritas`.
- Corrigido (B): `obterEmpresa` e o UPDATE de `salvarEmpresa` aplicam os filtros forçados (grupo/tag): trocar o id na
  URL ou no formulário não abre nem altera empresa fora da restrição.
- Corrigido (C): backup do banco/arquivos e a tela Armazenamento (inclusive mover órfãos) enxergam a instalação
  inteira; agora só `papel = admin` e só com um único escritório no banco (`src/lib/instalacao.ts` + teste,
  `src/data/instalacao.ts`). Com mais escritórios, o backup é feito no servidor.
- Pendentes (baixo): link `/g/[token]` sem validade; `npm audit` aponta zod (memória) e postcss dentro do Next (só
  build), a corrigir numa atualização planejada; Leitor de guias usa só sessão (sem permissão própria).
