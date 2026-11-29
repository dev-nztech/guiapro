# Recon — Acessórias · Módulo de Prazos de Entregas

> Réplica clean-room para **uso interno** (Cubo Tech / cliente contábil). Mapeia funcionalidade e fluxos,
> não copia código, textos, logo nem dados. Nenhum dado real de cliente (razão social, CNPJ, nomes de
> colaboradores) foi registrado neste arquivo.

## Escopo

| | |
|---|---|
| App | Acessórias (app.acessorias.com) — sistema de gestão para escritórios contábeis |
| Plataforma | Web (desktop). Tem app/Área VIP para o cliente final, fora deste escopo |
| Fatia | Prazos de entregas: cadastro de obrigações → vínculo com empresas → geração mensal de demandas → Lista de Entregas (baixa, dispensa, protocolo, envio ao cliente) |
| Para quem | Ferramenta interna do escritório, sem venda |
| Loop central | Todo mês o sistema gera uma demanda por (empresa × obrigação), com prazo técnico e prazo legal; o colaborador responsável dá baixa (com protocolo e guia anexada, opcionalmente enviada por e-mail ao cliente) ou dispensa |

## Fontes

| fonte | URL | o que deu |
|---|---|---|
| Conta do usuário (Lista de Entregas) | app.acessorias.com/sysmain.php?m=3 | colunas, filtros, status, ações por linha, exportações |
| Conta do usuário (Obrigações) | app.acessorias.com/sysmain.php?m=20 | lista de obrigações e formulário de cadastro completo |
| Conta do usuário (Empresas) | app.acessorias.com/sysmain.php?m=4 | lista de empresas, colunas, ações |
| KB: Como criar uma nova obrigação | acessorias.movidesk.com/kb/pt-br/article/413347 | significado de cada campo da obrigação, Obrigação × Tarefa agendada |
| KB: Envio manual pela lista de entregas | acessorias.movidesk.com/kb/pt-br/article/590996 | painel de baixa, modos de envio por e-mail, atalhos, histórico |
| KB: Dispensar demandas (uma por uma) | acessorias.movidesk.com/kb/pt-br/article/596983 | dispensa rápida × com justificativa, permissão |
| KB: Dispensa em massa | acessorias.movidesk.com/kb/pt-br/article/294920 | existência da dispensa em lote |
| KB: Cadastrar empresa manualmente | acessorias.movidesk.com/kb/pt-br/article/294612 | consulta CNPJ, regime tributário → obrigações padrão, responsáveis por departamento |
| Site institucional | acessorias.com/site/ | lista de módulos do produto |

## Inventário de telas

`ID | tela | como chegar | propósito | componentes-chave | estados vistos`

| ID | tela | rota | propósito | componentes | estados |
|---|---|---|---|---|---|
| S01 | Shell / Início | login → home | saudação, atalhos para painel de indicadores | sidebar com ícones e submenus recolhíveis, barra superior (perfil, suporte, configurações), rodapé com usuário e escritório, busca "Central de ajuda", botão flutuante de ajuda | preenchido |
| S02 | Lista de Obrigações | menu Obrigações | ver e filtrar obrigações cadastradas | busca, +Filtros, contador "157 reg · pág 1/16", ícones imprimir/exportar, botão Filtrar, botão Nova obrigação, tabela paginada | preenchido, paginado |
| S03 | Cadastro de obrigação | S02 → Nova obrigação / clique na obrigação | criar/editar regra de prazo | formulário com 12 selects mensais de prazo + "copiar para demais meses", selects de configuração, textarea comentário padrão, Salvar / Nova / Voltar | vazio (novo), edição |
| S04 | Lista de Empresas | menu Empresas | carteira de clientes | busca, +Filtros, ícones (e-mail, download, inativar, tags, grupos, imprimir, calendário, buscar), contador "493 reg", Nova empresa, tabela com chips de responsáveis | preenchido |
| S05 | Cadastro de empresa | S04 → Nova empresa / clique | dados, regime, obrigações da empresa, responsáveis | busca CNPJ (Receita), regime tributário, grupo, honorário, ID, ativa; bloco "Obrigações dessa empresa" com tempo previsto e + Adicionar; abas complementares | novo, edição (não aberto — via KB) |
| S06 | Lista de Entregas | menu Lista de Entregas [F2] | operação diária: ver e dar baixa nas demandas | busca por empresa, chips de filtro ativos, 4 checkboxes de status, 8 filtros de data (de/até), ordenação por 6 critérios, exportações (Excel, PDF), planejamento semanal, protocolo físico, tabela de demandas | preenchido, filtrado |
| S07 | Painel de baixa (linha expandida) | S06 → clique na demanda | registrar entrega e enviar guia ao cliente | campo protocolo, anexar arquivo (≤30 MB), "Enviar por e-mail?" (4 opções), vencimento, comentário ao cliente, comentário interno / justificativa, botões OK-Salvar e X-Dispensar | pendente (via KB) |
| S08 | Histórico da demanda | S06 → balão com número | auditoria de quem fez o quê e quando | linha do tempo | com e sem eventos |
| S09 | Edição inline de prazo | S06 → ícone de prazo técnico/legal | alterar prazo de uma demanda | campo data, Salvar/Cancelar | — |

