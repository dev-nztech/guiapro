// Espelho em Drizzle do replica/schema.sql (o SQL é a fonte da verdade do banco).
import {
  mysqlTable,
  bigint,
  varchar,
  mysqlEnum,
  boolean,
  date,
  datetime,
  smallint,
  tinyint,
  text,
  int,
  char,
  json,
  time,
  mediumtext,
  primaryKey,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

const id = () => bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey();
const fk = (name: string) => bigint(name, { mode: "number", unsigned: true });
const criadoEm = () => datetime("created_at", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const atualizadoEm = () => datetime("updated_at", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);

export const escritorios = mysqlTable("escritorios", {
  id: id(),
  nome: varchar("nome", { length: 150 }).notNull(),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const usuarios = mysqlTable("usuarios", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 120 }).notNull(),
  email: varchar("email", { length: 190 }).notNull(),
  senhaHash: varchar("senha_hash", { length: 100 }).notNull(),
  /** conta Microsoft (Entra ID) vinculada: gravada no primeiro login com Microsoft */
  azureOid: varchar("azure_oid", { length: 64 }),
  papel: mysqlEnum("papel", ["admin", "colaborador"]).notNull().default("colaborador"),
  tipo: mysqlEnum("tipo", ["socio", "contador", "gerente", "analista", "assistente", "auxiliar"]).notNull().default("analista"),
  podeDispensar: mysqlEnum("pode_dispensar", ["nao", "sim", "sim_justificativa", "massa"]).notNull().default("nao"),
  permissoes: json("permissoes"),
  ultimoAcesso: datetime("ultimo_acesso", { mode: "date", fsp: 3 }),
  ultimoIp: varchar("ultimo_ip", { length: 45 }),
  custoMensalCentavos: int("custo_mensal_centavos", { unsigned: true }),
  minutosUteisDia: smallint("minutos_uteis_dia", { unsigned: true }).notNull().default(480),
  acessoDias: varchar("acesso_dias", { length: 20 }),
  acessoInicio: time("acesso_inicio"),
  acessoFim: time("acesso_fim"),
  totpSegredo: varchar("totp_segredo", { length: 200 }),
  totpAtivo: boolean("totp_ativo").notNull().default(false),
  smtpHost: varchar("smtp_host", { length: 120 }),
  smtpPorta: smallint("smtp_porta", { unsigned: true }),
  smtpUsuario: varchar("smtp_usuario", { length: 190 }),
  smtpSenha: varchar("smtp_senha", { length: 400 }),
  emailAssinatura: text("email_assinatura"),
  emailCco: varchar("email_cco", { length: 190 }),
  painelConfig: json("painel_config"),
  planejamentoEnviadoEm: date("planejamento_enviado_em", { mode: "string" }),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const departamentos = mysqlTable("departamentos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 80 }).notNull(),
  paiId: fk("pai_id"),
  responsavelPadraoId: fk("responsavel_padrao_id"),
  horarioEnvioAgendado: time("horario_envio_agendado").notNull().default("17:00:00"),
  frequenciaEnvio: mysqlEnum("frequencia_envio", ["horario", "hora_em_hora"]).notNull().default("horario"),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const regimesTributarios = mysqlTable("regimes_tributarios", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 80 }).notNull(),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const competenciaRefValores = [
  "mes_anterior",
  "2_meses_antes",
  "3_meses_antes",
  "ano_anterior",
  "ano_atual",
  "mes_atual",
  "mes_seguinte",
] as const;

export const obrigacoes = mysqlTable("obrigacoes", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  departamentoId: fk("departamento_id").notNull(),
  grupoId: fk("grupo_id"),
  nome: varchar("nome", { length: 150 }).notNull(),
  mininome: varchar("mininome", { length: 30 }).notNull(),
  tipo: mysqlEnum("tipo", ["obrigacao", "tarefa_agendada"]).notNull().default("obrigacao"),
  tempoPrevistoMin: smallint("tempo_previsto_min", { unsigned: true }).notNull().default(0),
  lembrarDiasAntes: smallint("lembrar_dias_antes", { unsigned: true }).notNull().default(0),
  tipoDiasAntes: mysqlEnum("tipo_dias_antes", ["uteis", "corridos"]).notNull().default("uteis"),
  diaNaoUtil: mysqlEnum("dia_nao_util", ["antecipar", "postergar", "manter"]).notNull().default("antecipar"),
  sabadoUtil: boolean("sabado_util").notNull().default(false),
  competenciaRef: mysqlEnum("competencia_ref", competenciaRefValores).notNull().default("mes_anterior"),
  exigirRobo: boolean("exigir_robo").notNull().default(false),
  passivelMulta: boolean("passivel_multa").notNull().default(false),
  alertaGuiaNaoLida: boolean("alerta_guia_nao_lida").notNull().default(true),
  ativa: boolean("ativa").notNull().default(true),
  comentarioPadrao: text("comentario_padrao"),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const obrigacaoPrazos = mysqlTable(
  "obrigacao_prazos",
  {
    obrigacaoId: fk("obrigacao_id").notNull(),
    mes: tinyint("mes", { unsigned: true }).notNull(),
    tipo: mysqlEnum("tipo", ["nao_tem", "dia_util", "ultimo_dia_util", "dia_fixo"]).notNull().default("nao_tem"),
    dia: tinyint("dia", { unsigned: true }),
  },
  (t) => [primaryKey({ columns: [t.obrigacaoId, t.mes] })],
);

export const regimeObrigacoes = mysqlTable(
  "regime_obrigacoes",
  {
    regimeId: fk("regime_id").notNull(),
    obrigacaoId: fk("obrigacao_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.regimeId, t.obrigacaoId] })],
);

export const empresas = mysqlTable("empresas", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  codigoInterno: int("codigo_interno", { unsigned: true }),
  cnpjCpf: varchar("cnpj_cpf", { length: 18 }).notNull(),
  razaoSocial: varchar("razao_social", { length: 200 }).notNull(),
  nomeFantasia: varchar("nome_fantasia", { length: 200 }).notNull(),
  apelido: varchar("apelido", { length: 100 }),
  cidade: varchar("cidade", { length: 100 }),
  uf: char("uf", { length: 2 }),
  municipioIbge: char("municipio_ibge", { length: 7 }),
  regimeId: fk("regime_id"),
  grupo: varchar("grupo", { length: 80 }).notNull().default("Geral"),
  honorarioCentavos: int("honorario_centavos", { unsigned: true }),
  ativa: boolean("ativa").notNull().default(true),
  motivoInativacao: varchar("motivo_inativacao", { length: 255 }),
  endereco: varchar("endereco", { length: 200 }),
  numero: varchar("numero", { length: 20 }),
  complemento: varchar("complemento", { length: 100 }),
  bairro: varchar("bairro", { length: 100 }),
  cep: char("cep", { length: 8 }),
  inscricaoEstadual: varchar("inscricao_estadual", { length: 40 }),
  ieIsenta: boolean("ie_isenta").notNull().default(false),
  inscricaoMunicipal: varchar("inscricao_municipal", { length: 40 }),
  dataInscricaoMunicipal: date("data_inscricao_municipal", { mode: "string" }),
  nire: varchar("nire", { length: 20 }),
  ceiCno: varchar("cei_cno", { length: 20 }),
  cpfResponsavel: varchar("cpf_responsavel", { length: 11 }),
  envioUnificado: boolean("envio_unificado").notNull().default(false),
  bloquearEnvio: boolean("bloquear_envio").notNull().default(false),
  telefones: varchar("telefones", { length: 100 }),
  website: varchar("website", { length: 190 }),
  dataAbertura: date("data_abertura", { mode: "string" }),
  clienteDesde: date("cliente_desde", { mode: "string" }),
  clienteAte: date("cliente_ate", { mode: "string" }),
  observacoes: text("observacoes"),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const tags = mysqlTable("tags", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 60 }).notNull(),
  createdAt: criadoEm(),
});

export const empresaTags = mysqlTable(
  "empresa_tags",
  {
    empresaId: fk("empresa_id").notNull(),
    tagId: fk("tag_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.empresaId, t.tagId] })],
);

export const contatoDepartamentos = mysqlTable(
  "contato_departamentos",
  {
    contatoId: fk("contato_id").notNull(),
    departamentoId: fk("departamento_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.contatoId, t.departamentoId] })],
);

export const empresaObrigacoes = mysqlTable(
  "empresa_obrigacoes",
  {
    empresaId: fk("empresa_id").notNull(),
    obrigacaoId: fk("obrigacao_id").notNull(),
    avulsa: boolean("avulsa").notNull().default(false),
    tempoPrevistoMin: smallint("tempo_previsto_min", { unsigned: true }),
    aPartirDe: date("a_partir_de", { mode: "string" }),
    dataUnica: date("data_unica", { mode: "string" }),
    createdAt: criadoEm(),
  },
  (t) => [primaryKey({ columns: [t.empresaId, t.obrigacaoId] })],
);

export const empresaResponsaveis = mysqlTable(
  "empresa_responsaveis",
  {
    empresaId: fk("empresa_id").notNull(),
    departamentoId: fk("departamento_id").notNull(),
    usuarioId: fk("usuario_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.empresaId, t.departamentoId] })],
);

export const contatos = mysqlTable("contatos", {
  id: id(),
  empresaId: fk("empresa_id").notNull(),
  nome: varchar("nome", { length: 120 }).notNull(),
  cargo: varchar("cargo", { length: 80 }),
  telefone: varchar("telefone", { length: 20 }),
  whatsapp: varchar("whatsapp", { length: 20 }),
  email: varchar("email", { length: 190 }),
  recebeGuias: boolean("recebe_guias").notNull().default(true),
  recebeWhatsapp: boolean("recebe_whatsapp").notNull().default(false),
  portalAtivo: boolean("portal_ativo").notNull().default(false),
  portalSenhaHash: varchar("portal_senha_hash", { length: 100 }),
  portalUltimoAcesso: datetime("portal_ultimo_acesso", { mode: "date", fsp: 3 }),
  portalFalhas: tinyint("portal_falhas", { unsigned: true }).notNull().default(0),
  portalBloqueadoAte: datetime("portal_bloqueado_ate", { mode: "date", fsp: 3 }),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const feriados = mysqlTable("feriados", {
  id: id(),
  data: date("data", { mode: "string" }).notNull(),
  abrangencia: mysqlEnum("abrangencia", ["nacional", "estadual", "municipal"]).notNull(),
  uf: char("uf", { length: 2 }).notNull().default(""),
  municipioIbge: char("municipio_ibge", { length: 7 }).notNull().default(""),
  descricao: varchar("descricao", { length: 120 }).notNull(),
});

export const statusDemanda = ["pendente", "entregue", "dispensada", "justificada"] as const;

export const demandas = mysqlTable("demandas", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  obrigacaoId: fk("obrigacao_id").notNull(),
  competencia: date("competencia", { mode: "string" }).notNull(),
  prazoLegal: date("prazo_legal", { mode: "string" }).notNull(),
  prazoTecnico: date("prazo_tecnico", { mode: "string" }).notNull(),
  status: mysqlEnum("status", statusDemanda).notNull().default("pendente"),
  responsavelId: fk("responsavel_id"),
  protocolo: varchar("protocolo", { length: 120 }),
  entregueEm: datetime("entregue_em", { mode: "date", fsp: 3 }),
  entreguePor: fk("entregue_por"),
  dispensadaEm: datetime("dispensada_em", { mode: "date", fsp: 3 }),
  dispensadaPor: fk("dispensada_por"),
  justificativa: text("justificativa"),
  comentarioInterno: text("comentario_interno"),
  prazoAlterado: boolean("prazo_alterado").notNull().default(false),
  avulsa: boolean("avulsa").notNull().default(false),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const demandaAnexos = mysqlTable("demanda_anexos", {
  id: id(),
  demandaId: fk("demanda_id").notNull(),
  arquivoPath: varchar("arquivo_path", { length: 255 }).notNull(),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 100 }).notNull(),
  tamanhoBytes: int("tamanho_bytes", { unsigned: true }).notNull(),
  vencimento: date("vencimento", { mode: "string" }),
  envio: mysqlEnum("envio", ["nao", "imediato", "agendado", "pre_agendado"]).notNull().default("nao"),
  envioStatus: mysqlEnum("envio_status", ["nao_enviar", "na_fila", "enviado", "falhou"]).notNull().default("nao_enviar"),
  envioTentativas: tinyint("envio_tentativas", { unsigned: true }).notNull().default(0),
  envioErro: varchar("envio_erro", { length: 500 }),
  comentarioCliente: text("comentario_cliente"),
  enviadoEm: datetime("enviado_em", { mode: "date", fsp: 3 }),
  tokenLeitura: char("token_leitura", { length: 32 }),
  lidoEm: datetime("lido_em", { mode: "date", fsp: 3 }),
  lembreteEnviadoEm: datetime("lembrete_enviado_em", { mode: "date", fsp: 3 }),
  enviadoPor: fk("enviado_por"),
  createdAt: criadoEm(),
});

export const demandaEventos = mysqlTable("demanda_eventos", {
  id: id(),
  demandaId: fk("demanda_id").notNull(),
  usuarioId: fk("usuario_id"),
  acao: mysqlEnum("acao", [
    "gerada",
    "entregue",
    "baixa_rapida",
    "dispensada",
    "justificada",
    "voltou_pendente",
    "prazo_alterado",
    "anexo_incluido",
    "anexo_enviado",
    "envio_falhou",
    "anexo_lido",
    "comentario",
    "responsavel_alterado",
    "anexo_excluido",
    "envio_cancelado",
    "criada_avulsa",
    "lembrete_vencimento",
  ]).notNull(),
  detalhe: json("detalhe"),
  createdAt: criadoEm(),
});

export const configuracoes = mysqlTable("configuracoes", {
  escritorioId: fk("escritorio_id").primaryKey(),
  protocoloVazio: mysqlEnum("protocolo_vazio", ["considerar_entregue", "exigir_protocolo"])
    .notNull()
    .default("considerar_entregue"),
  remetenteNome: varchar("remetente_nome", { length: 120 }),
  remetenteEmail: varchar("remetente_email", { length: 190 }),
  janelaGeracaoMeses: tinyint("janela_geracao_meses", { unsigned: true }).notNull().default(2),
  responsavelAoOk: mysqlEnum("responsavel_ao_ok", ["manter", "quem_baixou"]).notNull().default("manter"),
  envioPadrao: mysqlEnum("envio_padrao", ["nao", "imediato", "agendado", "pre_agendado"]).notNull().default("nao"),
  certAvisoDias: varchar("cert_aviso_dias", { length: 40 }).notNull().default("30,15,5"),
  certRelatorioAdmin: boolean("cert_relatorio_admin").notNull().default(true),
  certRelatorioDias: smallint("cert_relatorio_dias").notNull().default(5),
  certRelatorioEnviadoEm: date("cert_relatorio_enviado_em", { mode: "string" }),
  whatsappAtivo: boolean("whatsapp_ativo").notNull().default(false),
  whatsappTemplate: varchar("whatsapp_template", { length: 100 }),
  whatsappIdioma: varchar("whatsapp_idioma", { length: 10 }).notNull().default("pt_BR"),
  lembreteVencDias: tinyint("lembrete_venc_dias", { unsigned: true }).notNull().default(0),
  envelopeRegra: mysqlEnum("envelope_regra", ["algum", "todos"]).notNull().default("algum"),
  expedienteInicio: time("expediente_inicio").notNull().default("08:00:00"),
  expedienteFim: time("expediente_fim").notNull().default("18:00:00"),
  expedienteMinutos: smallint("expediente_minutos", { unsigned: true }).notNull().default(480),
  logoPath: varchar("logo_path", { length: 255 }),
  npsAtivo: boolean("nps_ativo").notNull().default(true),
  updatedAt: atualizadoEm(),
});

export const modelosEmail = mysqlTable(
  "modelos_email",
  {
    escritorioId: fk("escritorio_id").notNull(),
    tipo: mysqlEnum("tipo", ["guia", "guias_agrupadas"]).notNull(),
    assunto: varchar("assunto", { length: 200 }).notNull(),
    corpo: text("corpo").notNull(),
    updatedAt: atualizadoEm(),
  },
  (t) => [primaryKey({ columns: [t.escritorioId, t.tipo] })],
);

export const empresaArquivos = mysqlTable("empresa_arquivos", {
  id: id(),
  empresaId: fk("empresa_id").notNull(),
  departamentoId: fk("departamento_id"),
  descricao: varchar("descricao", { length: 200 }),
  arquivoPath: varchar("arquivo_path", { length: 255 }).notNull(),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 100 }).notNull(),
  tamanhoBytes: int("tamanho_bytes", { unsigned: true }).notNull(),
  enviadoPor: fk("enviado_por"),
  createdAt: criadoEm(),
});

// ---------- Gestão de processos ----------

export const processoModelos = mysqlTable("processo_modelos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 150 }).notNull(),
  departamentoId: fk("departamento_id"),
  descricao: text("descricao"),
  diasPrevistos: smallint("dias_previstos", { unsigned: true }).notNull().default(30),
  ativo: boolean("ativo").notNull().default(true),
  visivelPortal: boolean("visivel_portal").notNull().default(true),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const processoModeloPassos = mysqlTable("processo_modelo_passos", {
  id: id(),
  modeloId: fk("modelo_id").notNull(),
  ordem: smallint("ordem", { unsigned: true }).notNull(),
  titulo: varchar("titulo", { length: 200 }).notNull(),
  descricao: text("descricao"),
  diasAposInicio: smallint("dias_apos_inicio", { unsigned: true }).notNull().default(0),
  responsavelId: fk("responsavel_id"),
  pedeAutorizacao: boolean("pede_autorizacao").notNull().default(false),
  emailCliente: boolean("email_cliente").notNull().default(false),
  textoEmail: text("texto_email"),
  opcoes: text("opcoes"),
  condOrdem: smallint("cond_ordem", { unsigned: true }),
  condOpcao: varchar("cond_opcao", { length: 100 }),
  subModeloId: fk("sub_modelo_id"),
});

export const frequenciasRecorrencia = ["mensal", "bimestral", "trimestral", "semestral", "anual"] as const;

export const processosRecorrentes = mysqlTable("processos_recorrentes", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  modeloId: fk("modelo_id").notNull(),
  gestorId: fk("gestor_id"),
  frequencia: mysqlEnum("frequencia", frequenciasRecorrencia).notNull().default("mensal"),
  proximaData: date("proxima_data", { mode: "string" }).notNull(),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: criadoEm(),
});

export const statusProcesso = ["em_andamento", "concluido", "suspenso", "desistencia"] as const;

export const processos = mysqlTable("processos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  modeloId: fk("modelo_id"),
  recorrenteId: fk("recorrente_id"),
  nome: varchar("nome", { length: 150 }).notNull(),
  gestorId: fk("gestor_id"),
  status: mysqlEnum("status", statusProcesso).notNull().default("em_andamento"),
  iniciadoEm: date("iniciado_em", { mode: "string" }).notNull(),
  previsao: date("previsao", { mode: "string" }).notNull(),
  concluidoEm: datetime("concluido_em", { mode: "date", fsp: 3 }),
  observacoes: text("observacoes"),
  visivelPortal: boolean("visivel_portal").notNull().default(true),
  docsToken: char("docs_token", { length: 48 }),
  docsExpiraEm: datetime("docs_expira_em", { mode: "date", fsp: 3 }),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const processoPassos = mysqlTable("processo_passos", {
  id: id(),
  processoId: fk("processo_id").notNull(),
  ordem: smallint("ordem", { unsigned: true }).notNull(),
  titulo: varchar("titulo", { length: 200 }).notNull(),
  descricao: text("descricao"),
  prazo: date("prazo", { mode: "string" }),
  responsavelId: fk("responsavel_id"),
  pedeAutorizacao: boolean("pede_autorizacao").notNull().default(false),
  autorizadoEm: datetime("autorizado_em", { mode: "date", fsp: 3 }),
  autorizadoPor: fk("autorizado_por"),
  emailCliente: boolean("email_cliente").notNull().default(false),
  textoEmail: text("texto_email"),
  opcoes: text("opcoes"),
  condOrdem: smallint("cond_ordem", { unsigned: true }),
  condOpcao: varchar("cond_opcao", { length: 100 }),
  escolha: varchar("escolha", { length: 100 }),
  pulado: boolean("pulado").notNull().default(false),
  concluidoEm: datetime("concluido_em", { mode: "date", fsp: 3 }),
  concluidoPor: fk("concluido_por"),
});

export const processoAnexos = mysqlTable("processo_anexos", {
  id: id(),
  processoId: fk("processo_id").notNull(),
  passoId: fk("passo_id"),
  processoDocId: fk("processo_doc_id"),
  arquivoPath: varchar("arquivo_path", { length: 255 }).notNull(),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 100 }).notNull(),
  tamanhoBytes: int("tamanho_bytes", { unsigned: true }).notNull(),
  enviadoPor: fk("enviado_por"),
  createdAt: criadoEm(),
});

export const processoEventos = mysqlTable("processo_eventos", {
  id: id(),
  processoId: fk("processo_id").notNull(),
  passoId: fk("passo_id"),
  usuarioId: fk("usuario_id"),
  acao: mysqlEnum("acao", [
    "criado",
    "passo_concluido",
    "passo_reaberto",
    "passo_incluido",
    "passo_autorizado",
    "passo_responsavel",
    "comentario",
    "status",
    "gestor",
    "anexo_incluido",
    "anexo_excluido",
    "email_enviado",
    "email_falhou",
    "decisao",
    "docs_pedidos",
    "doc_recebido",
    "email_cliente",
  ]).notNull(),
  detalhe: json("detalhe"),
  createdAt: criadoEm(),
});

// ---------- Solicitações e portal do cliente ----------

export const portalSessoes = mysqlTable("portal_sessoes", {
  tokenHash: char("token_hash", { length: 64 }).primaryKey(),
  contatoId: fk("contato_id").notNull(),
  expiraEm: datetime("expira_em", { mode: "date", fsp: 3 }).notNull(),
  createdAt: criadoEm(),
});

export const respostasPadrao = mysqlTable("respostas_padrao", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  titulo: varchar("titulo", { length: 120 }).notNull(),
  texto: text("texto").notNull(),
  createdAt: criadoEm(),
});

export const statusSolicitacao = ["aberta", "em_andamento", "aguardando_cliente", "finalizada"] as const;

export const solicitacoes = mysqlTable("solicitacoes", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id"),
  departamentoId: fk("departamento_id"),
  responsavelId: fk("responsavel_id"),
  assunto: varchar("assunto", { length: 200 }).notNull(),
  origem: mysqlEnum("origem", ["interna", "cliente"]).notNull().default("interna"),
  status: mysqlEnum("status", statusSolicitacao).notNull().default("aberta"),
  prazo: date("prazo", { mode: "string" }),
  abertaPorUsuario: fk("aberta_por_usuario"),
  abertaPorContato: fk("aberta_por_contato"),
  processoId: fk("processo_id"),
  formularioId: fk("formulario_id"),
  respostas: json("respostas"),
  naoLidaEscritorio: boolean("nao_lida_escritorio").notNull().default(false),
  naoLidaCliente: boolean("nao_lida_cliente").notNull().default(false),
  finalizadaEm: datetime("finalizada_em", { mode: "date", fsp: 3 }),
  avaliacao: tinyint("avaliacao", { unsigned: true }),
  avaliacaoComentario: varchar("avaliacao_comentario", { length: 500 }),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const solicitacaoMensagens = mysqlTable("solicitacao_mensagens", {
  id: id(),
  solicitacaoId: fk("solicitacao_id").notNull(),
  usuarioId: fk("usuario_id"),
  contatoId: fk("contato_id"),
  tipo: mysqlEnum("tipo", ["mensagem", "nota_interna", "evento"]).notNull().default("mensagem"),
  texto: text("texto").notNull(),
  createdAt: criadoEm(),
});

export const solicitacaoAnexos = mysqlTable("solicitacao_anexos", {
  id: id(),
  solicitacaoId: fk("solicitacao_id").notNull(),
  mensagemId: fk("mensagem_id"),
  interno: boolean("interno").notNull().default(false),
  arquivoPath: varchar("arquivo_path", { length: 255 }).notNull(),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 100 }).notNull(),
  tamanhoBytes: int("tamanho_bytes", { unsigned: true }).notNull(),
  createdAt: criadoEm(),
});

// ---------- AC Docs (cobrança de documentos) ----------

export const docMatrizes = mysqlTable("doc_matrizes", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 150 }).notNull(),
  departamentoId: fk("departamento_id"),
  frequencia: mysqlEnum("frequencia", ["mensal", "unica"]).notNull().default("mensal"),
  diaVencimento: tinyint("dia_vencimento", { unsigned: true }).notNull().default(10),
  lembrarDiasAntes: tinyint("lembrar_dias_antes", { unsigned: true }).notNull().default(3),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const docMatrizItens = mysqlTable("doc_matriz_itens", {
  id: id(),
  matrizId: fk("matriz_id").notNull(),
  ordem: smallint("ordem", { unsigned: true }).notNull(),
  nome: varchar("nome", { length: 150 }).notNull(),
  descricao: varchar("descricao", { length: 500 }),
  ativo: boolean("ativo").notNull().default(true),
});

export const docMatrizEmpresas = mysqlTable(
  "doc_matriz_empresas",
  { matrizId: fk("matriz_id").notNull(), empresaId: fk("empresa_id").notNull() },
  (t) => [primaryKey({ columns: [t.matrizId, t.empresaId] })],
);

export const statusCobranca = ["pendente", "recebido", "validado", "recusado", "dispensado"] as const;

export const docCobrancas = mysqlTable("doc_cobrancas", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  matrizId: fk("matriz_id"),
  itemId: fk("item_id"),
  nome: varchar("nome", { length: 150 }).notNull(),
  competencia: date("competencia", { mode: "string" }).notNull(),
  vencimento: date("vencimento", { mode: "string" }).notNull(),
  status: mysqlEnum("status", statusCobranca).notNull().default("pendente"),
  motivo: varchar("motivo", { length: 500 }),
  recebidoEm: datetime("recebido_em", { mode: "date", fsp: 3 }),
  analisadoEm: datetime("analisado_em", { mode: "date", fsp: 3 }),
  analisadoPor: fk("analisado_por"),
  lembreteEm: datetime("lembrete_em", { mode: "date", fsp: 3 }),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const docCobrancaArquivos = mysqlTable("doc_cobranca_arquivos", {
  id: id(),
  cobrancaId: fk("cobranca_id").notNull(),
  arquivoPath: varchar("arquivo_path", { length: 255 }).notNull(),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 100 }).notNull(),
  tamanhoBytes: int("tamanho_bytes", { unsigned: true }).notNull(),
  contatoId: fk("contato_id"),
  usuarioId: fk("usuario_id"),
  createdAt: criadoEm(),
});

export const docLinks = mysqlTable("doc_links", {
  tokenHash: char("token_hash", { length: 64 }).primaryKey(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  expiraEm: datetime("expira_em", { mode: "date", fsp: 3 }).notNull(),
  criadoPor: fk("criado_por"),
  createdAt: criadoEm(),
});

export const departamentoGestores = mysqlTable(
  "departamento_gestores",
  { departamentoId: fk("departamento_id").notNull(), usuarioId: fk("usuario_id").notNull() },
  (t) => [primaryKey({ columns: [t.departamentoId, t.usuarioId] })],
);

// ---------- Portal: comunicados e calendário ----------

export const comunicados = mysqlTable("comunicados", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  titulo: varchar("titulo", { length: 200 }).notNull(),
  texto: text("texto").notNull(),
  destino: mysqlEnum("destino", ["todas", "selecionadas"]).notNull().default("todas"),
  fixado: boolean("fixado").notNull().default(false),
  publicarEm: date("publicar_em", { mode: "string" }).notNull(),
  expiraEm: date("expira_em", { mode: "string" }),
  criadoPor: fk("criado_por"),
  createdAt: criadoEm(),
});

export const comunicadoEmpresas = mysqlTable(
  "comunicado_empresas",
  { comunicadoId: fk("comunicado_id").notNull(), empresaId: fk("empresa_id").notNull() },
  (x) => [primaryKey({ columns: [x.comunicadoId, x.empresaId] })],
);

export const comunicadoLeituras = mysqlTable(
  "comunicado_leituras",
  {
    comunicadoId: fk("comunicado_id").notNull(),
    contatoId: fk("contato_id").notNull(),
    lidoEm: datetime("lido_em", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (x) => [primaryKey({ columns: [x.comunicadoId, x.contatoId] })],
);

export const calendarioEventos = mysqlTable("calendario_eventos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id"),
  data: date("data", { mode: "string" }).notNull(),
  titulo: varchar("titulo", { length: 200 }).notNull(),
  descricao: text("descricao"),
  criadoPor: fk("criado_por"),
  createdAt: criadoEm(),
});

// ---------- Certificados digitais ----------

export const tiposCertificado = ["e-CNPJ A1", "e-CNPJ A3", "e-CPF A1", "e-CPF A3", "NF-e", "Outro"] as const;

export const certificados = mysqlTable("certificados", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id"),
  titular: varchar("titular", { length: 200 }).notNull(),
  documento: varchar("documento", { length: 20 }),
  tipo: mysqlEnum("tipo", tiposCertificado).notNull().default("e-CNPJ A1"),
  emissora: varchar("emissora", { length: 120 }),
  numeroSerie: varchar("numero_serie", { length: 80 }),
  validoDe: date("valido_de", { mode: "string" }),
  validoAte: date("valido_ate", { mode: "string" }).notNull(),
  responsavelId: fk("responsavel_id"),
  avisarCliente: boolean("avisar_cliente").notNull().default(true),
  ultimoAvisoEm: date("ultimo_aviso_em", { mode: "string" }),
  ultimoAvisoDias: smallint("ultimo_aviso_dias"),
  renovado: boolean("renovado").notNull().default(false),
  observacoes: text("observacoes"),
  arquivoCifrado: mediumtext("arquivo_cifrado"),
  arquivoNome: varchar("arquivo_nome", { length: 200 }),
  arquivoTipo: mysqlEnum("arquivo_tipo", ["pfx", "cer"]),
  senhaCifrada: text("senha_cifrada"),
  createdAt: criadoEm(),
  updatedAt: atualizadoEm(),
});

export const acoesCertAcesso = ["enviou_arquivo", "baixou_arquivo", "viu_senha", "removeu_arquivo"] as const;
export const certificadoAcessos = mysqlTable("certificado_acessos", {
  id: id(),
  certificadoId: fk("certificado_id").notNull(),
  usuarioId: fk("usuario_id").notNull(),
  acao: mysqlEnum("acao", acoesCertAcesso).notNull(),
  ip: varchar("ip", { length: 45 }),
  createdAt: criadoEm(),
});

// ---------- WhatsApp ----------

export const whatsappEnvios = mysqlTable("whatsapp_envios", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  demandaId: fk("demanda_id"),
  tipo: varchar("tipo", { length: 40 }),
  contatoId: fk("contato_id"),
  telefone: varchar("telefone", { length: 20 }).notNull(),
  status: mysqlEnum("status", ["enviado", "falhou"]).notNull(),
  mensagemId: varchar("mensagem_id", { length: 120 }),
  erro: varchar("erro", { length: 500 }),
  enviadoPor: fk("enviado_por"),
  createdAt: criadoEm(),
});

export const whatsappConta = mysqlTable("whatsapp_conta", {
  escritorioId: fk("escritorio_id").primaryKey(),
  tokenCifrado: text("token_cifrado").notNull(),
  tokenFinal: char("token_final", { length: 4 }).notNull(),
  phoneNumberId: varchar("phone_number_id", { length: 40 }).notNull(),
  businessAccountId: varchar("business_account_id", { length: 40 }),
  apiVersao: varchar("api_versao", { length: 10 }).notNull().default("v21.0"),
  atualizadoPor: fk("atualizado_por"),
  updatedAt: atualizadoEm(),
  testadoEm: datetime("testado_em", { mode: "date", fsp: 3 }),
  numeroExibicao: varchar("numero_exibicao", { length: 40 }),
});

/** Integração com Microsoft 365: aplicativo do Azure (Entra ID) usado no login da equipe. */
export const microsoft365 = mysqlTable("microsoft365", {
  escritorioId: fk("escritorio_id").primaryKey(),
  tenantId: varchar("tenant_id", { length: 64 }).notNull(),
  clientId: varchar("client_id", { length: 64 }).notNull(),
  segredoCifrado: varchar("segredo_cifrado", { length: 600 }).notNull(),
  segredoFinal: varchar("segredo_final", { length: 4 }).notNull(),
  segredoVence: date("segredo_vence", { mode: "string" }),
  modo: mysqlEnum("modo", ["desligado", "cadastrados", "automatico"]).notNull().default("desligado"),
  testadoEm: datetime("testado_em", { mode: "date", fsp: 3 }),
  atualizadoPor: fk("atualizado_por"),
  updatedAt: atualizadoEm(),
});

export const whatsappModelos = mysqlTable(
  "whatsapp_modelos",
  {
    escritorioId: fk("escritorio_id").notNull(),
    tipo: varchar("tipo", { length: 40 }).notNull(),
    template: varchar("template", { length: 100 }).notNull(),
    idioma: varchar("idioma", { length: 10 }).notNull().default("pt_BR"),
    formato: mysqlEnum("formato", ["posicional", "nomeado"]).notNull().default("posicional"),
    variaveis: varchar("variaveis", { length: 255 }),
    ativo: boolean("ativo").notNull().default(false),
    verificadoEm: datetime("verificado_em", { mode: "date", fsp: 3 }),
    updatedAt: atualizadoEm(),
  },
  (x) => [primaryKey({ columns: [x.escritorioId, x.tipo] })],
);

// ---------- API com token ----------

export const apiTokens = mysqlTable("api_tokens", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 100 }).notNull(),
  prefixo: char("prefixo", { length: 8 }).notNull(),
  tokenHash: char("token_hash", { length: 64 }).notNull(),
  escopo: mysqlEnum("escopo", ["leitura", "escrita"]).notNull().default("leitura"),
  criadoPor: fk("criado_por"),
  ultimoUso: datetime("ultimo_uso", { mode: "date", fsp: 3 }),
  usos: int("usos", { unsigned: true }).notNull().default(0),
  revogadoEm: datetime("revogado_em", { mode: "date", fsp: 3 }),
  createdAt: criadoEm(),
});

