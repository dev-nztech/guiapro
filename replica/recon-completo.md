# Recon do sistema inteiro — Acessórias

27/11/2026. Complementa o `recon.md`, que cobria só a fatia de prazos de entregas.

**Fontes:**
- o menu completo da conta do usuário (leitura das telas, sem alterar nada);
- as telas de Usuários e Permissões, Departamentos, Configurações gerais, cadastro de Empresa, Gestão de processos, Solicitações e AC Docs;
- o "Manual Completo" público da central de ajuda (acessorias.movidesk.com/kb, artigo 602057), que lista as funções de cada módulo.

Nenhum dado de cliente, colaborador ou empresa foi registrado aqui.

## Mapa do menu

```
Sistema
  Usuários e Permissões (Ctrl+U)   m=11
  Departamentos                    m=144
  Configurações gerais (F1)        m=109
  e-Contínuo  → Configurar obrigações (m=128), Consulta documento (m=138), instaladores do robô
  Aplicativo e Área VIP → Área VIP e App (m=176), Comunicados (m=151), Avaliação NPS (m=165),
                          Avaliação das Solicitações (m=170), Usuários do APP (m=149)
  Dados do meu perfil              m=12
  Trocar estilo · Acesso remoto
Obrigações (F6)                    m=20
Empresas (F3)                      m=4   (cadastro: m=105)
Lista de Entregas (F2)             m=3
Gestão de processos (F10)          m=125
Solicitações                       m=147
Método APLA → Dashboard (m=187), Análise produtividade (m=184), Análise lucratividade (m=185)
AC Doc's                           m=200
Relatórios → Insights com filtros (m=182), Performance Analistas (m=207), Performance Dptos (m=208),
             Responsáveis Dptos (m=158), Exportar e-mails p/ CSV (m=163)
Topo: Painel de Indicadores · Configurações (API Token, Notificação WhatsApp, Armazenamento, Boletos)
Botão "+" flutuante: processo recorrente em empresas · alocar obrigação em empresas ·
                     tarefas agendadas em empresas · novo processo · nova empresa · nova solicitação
```

## O que cada módulo faz (resumo)

**Usuários e Permissões:** o usuário tem 6 tipos. A ficha tem as seções "Empresas vinculadas", "Dias e horários de acesso", "Permissões", "Dados de e-mail" (SMTP próprio ou conta Google, assinatura, cópia oculta), "Custo e minutos úteis" (usado pelo APLA) e "Logs". As permissões são cerca de 20 itens com níveis 0 a 4. Exemplos:
- visibilidade das demandas: só as próprias / das empresas em que é responsável / todas;
- dispensa: não / sim / com justificativa / em massa;
- alterar prazos técnicos, tempo previsto e honorários;
- comunicados, solicitações, AC Docs.

Há também "filtros forçados", que limitam o que o usuário vê a certos departamentos, grupos ou tags, e a opção de replicar permissões de um usuário para outro.

**Departamentos:** cada um mostra a quantidade de obrigações e a frequência do envio agendado ("no próximo dia" ou "de hora em hora"). Têm gestores e sub-departamentos.

**Configurações gerais:**
- comportamento nas entregas: anexo já conta como entregue ou não; regra do envelope de "lido"; responsável ao dar OK; opção padrão do "Enviar por e-mail";
- expediente padrão dos colaboradores;
- responsáveis padrão por departamento em novas empresas;
- pasta do e-Contínuo, logo do escritório e remetente dos e-mails;
- modelos de e-mail e lembretes de vencimento.

**Empresas:** o cadastro tem estas seções:
- dados (CNPJ/CPF/CAEPF, abertura, cliente desde/até, endereço completo, inscrições, NIRE, outros identificadores);
- tags;
- processos;
- contatos (recebe e-mails por departamento, acesso ao app com horários);
- obrigações e o log delas;
- grupos de envio;
- tarefas agendadas (dia/mês/ano + lembrete);
- processos recorrentes;
- solicitações do app;
- responsáveis;
- arquivos anexos por departamento;
- logs.

