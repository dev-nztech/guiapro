/**
 * Importação de obrigações por planilha: lógica pura (cabeçalho, conversão e validação de cada linha).
 * O acesso ao banco fica em app/(app)/obrigacoes/importar/actions.ts.
 */
import type { RegraMes } from "./prazos";
import { lerSimNao, normalizarCabecalho } from "./importar-empresas";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** Cabeçalho da planilha modelo (mesma ordem da exportação do Acessórias). */
export const COLUNAS_MODELO_OBRIGACOES = [
  "Nome da Obrigação", "Mininome", "Departamento e Responsável",
  ...MESES.map((m) => `Entrega ${m}`),
  "Lembrar responsável quantos dias antes?", "Tipo do dias antes", "Prazos fixos em dias não-úteis", "Sábado é útil?",
  "Competência", "Exigir Robô?", "Passível de multa?", "Alerta guia não lida?", "Ativa?",
] as const;

const ALIASES = {
  nome: ["nome_da_obrigacao", "nome", "obrigacao"],
  mininome: ["mininome", "nome_curto"],
  departamento: ["departamento_e_responsavel", "departamento"],
  lembrar: ["lembrar_responsavel_quantos_dias_antes", "lembrar_dias_antes", "dias_antes"],
  tipoDias: ["tipo_do_dias_antes", "tipo_dos_dias_antes", "tipo_dias_antes"],
  diaNaoUtil: ["prazos_fixos_em_dias_nao_uteis", "dia_nao_util"],
  sabado: ["sabado_e_util", "sabado_util"],
  competencia: ["competencia"],
  robo: ["exigir_robo"],
  multa: ["passivel_de_multa", "multa"],
  alerta: ["alerta_guia_nao_lida"],
  ativa: ["ativa", "ativo"],
  tipo: ["tipo"],
  tempo: ["tempo_previsto", "tempo_previsto_min"],
  comentario: ["comentario_padrao", "instrucoes", "comentarios"],
} as const;

export type CampoObrigacao = keyof typeof ALIASES;

export function mapearCabecalhoObrigacoes(cab: string[]): { ix: Record<CampoObrigacao, number>; meses: number[] } {
  const norm = cab.map(normalizarCabecalho);
  const usadas = new Set<number>();
  const ix = {} as Record<CampoObrigacao, number>;
  for (const campo of Object.keys(ALIASES) as CampoObrigacao[]) {
    const i = norm.findIndex((c, k) => !usadas.has(k) && (ALIASES[campo] as readonly string[]).includes(c));
    ix[campo] = i;
    if (i >= 0) usadas.add(i);
  }
  // "Entrega Janeiro" ... "Entrega Dezembro" (ou só "Janeiro")
  const meses = MESES.map((m) => {
    const n = normalizarCabecalho(m);
    return norm.findIndex((c) => c === `entrega_${n}` || c === n || c === `prazo_${n}`);
  });
  return { ix, meses };
}

/**
 * Prazo de um mês, como o Acessórias escreve: "Não tem", "5º dia útil", "Último dia útil", "Todo dia 20", "Dia 20", "20".
 * Vazio = sem entrega; não reconhecido = undefined.
 */
export function lerPrazoMes(txt: string): RegraMes | undefined {
  const s = normalizarCabecalho(txt);
  if (!s || ["nao_tem", "nao", "sem_entrega", "nenhum", "n_a", "na", "0"].includes(s) || s.startsWith("nao_tem")) return { tipo: "nao_tem", dia: null };
  if (/^ultimo(_dia)?(_util)?$/.test(s) || s === "ultimo_du") return { tipo: "ultimo_dia_util", dia: null };
  let m = s.match(/^(\d{1,2})_?(o|a)?_?(dia_)?(util|uteis|du)$/);
  if (m) {
    const dia = Number(m[1]);
    return dia >= 1 && dia <= 20 ? { tipo: "dia_util", dia } : undefined;
  }
  m = s.match(/^(todo_)?(dia_)?(\d{1,2})(_de_cada_mes)?$/);
  if (m) {
    const dia = Number(m[3]);
    return dia >= 1 && dia <= 31 ? { tipo: "dia_fixo", dia } : undefined;
  }
  return undefined;
}