// ---------- Leitor de guias em PDF ----------

export const leiturasGuia = mysqlTable("leituras_guia", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  arquivoPath: varchar("arquivo_path", { length: 255 }).notNull(),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  tamanhoBytes: int("tamanho_bytes", { unsigned: true }).notNull(),
  tipoGuia: varchar("tipo_guia", { length: 40 }),
  cnpj: varchar("cnpj", { length: 14 }),
  valorCentavos: bigint("valor_centavos", { mode: "number" }),
  vencimento: date("vencimento", { mode: "string" }),
  competencia: date("competencia", { mode: "string" }),
  codigoBarras: varchar("codigo_barras", { length: 60 }),
  empresaId: fk("empresa_id"),
  demandaId: fk("demanda_id"),
  status: mysqlEnum("status", ["pendente", "baixada", "descartada"]).notNull().default("pendente"),
  origem: mysqlEnum("origem", ["manual", "robo"]).notNull().default("manual"),
  observacao: varchar("observacao", { length: 300 }),
  enviadoPor: fk("enviado_por"),
  createdAt: criadoEm(),
});

// ---------- 009: funcionalidades restantes ----------

export const usuarioRestricoes = mysqlTable(
  "usuario_restricoes",
  { usuarioId: fk("usuario_id").notNull(), tipo: mysqlEnum("tipo", ["departamento", "grupo", "tag"]).notNull(), valor: varchar("valor", { length: 80 }).notNull() },
  (x) => [primaryKey({ columns: [x.usuarioId, x.tipo, x.valor] })],
);