Estados ainda não vistos (registrar no build mesmo assim): lista vazia, sem resultado no filtro, erro de upload, sem permissão para dispensar, obrigação "Exigir robô" (joinha desabilitado).

## Fluxos

```
F01 Cadastrar uma obrigação
    S02 → S03 (nome, mininome, departamento, prazos dos 12 meses, regras) → Salvar → S02
    edge: mês "Não tem"; prazo em dia não útil (antecipar/postergar/manter); sábado útil; "último dia útil"
    cliques no caminho feliz: ~6 com "copiar para demais meses"

F02 Vincular obrigações a uma empresa
    S04 → S05 (CNPJ → busca dados; escolhe regime → carrega obrigações padrão; + obrigação avulsa) → Salvar
    edge: CNPJ alfanumérico; obrigação avulsa; responsável por departamento herdado

F03 Geração mensal de demandas (automático)
    para cada empresa ativa × obrigação ativa vinculada × mês com prazo ≠ "Não tem":
      cria demanda com competência (regra da obrigação), prazo legal (regra do mês + ajuste dia não útil)
      e prazo técnico (prazo legal − N dias úteis/corridos)
    edge: feriados; empresa inativada; obrigação desativada no meio do ano

F04 Dar baixa com envio ao cliente
    S06 (filtra empresa) → clica na demanda → S07 (protocolo, anexa guia, vencimento, envio Sim-Imediato) → OK-Salvar
    status → Entregue; registra no histórico (S08)
    edge: protocolo vazio (config: já considerar entregue com "OK" × só com protocolo); vários anexos; e-mail falhou

F05 Baixa rápida
    S06 → joinha → Entregue, sem documento
    edge: obrigação com "Exigir robô" não permite

F06 Dispensar
    rápida: S06 → X → Dispensada
    com justificativa: S06 → demanda → justificativa → Dispensar
    em lote: seleção múltipla → dispensar
    edge: usuário sem permissão; permissão "exigir justificativa"

F07 Voltar demanda para pendente (desfazer entrega/dispensa)
F08 Exportar / imprimir a lista (Excel completo, com comentários, PDF grade, PDF relação)
```

## Componentes

| componente | variantes / estados | usado em |
|---|---|---|
| Sidebar | expandida, recolhida; item ativo; submenus; badge numérico | todas |
| Barra de filtros | busca texto, botão +Filtros, chips removíveis, botão Filtrar, Limpar | S02, S04, S06 |
| Checkbox de status com cor | Pendentes, Justificadas, Entregues, Dispensadas | S06 |
| Campo de data (de/até) | vazio, preenchido | S06 |
| Badge de status | Pendente (amarelo), Atrasada (vermelho), Dispensada (laranja claro), Entregue, Justificada; marcador "$" de multa | S06 |
| Linha de demanda | recolhida, expandida (S07) | S06 |
| Ícone de ação | baixa rápida, dispensa rápida, histórico com contador, alterar prazo | S06 |
| Select de prazo mensal | "Não tem", 1º–20º dia útil, último dia útil, todo dia 01–31 | S03 |
| Chip de responsável | por departamento | S04 |
| Tabela paginada | contador de registros, paginação « ‹ 1 2 › » | S02, S04 |
| Upload de arquivo | vazio, carregando, anexado, erro (>30 MB) | S07 |
| Menu de exportação | Excel, PDF | S06 |