/** mesmos valores de competenciaRefValores (db/schema) */
type Competencia = "mes_anterior" | "2_meses_antes" | "3_meses_antes" | "ano_anterior" | "ano_atual" | "mes_atual" | "mes_seguinte";

/** "Mês anterior", "2 meses antes", "Ano corrente", "Mesmo mês"... */
export function lerCompetencia(txt: string): Competencia | null | undefined {
  const s = normalizarCabecalho(txt);
  if (!s) return null;
  if (/(^|_)(2|dois)_mes(es)?/.test(s)) return "2_meses_antes";
  if (/(^|_)(3|tres)_mes(es)?/.test(s)) return "3_meses_antes";
  if (s.includes("ano_anterior") || s.includes("ano_passado")) return "ano_anterior";
  if (/ano_(atual|corrente|vigente)|mesmo_ano/.test(s)) return "ano_atual";
  if (/mes_(seguinte|posterior|subsequente)|proximo_mes/.test(s)) return "mes_seguinte";
  if (/mes_(atual|corrente|vigente)|mesmo_mes/.test(s)) return "mes_atual";
  if (/mes_anterior|mes_passado/.test(s)) return "mes_anterior";
  return undefined;
}

/** "Antecipar", "Postergar"/"Adiar"/"Prorrogar", "Manter". */
export function lerDiaNaoUtil(txt: string): "antecipar" | "postergar" | "manter" | null | undefined {
  const s = normalizarCabecalho(txt);
  if (!s) return null;
  if (s.includes("antecip") || s.includes("anterior")) return "antecipar";
  if (/poster|adia|prorrog|proximo|seguinte|depois/.test(s)) return "postergar";
  if (s.includes("mant") || s.includes("mesm")) return "manter";
  return undefined;
}