export const acoesLogUsuario = ["login", "login_falhou", "fora_do_horario", "codigo_2fa_falhou", "2fa_ativado", "2fa_desativado", "senha_alterada", "permissoes_copiadas"] as const;

export const usuarioLogs = mysqlTable("usuario_logs", {
  id: id(),
  escritorioId: fk("escritorio_id"),
  usuarioId: fk("usuario_id"),
  login: varchar("login", { length: 190 }).notNull(),
  acao: mysqlEnum("acao", acoesLogUsuario).notNull(),
  ip: varchar("ip", { length: 45 }),
  detalhe: varchar("detalhe", { length: 300 }),
  createdAt: criadoEm(),
});

export const obrigacaoGrupos = mysqlTable("obrigacao_grupos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 80 }).notNull(),
});

// 020: grupos de empresas válidos (a empresa guarda o nome em empresas.grupo)
export const empresaGrupos = mysqlTable("empresa_grupos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 80 }).notNull(),
});

export const emailBloqueados = mysqlTable("email_bloqueados", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  email: varchar("email", { length: 190 }).notNull(),
  motivo: varchar("motivo", { length: 200 }),
  createdAt: criadoEm(),
});

export const empresaEventos = mysqlTable("empresa_eventos", {
  id: id(),
  empresaId: fk("empresa_id").notNull(),
  usuarioId: fk("usuario_id"),
  acao: mysqlEnum("acao", ["criada", "alterada", "obrigacoes", "responsaveis", "inativada", "reativada", "contato_incluido", "contato_removido", "tags"]).notNull(),
  detalhe: json("detalhe"),
  createdAt: criadoEm(),
});