## Modelo de dados inferido

```
Escritorio   id, nome
             evidência: rodapé "Office"; confiança: alta

Usuario      id, escritorio_id, nome, login, permissoes (dispensar: nao|sim|sim_com_justificativa, ...)
             evidência: rodapé, KB dispensa; confiança: alta

Departamento id, escritorio_id, nome, responsavel_padrao_id
             evidência: select "Departamento e Responsável"; confiança: alta

RegimeTributario id, nome, obrigacoes_padrao[]
             evidência: KB cadastro de empresa; confiança: alta

Obrigacao    id, nome, mininome, departamento_id, tipo (obrigacao | tarefa_agendada),
             tempo_previsto_min, prazo_mes[1..12] (nao_tem | dia_util_n | ultimo_dia_util | dia_fixo_n),
             lembrar_dias_antes, tipo_dias_antes (uteis|corridos),
             dia_nao_util (antecipar|postergar|manter), sabado_util (bool),
             competencia_ref (mes_anterior|2_meses_antes|3_meses_antes|ano_anterior|ano_atual|mes_atual|mes_seguinte),
             exigir_robo, passivel_multa, alerta_guia_nao_lida, ativa, comentario_padrao
             evidência: S03 + KB; confiança: alta

Empresa      id, escritorio_id, codigo_interno, cnpj_cpf, razao_social, nome_fantasia, cidade, uf,
             regime_id, grupo, honorario, ativa, motivo_inativacao, tags[]
             evidência: S04 + KB; confiança: alta

EmpresaObrigacao  empresa_id, obrigacao_id, tempo_previsto_min (override), a_partir_de (data)
             evidência: KB; confiança: média

EmpresaResponsavel empresa_id, departamento_id, usuario_id
             evidência: chips em S04 + KB; confiança: alta

Contato      id, empresa_id, nome, cargo, telefone, email
             evidência: KB; confiança: alta

Demanda      id, empresa_id, obrigacao_id, competencia (ano-mes), prazo_tecnico, prazo_legal,
             status (pendente|entregue|dispensada|justificada), atrasada (derivado: hoje > prazo_legal e pendente),
             protocolo, entregue_em, entregue_por, dispensada_em, dispensada_por, justificativa,
             comentario_interno, responsavel_id
             evidência: S06 + KB; confiança: alta

DemandaAnexo id, demanda_id, arquivo, vencimento, envio (nao|imediato|agendado|pre_agendado),
             comentario_cliente, enviado_em, lido_pelo_cliente (bool)
             evidência: KB envio manual; confiança: média

DemandaEvento id, demanda_id, usuario_id, acao, detalhe, criado_em   (histórico/balão)
             evidência: KB; confiança: alta

Feriado      data, abrangencia (nacional|estadual|municipal), uf, municipio
             evidência: GUESS — necessário para "dia útil"; confiança: baixa
```

## Fora de escopo (skip)

- **Robô e-Contínuo** (leitura automática de guias/PDFs e baixa automática): integração proprietária e OCR, outro projeto.
- **Consulta de dados na Receita Federal** por CNPJ: usar API pública própria depois, não a deles.
- **Área VIP / app do cliente**, Komunic (WhatsApp), AC Docs, Gestão de Processos, Método APLA, Solicitações: outros módulos.
- **Base de obrigações pré-cadastradas** do Acessórias: o escritório cadastra as suas.
- **Calendário de feriados municipais** deles: montar o nosso a partir de fonte pública.

## Tamanho

- 9 telas, 8 fluxos, ~12 entidades.
- Partes difíceis: (1) motor de cálculo de prazos (dia útil, feriados por município, antecipar/postergar, competência); (2) geração mensal idempotente de demandas; (3) envio de guias por e-mail com agendamento e rastreio de leitura.
- **Tamanho: M** (algumas semanas) para o loop central sem robô. Com e-mail agendado e rastreio de leitura, perto de M+.