**Gestão de processos:**
- matrizes (modelos) com passos simples, desdobramentos (ramificações), sub-matrizes, "pede autorização" e e-mails de follow-up ao cliente;
- o processo é iniciado para uma empresa, tem gestor, previsão de conclusão e dias corridos, e status em andamento, concluído, suspenso ou desistência;
- processos recorrentes, anexos, cobrança de documentos, comunicados por e-mail, transferência de gestor, exclusão em massa, Excel e PDF.

**Solicitações:**
- canal entre cliente e escritório, e também interno;
- filtros por abertura, prazo, última atualização, departamento, tag e grupo;
- responsável principal, mudança de departamento, finalizar e reabrir, anexos, alertas, comentários padronizados;
- dá para iniciar um processo a partir de uma solicitação; tem avaliação do atendimento e exportação para Excel.

**Área VIP / App:** portal e aplicativo do cliente com a marca do escritório. Nele o cliente tem documentos e guias, calendário, comunicados, solicitações (com formulários flexíveis) e os passos dos processos. Também há usuários do app, NPS e avaliações.

**AC Docs:** cobrança de documentos do cliente. O escritório monta matrizes do que pedir, o cliente envia por link e o escritório valida, recusa ou dispensa. Tem lembretes automáticos, painel por status (vencido, recebido, validado), dispensa em massa e relatório CSV.

**Método APLA:**
- custo de cada colaborador e minutos úteis por dia;
- tempo previsto de cada obrigação;
- capacidade produtiva e lucratividade por cliente (honorário × custo do tempo gasto);
- dashboard.

**Relatórios:** insights com filtros, performance por analista e por departamento, responsáveis por departamento, exportação de e-mails dos contatos.

**Painel de indicadores:** painel clássico, painéis personalizados e planejamento semanal.

**Extras:**
- AC Certifica (vencimento de certificados digitais);
- AC Notifica (guias por WhatsApp);
- robô e-Contínuo (lê PDFs de guias e dá baixa sozinho);
- API com token;
- integrações com Jettax, Digisac e Contmatic;
- tema, armazenamento e backup.

## Cobertura da réplica hoje

119 funcionalidades mapeadas em `features.csv`. A réplica cobre **22%** do sistema inteiro, com peso maior para as essenciais:

| módulo | cobertura |
|---|---|
| Lista de entregas | 43% |
| Empresas | 38% |
| Obrigações | 33% |
| Departamentos | 30% |
| Usuários e permissões | 25% |
| Configurações gerais | 22% |
| Gestão de processos, Solicitações, Área VIP, AC Docs, APLA, Relatórios, Painel | 0% |

Essenciais: 13 feitas, 8 parciais e 26 faltando, de 47.

O número anterior, de 93%, media só a fatia de prazos de entregas com o nível de detalhe do primeiro recon. Ele não vale para o sistema inteiro.

## Fora do escopo (skip)

- aplicativos nativos Android e iOS (exigem contas nas lojas);
- integrações com Jettax, Digisac e Contmatic;
- robô e-Contínuo completo, que é um produto à parte. Dá para avaliar uma versão simplificada: subir o PDF, ler CNPJ, competência e vencimento, e dar a baixa.

## Tamanho

Sistema inteiro: **XL**. O caminho é por fases:

1. **Completar o núcleo:** permissões e visibilidade, tags, cadastro completo da empresa, ações em massa da lista, modelos de e-mail, regimes, avulsa e retroativa, painel de indicadores. Tamanho M.
2. **Gestão de processos:** matrizes, passos, follow-up, recorrentes. Tamanho L.
3. **Solicitações + portal do cliente (web).** Tamanho L.
4. **AC Docs.** Tamanho M.
5. **Relatórios e APLA.** Tamanho M.