export const filtrosSalvos = mysqlTable("filtros_salvos", {
  id: id(),
  usuarioId: fk("usuario_id").notNull(),
  tela: varchar("tela", { length: 40 }).notNull(),
  nome: varchar("nome", { length: 80 }).notNull(),
  consulta: varchar("consulta", { length: 2000 }).notNull(),
  noPainel: boolean("no_painel").notNull().default(false),
  createdAt: criadoEm(),
});

export const processoDocs = mysqlTable("processo_docs", {
  id: id(),
  processoId: fk("processo_id").notNull(),
  nome: varchar("nome", { length: 200 }).notNull(),
  status: mysqlEnum("status", ["pendente", "recebido", "dispensado"]).notNull().default("pendente"),
  recebidoEm: datetime("recebido_em", { mode: "date", fsp: 3 }),
  createdAt: criadoEm(),
});

export const solicitacaoSilenciadas = mysqlTable(
  "solicitacao_silenciadas",
  { solicitacaoId: fk("solicitacao_id").notNull(), usuarioId: fk("usuario_id").notNull() },
  (x) => [primaryKey({ columns: [x.solicitacaoId, x.usuarioId] })],
);

export interface CampoFormulario { rotulo: string; tipo: "texto" | "texto_longo" | "numero" | "data" | "opcoes" | "sim_nao"; obrigatorio: boolean; opcoes?: string[] }