/** Departamento: o texto inteiro ou a parte antes de " - ", "(", "/" ("Fiscal - Fulano" → "Fiscal"). */
export function partesDepartamento(txt: string): { completo: string; departamento: string } {
  const completo = txt.trim();
  const departamento = completo.split(/\s+[-–—/]\s+|\s*\(|\s*\//)[0].trim();
  return { completo, departamento: departamento || completo };
}

export interface ObrigacaoLida {
  nome: string;
  mininome: string;
  departamento: string;
  tipo: "obrigacao" | "tarefa_agendada";
  tempoPrevistoMin: number;
  lembrarDiasAntes: number;
  tipoDiasAntes: "uteis" | "corridos";
  diaNaoUtil: "antecipar" | "postergar" | "manter";
  sabadoUtil: boolean;
  competenciaRef: Competencia;
  exigirRobo: boolean;
  passivelMulta: boolean;
  alertaGuiaNaoLida: boolean;
  ativa: boolean;
  comentarioPadrao: string | null;
  prazos: RegraMes[];
}

export type ResultadoObrigacao = { ok: true; obrigacao: ObrigacaoLida; avisos: string[] } | { ok: false; erro: string } | { ok: "pular" };

/** Converte uma linha da planilha. Avisos não impedem a importação; erro impede; "pular" = linha de rodapé/vazia. */
export function lerLinhaObrigacao(l: string[], ix: Record<CampoObrigacao, number>, meses: number[]): ResultadoObrigacao {
  const v = (c: CampoObrigacao) => (ix[c] >= 0 ? (l[ix[c]] ?? "").trim() : "");
  const avisos: string[] = [];
  let nome = v("nome");
  // linha vazia ou rodapé da exportação do Acessórias ("Obrigações listadas: 90")
  if (!l.some((x) => (x ?? "").trim()) || normalizarCabecalho(nome).startsWith("obrigacoes_listadas")) return { ok: "pular" };
  if (nome.length < 2) return { ok: false, erro: "sem nome da obrigação" };
  if (nome.length > 150) {
    avisos.push("nome cortado em 150 caracteres");
    nome = nome.slice(0, 150);
  }
  const departamento = v("departamento");
  if (!departamento) return { ok: false, erro: `"${nome}" sem departamento` };

  let mininome = v("mininome");
  if (!mininome) {
    mininome = nome.slice(0, 30);
    avisos.push("sem mininome: usado o começo do nome");
  } else if (mininome.length > 30) {
    avisos.push("mininome cortado em 30 caracteres");
    mininome = mininome.slice(0, 30);
  }

  const prazos: RegraMes[] = meses.map((i, m) => {
    const txt = i >= 0 ? (l[i] ?? "").trim() : "";
    const r = lerPrazoMes(txt);
    if (r) return r;
    avisos.push(`prazo de ${MESES[m]} "${txt}" não reconhecido: ficou sem entrega`);
    return { tipo: "nao_tem", dia: null };
  });
  if (meses.every((i) => i < 0)) avisos.push("planilha sem as colunas de entrega por mês: obrigação ficou sem prazos");

  const lembrarTxt = v("lembrar");
  const lembrarNum = lembrarTxt.match(/\d+/);
  let lembrarDiasAntes = lembrarNum ? Number(lembrarNum[0]) : 0;
  if (lembrarTxt && !lembrarNum) avisos.push(`"dias antes" "${lembrarTxt}" não reconhecido: ficou 0`);
  if (lembrarDiasAntes > 180) {
    avisos.push("lembrar mais de 180 dias antes: ficou 180");
    lembrarDiasAntes = 180;
  }

  const tipoDiasTxt = normalizarCabecalho(v("tipoDias"));
  const tipoDiasAntes = tipoDiasTxt.includes("corrid") ? "corridos" : "uteis";
  if (tipoDiasTxt && !tipoDiasTxt.includes("corrid") && !/uti|ute/.test(tipoDiasTxt)) avisos.push(`tipo dos dias antes "${v("tipoDias")}" não reconhecido: ficou dias úteis`);

  const dnu = lerDiaNaoUtil(v("diaNaoUtil"));
  if (dnu === undefined) avisos.push(`prazo fixo em dia não útil "${v("diaNaoUtil")}" não reconhecido: ficou antecipar`);

  const comp = lerCompetencia(v("competencia"));
  if (comp === undefined) avisos.push(`competência "${v("competencia")}" não reconhecida: ficou mês anterior`);

  const simNao = (c: CampoObrigacao, padrao: boolean, rotulo: string) => {
    const r = lerSimNao(v(c));
    if (r === undefined) avisos.push(`"${rotulo}" com valor "${v(c)}" não reconhecido: ficou ${padrao ? "Sim" : "Não"}`);
    return r ?? padrao;
  };

  const tipoTxt = normalizarCabecalho(v("tipo"));
  const tempo = Number(v("tempo").replace(/\D/g, "")) || 0;
  const comentario = v("comentario").slice(0, 5000);

  return {
    ok: true,
    avisos,
    obrigacao: {
      nome,
      mininome,
      departamento,
      tipo: tipoTxt.includes("tarefa") ? "tarefa_agendada" : "obrigacao",
      tempoPrevistoMin: Math.min(tempo, 5000),
      lembrarDiasAntes,
      tipoDiasAntes,
      diaNaoUtil: dnu ?? "antecipar",
      sabadoUtil: simNao("sabado", false, "Sábado é útil?"),
      competenciaRef: comp ?? "mes_anterior",
      exigirRobo: simNao("robo", false, "Exigir Robô?"),
      passivelMulta: simNao("multa", false, "Passível de multa?"),
      alertaGuiaNaoLida: simNao("alerta", true, "Alerta guia não lida?"),
      ativa: simNao("ativa", true, "Ativa?"),
      comentarioPadrao: comentario || null,
      prazos,
    },
  };
}