export const solicitacaoFormularios = mysqlTable("solicitacao_formularios", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  nome: varchar("nome", { length: 120 }).notNull(),
  descricao: varchar("descricao", { length: 500 }),
  departamentoId: fk("departamento_id"),
  campos: json("campos").$type<CampoFormulario[]>().notNull(),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: criadoEm(),
});

export const npsRespostas = mysqlTable("nps_respostas", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  contatoId: fk("contato_id"),
  nota: tinyint("nota", { unsigned: true }).notNull(),
  comentario: varchar("comentario", { length: 1000 }),
  createdAt: criadoEm(),
});

// ---------- 010: e-Contínuo ----------

export interface RegrasTemplateDb { todas: string[]; alguma: string[]; nenhuma: string[]; cabecalho?: string[]; cnpjEmissor?: string[]; minimo?: number }

export const roboTemplates = mysqlTable("robo_templates", {
  id: id(),
  escritorioId: fk("escritorio_id"),
  categoria: varchar("categoria", { length: 40 }).notNull(),
  descricao: varchar("descricao", { length: 160 }).notNull(),
  mininome: varchar("mininome", { length: 60 }).notNull(),
  prioridade: int("prioridade").notNull().default(10),
  regras: json("regras").$type<RegrasTemplateDb>().notNull(),
  ativo: boolean("ativo").notNull().default(true),
  createdAt: criadoEm(),
});

export const aoReenviar = ["ignora", "reprocessa_mantem", "reprocessa_substitui"] as const;

export const roboTemplateConfig = mysqlTable(
  "robo_template_config",
  {
    escritorioId: fk("escritorio_id").notNull(),
    templateId: fk("template_id").notNull(),
    copiaLocal: boolean("copia_local").notNull().default(true),
    enviaEmail: boolean("envia_email").notNull().default(false),
    mininome: varchar("mininome", { length: 60 }),
    caminhoLocal: varchar("caminho_local", { length: 255 }),
    aoReenviar: mysqlEnum("ao_reenviar", aoReenviar).notNull().default("ignora"),
    semDemanda: mysqlEnum("sem_demanda", ["ignora", "cria"]).notNull().default("ignora"),
    anteciparVencimento: boolean("antecipar_vencimento").notNull().default(false),
    mensagemAntecipado: varchar("mensagem_antecipado", { length: 255 }),
    clienteModo: mysqlEnum("cliente_modo", ["automatico", "rotulo", "codigo"]).notNull().default("automatico"),
    clienteRotulo: varchar("cliente_rotulo", { length: 120 }),
    ignorarDocs: varchar("ignorar_docs", { length: 600 }),
    conferirSempre: boolean("conferir_sempre").notNull().default(false),
    regrasProprias: json("regras_proprias").$type<RegrasTemplateDb>(),
    prioridadePropria: int("prioridade_propria"),
    inativo: boolean("inativo").notNull().default(false),
    updatedAt: atualizadoEm(),
  },
  (x) => [primaryKey({ columns: [x.escritorioId, x.templateId] })],
);

export const roboTemplateObrigacoes = mysqlTable(
  "robo_template_obrigacoes",
  { escritorioId: fk("escritorio_id").notNull(), templateId: fk("template_id").notNull(), obrigacaoId: fk("obrigacao_id").notNull() },
  (x) => [primaryKey({ columns: [x.escritorioId, x.templateId, x.obrigacaoId] })],
);

export const empresaCodigosDocumento = mysqlTable("empresa_codigos_documento", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  empresaId: fk("empresa_id").notNull(),
  codigo: varchar("codigo", { length: 40 }).notNull(),
  descricao: varchar("descricao", { length: 120 }),
  createdAt: criadoEm(),
});

export const statusRoboDoc = ["processado", "ignorado", "sem_template", "sem_empresa", "sem_obrigacao", "sem_demanda", "conferir", "erro"] as const;

export const roboDocumentos = mysqlTable("robo_documentos", {
  id: id(),
  escritorioId: fk("escritorio_id").notNull(),
  agente: varchar("agente", { length: 80 }),
  nomeOriginal: varchar("nome_original", { length: 255 }).notNull(),
  hash: char("hash", { length: 64 }).notNull(),
  templateId: fk("template_id"),
  empresaId: fk("empresa_id"),
  obrigacaoId: fk("obrigacao_id"),
  demandaId: fk("demanda_id"),
  leituraId: fk("leitura_id"),
  competencia: date("competencia", { mode: "string" }),
  vencimento: date("vencimento", { mode: "string" }),
  status: mysqlEnum("status", statusRoboDoc).notNull(),
  mensagem: varchar("mensagem", { length: 300 }),
  caminhoLocal: varchar("caminho_local", { length: 400 }),
  createdAt: criadoEm(),
});

// Rotinas agendadas (cron): uma linha por execução
export const statusRotina = ["rodando", "ok", "erro", "pulada", "pausada"] as const;

export const rotinasExecucoes = mysqlTable("rotinas_execucoes", {
  id: id(),
  rotina: varchar("rotina", { length: 40 }).notNull(),
  status: mysqlEnum("status", statusRotina).notNull(),
  inicio: datetime("inicio", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  fim: datetime("fim", { mode: "date", fsp: 3 }),
  resumo: varchar("resumo", { length: 1000 }),
  erro: text("erro"),
  host: varchar("host", { length: 80 }),
});

export const rotinasPedidos = mysqlTable("rotinas_pedidos", {
  id: id(),
  rotina: varchar("rotina", { length: 40 }).notNull(),
  pedidoPor: fk("pedido_por").notNull(),
  pedidoEm: datetime("pedido_em", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  status: mysqlEnum("status", ["pendente", "iniciado", "cancelado"]).notNull().default("pendente"),
  iniciadoEm: datetime("iniciado_em", { mode: "date", fsp: 3 }),
  execucaoId: fk("execucao_id"),
});

export const rotinasPausas = mysqlTable("rotinas_pausas", {
  rotina: varchar("rotina", { length: 40 }).primaryKey(),
  pausadaPor: fk("pausada_por").notNull(),
  pausadaEm: datetime("pausada_em", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  ate: datetime("ate", { mode: "date", fsp: 3 }).notNull(),
  motivo: varchar("motivo", { length: 255 }).notNull(),
});

export const rotinasAlertas = mysqlTable("rotinas_alertas", {
  rotina: varchar("rotina", { length: 40 }).primaryKey(),
  atrasadaDesde: datetime("atrasada_desde", { mode: "date", fsp: 3 }).notNull(),
});

export const rotinasConfig = mysqlTable("rotinas_config", {
  id: tinyint("id", { unsigned: true }).primaryKey(),
  alertaEmails: varchar("alerta_emails", { length: 500 }),
  alertaErro: boolean("alerta_erro").notNull().default(true),
  alertaAtraso: boolean("alerta_atraso").notNull().default(true),
  vigiaDesde: datetime("vigia_desde", { mode: "date", fsp: 3 }),
  vigiaEm: datetime("vigia_em", { mode: "date", fsp: 3 }),
});
