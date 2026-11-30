"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { AcaoAlinhada, Field, Input, Select, Textarea, inputClasses } from "@/components/ui/field";
import { aprenderComPdf, salvarCodigoCliente, salvarConfigTemplate, salvarTemplate, testarDocumento, type Estado, type ResultadoAprender } from "./actions";

function Msg({ e }: { e: Estado }) {
  if (!e?.msg) return null;
  return <span role={e.ok ? "status" : "alert"} className={`text-sm ${e.ok ? "text-success" : "text-danger"}`}>{e.msg}</span>;
}

const Chip = ({ children, tom = "" }: { children: React.ReactNode; tom?: string }) => <span className={`inline-block rounded-pill bg-surface-alt px-2 py-0.5 font-mono text-xs ${tom}`}>{children}</span>;
const fmtDoc = (d: string) => (d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"));

export interface ConfigInicial {
  copiaLocal: boolean;
  enviaEmail: boolean;
  mininome: string;
  caminhoLocal: string;
  aoReenviar: string;
  semDemanda: string;
  anteciparVencimento: boolean;
  mensagemAntecipado: string;
  obrigacoes: number[];
  clienteModo: string;
  clienteRotulo: string;
  ignorarDocs: string;
  conferirSempre: boolean;
}

export function ConfigTemplateForm({ templateId, mininomePadrao, inicial, obrigacoes, emissores }: { templateId: number; mininomePadrao: string; inicial: ConfigInicial; obrigacoes: { id: number; nome: string }[]; emissores: string[] }) {
  const [estado, acao, pend] = useActionState(salvarConfigTemplate, null);
  const [sel, setSel] = useState<number[]>(inicial.obrigacoes);
  const [modo, setModo] = useState(inicial.clienteModo);
  const nome = (id: number) => obrigacoes.find((o) => o.id === id)?.nome ?? `#${id}`;
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="templateId" value={templateId} />
      {sel.map((id) => <input key={id} type="hidden" name="obrigacoes" value={id} />)}
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Faz cópia local?" htmlFor="copiaLocal"><Select id="copiaLocal" name="copiaLocal" defaultValue={inicial.copiaLocal ? "sim" : "nao"}><option value="sim">Sim</option><option value="nao">Não</option></Select></Field>
        <Field label="Envia e-mail ao cliente?" htmlFor="enviaEmail" dica="Usa o envio padrão das Configurações; se ele for 'não enviar', envia na hora."><Select id="enviaEmail" name="enviaEmail" defaultValue={inicial.enviaEmail ? "sim" : "nao"}><option value="nao">Não</option><option value="sim">Sim</option></Select></Field>
        <Field label="Mini-nome local" htmlFor="mininome"><Input id="mininome" name="mininome" defaultValue={inicial.mininome} placeholder={`Em branco = ${mininomePadrao}`} /></Field>
      </div>
      <Field label="Caminho local (pastas para salvar)" htmlFor="caminhoLocal" dica="Variáveis: [Empresa] [CNPJ] [DocDpto] [DocTipo] [DocCompAno] [DocCompMes] [DocNome]. Relativo à pasta de cópias do agente.">
        <Input id="caminhoLocal" name="caminhoLocal" defaultValue={inicial.caminhoLocal} placeholder="Em branco = [Empresa]/[DocDpto]/[DocTipo]/[DocCompAno]/[DocCompMes]/[DocNome]" />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Procedimento ao reenviar (demanda já entregue)" htmlFor="aoReenviar">
          <Select id="aoReenviar" name="aoReenviar" defaultValue={inicial.aoReenviar}>
            <option value="ignora">Ignora</option>
            <option value="reprocessa_mantem">Reprocessa e mantém arquivos anteriores</option>
            <option value="reprocessa_substitui">Reprocessa e substitui arquivos anteriores</option>
          </Select>
        </Field>
        <Field label="Caso não tenha demanda na competência" htmlFor="semDemanda">
          <Select id="semDemanda" name="semDemanda" defaultValue={inicial.semDemanda}><option value="ignora">Ignora (fica no Leitor de guias)</option><option value="cria">Criar entrega/demanda</option></Select>
        </Field>
        <Field label="Antecipar vencimento em dias não úteis?" htmlFor="antecipar"><Select id="antecipar" name="antecipar" defaultValue={inicial.anteciparVencimento ? "sim" : "nao"}><option value="nao">Não</option><option value="sim">Sim</option></Select></Field>
        <Field label="Mensagem de pagamento antecipado no e-mail" htmlFor="mensagemAntecipado"><Input id="mensagemAntecipado" name="mensagemAntecipado" defaultValue={inicial.mensagemAntecipado} placeholder="Em branco = 'Atenção! Pagamento precisa ser antecipado!'" /></Field>
      </div>

      <fieldset className="space-y-3 rounded-md border border-border p-4">
        <legend className="px-1 text-sm font-semibold">Como identificar o cliente</legend>
        <p className="text-xs text-text-muted">O robô só dá baixa e envia quando há <strong>exatamente um</strong> cliente possível e nenhum outro cliente cadastrado aparece no documento. Qualquer dúvida: o documento fica em &quot;Conferir&quot; no Leitor de guias e nada é enviado.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Forma de identificar" htmlFor="clienteModo">
            <Select id="clienteModo" name="clienteModo" value={modo} onChange={(e) => setModo(e.target.value)}>
              <option value="automatico">Automático: o único CNPJ/CPF de cliente no documento</option>
              <option value="rotulo">CNPJ/CPF logo depois de um rótulo</option>
              <option value="codigo">Código do cliente depois de um rótulo (instalação, RGI…)</option>
            </Select>
          </Field>
          {modo !== "automatico" && (
            <Field label={modo === "rotulo" ? "Rótulo antes do CNPJ/CPF do cliente" : "Rótulo antes do código"} htmlFor="clienteRotulo" dica={modo === "rotulo" ? 'Ex.: "CNPJ/CPF do tomador", "Contribuinte". O CNPJ/CPF precisa estar até 80 caracteres depois.' : 'Ex.: "Nº da instalação". Ligue os códigos aos clientes na aba Códigos de clientes.'}>
              <Input id="clienteRotulo" name="clienteRotulo" defaultValue={inicial.clienteRotulo} required />
            </Field>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="CNPJs/CPFs que nunca são o cliente" htmlFor="ignorarDocs" dica="O do próprio escritório, de um órgão ou de quem emite. Separe por vírgula.">
            <Textarea id="ignorarDocs" name="ignorarDocs" rows={2} defaultValue={inicial.ignorarDocs} />
          </Field>
          <Field label="Depois de identificar" htmlFor="conferirSempre">
            <Select id="conferirSempre" name="conferirSempre" defaultValue={inicial.conferirSempre ? "sim" : "nao"}>
              <option value="nao">Dar baixa e enviar quando a identificação for segura</option>
              <option value="sim">Sempre conferir antes (nunca envia sozinho)</option>
            </Select>
          </Field>
        </div>
        {emissores.length > 0 && <p className="text-xs text-text-muted">Também ignorados (CNPJ do emissor no template): {emissores.map(fmtDoc).join(", ")}</p>}
      </fieldset>

      <div className="space-y-2">
        <label htmlFor="addObrig" className="text-xs font-semibold">Obrigações correspondentes</label>
        <div className="flex min-h-10 flex-wrap gap-1 rounded-md border border-border-input p-2">
          {sel.length === 0 && <span className="text-sm text-danger">Indefinida/Sem uso</span>}
          {sel.map((id) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-pill bg-surface-alt px-2 py-0.5 text-xs">
              {nome(id)}
              <button type="button" aria-label={`Remover ${nome(id)}`} onClick={() => setSel(sel.filter((x) => x !== id))} className="text-text-muted hover:text-danger">×</button>
            </span>
          ))}
        </div>
        <select id="addObrig" value="" onChange={(e) => { const v = Number(e.target.value); if (v && !sel.includes(v)) setSel([...sel, v]); }} className={inputClasses}>
          <option value="">+ Adicionar obrigação…</option>
          {obrigacoes.filter((o) => !sel.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" carregando={pend}>Salvar</Button><Msg e={estado} /></div>
    </form>
  );
}

type RegrasForm = { todas: string[]; alguma: string[]; nenhuma: string[]; cabecalho: string[]; cnpjEmissor: string[]; minimo: number; assinatura: string[]; assinaturaMin: number; rotuloCompetencia: string | null; rotuloVencimento: string | null };
const juntar = (a: string, novos: string[]) => [...new Set([...a.split("\n").map((x) => x.trim()).filter(Boolean), ...novos])].join("\n");

/** Painel "Aprender com PDF": lê exemplos e preenche as regras do formulário. */
function AprenderComPdf({ id, aplicar, usarRotulo }: { id?: number; aplicar: (s: ResultadoAprender, emissores: string[]) => void; usarRotulo: (tipo: "competencia" | "vencimento", rotulo: string) => void }) {
  const [res, setRes] = useState<ResultadoAprender | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [pend, start] = useTransition();
  const [arquivos, setArquivos] = useState<File[]>([]);
  const ler = () => {
    if (!arquivos.length) { setRes({ erro: "Escolha pelo menos um PDF." }); return; }
    if (arquivos.length > 5) { setRes({ erro: "No máximo 5 PDFs por vez." }); return; }
    if (arquivos.reduce((n, f) => n + f.size, 0) > 30 * 1024 * 1024) { setRes({ erro: "Os PDFs somam mais de 30 MB: escolha menos arquivos." }); return; }
    const fd = new FormData();
    for (const f of arquivos) fd.append("amostras", f);
    if (id) fd.set("id", String(id));
    start(async () => {
      const r = await aprenderComPdf(fd);
      setRes(r);
      setMarcados((r.cnpjs ?? []).filter((c) => c.emTodos && !c.cliente).map((c) => c.cnpj));
    });
  };
  return (
    <div className="space-y-3 rounded-md border border-dashed border-border-input bg-surface-alt/40 p-4">
      <div>
        <p className="text-sm font-semibold">Aprender com PDF</p>
        <p className="text-xs text-text-muted">Suba de 1 a 5 PDFs deste tipo de documento, de preferência de <strong>clientes diferentes</strong>: o sistema separa o que é fixo do layout (título, emissor, rótulos) do que muda de um cliente para outro. Os PDFs não são guardados.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input id="amostras" type="file" accept="application/pdf" multiple className="text-sm" aria-label="PDFs de exemplo" onChange={(e) => setArquivos(Array.from(e.target.files ?? []))} />
        <Button type="button" variante="secondary" tamanho="sm" carregando={pend} onClick={ler}>Ler e sugerir</Button>
      </div>
      {res?.erro && <p role="alert" className="text-sm text-danger">{res.erro}</p>}
      {res && !res.erro && (
        <div className="space-y-3 text-sm">
          <p className="text-xs text-text-muted">{res.amostras} exemplo(s) lido(s).{res.amostras === 1 ? " Com um exemplo só, confira se nenhum termo é dado do cliente." : ""}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <div><p className="text-xs font-semibold">No cabeçalho (layout)</p><div className="mt-1 flex flex-wrap gap-1">{res.cabecalho?.length ? res.cabecalho.map((x) => <Chip key={x}>{x}</Chip>) : <span className="text-xs text-text-muted">nada fixo no começo</span>}</div></div>
            <div><p className="text-xs font-semibold">Contém todos</p><div className="mt-1 flex flex-wrap gap-1">{res.todas?.length ? res.todas.map((x) => <Chip key={x}>{x}</Chip>) : <span className="text-xs text-text-muted">—</span>}</div></div>
          </div>
          <p className="text-xs">{res.assinatura?.length ? <>Assinatura do layout: <strong>{res.assinatura.length} frases fixas</strong> comuns aos exemplos; o documento precisa ter pelo menos {res.assinaturaMin}% delas.</> : <span className="text-warning">Poucas frases fixas em comum para montar a assinatura do layout: use exemplos com texto (não escaneados).</span>}</p>
          {!!res.rotulosData?.length && (
            <div className="text-xs">
              <p className="font-semibold">Rótulos com data em todos os exemplos — escolha qual é a competência e qual é o vencimento</p>
              <ul className="mt-1 space-y-1">
                {res.rotulosData.map((d) => (
                  <li key={d.rotulo} className="flex flex-wrap items-center gap-2">
                    <Chip>{d.rotulo}</Chip><span className="text-text-muted">ex.: {d.exemplo}</span>
                    <button type="button" className="text-link hover:underline" onClick={() => usarRotulo("competencia", d.rotulo)}>usar como competência</button>
                    <button type="button" className="text-link hover:underline" onClick={() => usarRotulo("vencimento", d.rotulo)}>usar como vencimento</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!res.cnpjs?.length && (
            <div>
              <p className="text-xs font-semibold">CNPJs encontrados — marque o do <strong>emissor</strong> (quem gera o documento, nunca o cliente)</p>
              <ul className="mt-1 space-y-1">
                {res.cnpjs.map((c) => (
                  <li key={c.cnpj}>
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" disabled={!!c.cliente} checked={marcados.includes(c.cnpj)} onChange={(e) => setMarcados(e.target.checked ? [...marcados, c.cnpj] : marcados.filter((x) => x !== c.cnpj))} />
                      <span className="font-mono">{fmtDoc(c.cnpj)}</span>
                      {c.cliente ? <span className="text-danger">é do cliente {c.cliente}: não pode ser emissor</span> : c.emTodos ? <span className="text-success">aparece em todos os exemplos</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(!!res.rotulosCliente?.length || !!res.rotulosCodigo?.length) && (
            <div className="rounded-md bg-surface p-3 text-xs">
              <p className="font-semibold">Para identificar o cliente (configure em &quot;Como identificar o cliente&quot;, acima, depois de salvar)</p>
              {!!res.rotulosCliente?.length && <p className="mt-1">Rótulos antes de CNPJ/CPF: {res.rotulosCliente.map((r) => <Chip key={r}>{r}</Chip>)}</p>}
              {!!res.rotulosCodigo?.length && <p className="mt-1">Rótulos de código: {res.rotulosCodigo.map((r) => <Chip key={r.rotulo}>{r.rotulo} (ex.: {r.exemplo})</Chip>)}</p>}
            </div>
          )}
          {!!res.conflitos?.length && (
            <p className="text-xs text-warning">Estes templates também reconhecem os exemplos: {res.conflitos.map((c) => `${c.descricao} (prioridade ${c.prioridade})`).join("; ")}. A prioridade sugerida é {res.prioridadeSugerida}, para este template vencer.</p>
          )}
          <p className="text-xs">{res.reconhecidas === res.amostras ? <span className="text-success">Com as sugestões, os {res.amostras} exemplo(s) são reconhecidos.</span> : <span className="text-danger">Com as sugestões, só {res.reconhecidas} de {res.amostras} exemplo(s) são reconhecidos: ajuste os termos.</span>}</p>
          {res.avisos?.map((a) => <p key={a} className="text-xs text-warning">{a}</p>)}
          <Button type="button" tamanho="sm" onClick={() => aplicar(res, marcados)}>Usar sugestões no formulário</Button>
        </div>
      )}
    </div>
  );
}

export function TemplateForm({ t, categorias, sistema = false }: { categorias: string[]; sistema?: boolean; t?: { id: number; descricao: string; mininome: string; categoria: string; prioridade: number; ativo: boolean; regras: RegrasForm } }) {
  const [estado, acao, pend] = useActionState(salvarTemplate, null);
  const r = t?.regras;
  const [todas, setTodas] = useState(r?.todas.join("\n") ?? "");
  const [alguma, setAlguma] = useState(r?.alguma.join("\n") ?? "");
  const [nenhuma, setNenhuma] = useState(r?.nenhuma.join("\n") ?? "");
  const [cabecalho, setCabecalho] = useState(r?.cabecalho.join("\n") ?? "");
  const [emissor, setEmissor] = useState(r?.cnpjEmissor.map(fmtDoc).join("\n") ?? "");
  const [prioridade, setPrioridade] = useState(String(t?.prioridade ?? 40));
  const [categoria, setCategoria] = useState(t?.categoria ?? "OUTROS");
  const [assinatura, setAssinatura] = useState(r?.assinatura.join("\n") ?? "");
  const [assinaturaMin, setAssinaturaMin] = useState(String(r?.assinaturaMin ?? 80));
  const [rotComp, setRotComp] = useState(r?.rotuloCompetencia ?? "");
  const [rotVenc, setRotVenc] = useState(r?.rotuloVencimento ?? "");
  const [novaCategoria, setNovaCategoria] = useState(false);
  const aplicar = (s: ResultadoAprender, emissores: string[]) => {
    setCabecalho((v) => juntar(v, s.cabecalho ?? []));
    setTodas((v) => juntar(v, s.todas ?? []));
    setEmissor((v) => juntar(v, emissores.map(fmtDoc)));
    if (s.prioridadeSugerida && s.prioridadeSugerida > Number(prioridade)) setPrioridade(String(s.prioridadeSugerida));
    if (s.assinatura?.length) { setAssinatura(s.assinatura.join("\n")); setAssinaturaMin(String(s.assinaturaMin ?? 80)); }
  };
  const usarRotulo = (tipo: "competencia" | "vencimento", rotulo: string) => (tipo === "competencia" ? setRotComp(rotulo) : setRotVenc(rotulo));
  const nAss = assinatura.split("\n").filter((x) => x.trim()).length;
  return (
    <div className="space-y-4">
      <AprenderComPdf id={t?.id} aplicar={aplicar} usarRotulo={usarRotulo} />
      <form action={acao} className="space-y-4">
        {t && <input type="hidden" name="id" value={t.id} />}
        <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr_auto]">
          <Field label="Descrição" htmlFor="descricao"><Input id="descricao" name="descricao" required={!sistema} disabled={sistema} defaultValue={t?.descricao} placeholder="Ex.: Conta de energia (CPFL)" /></Field>
          <Field label="Mini-nome" htmlFor="tmininome"><Input id="tmininome" name="mininome" disabled={sistema} defaultValue={t?.mininome} /></Field>
          <Field label="Categoria" htmlFor="categoria" dica={novaCategoria ? "Digite o nome; ela passa a aparecer na lista." : undefined}>
            {novaCategoria ? (
              <div className="flex gap-2">
                <Input id="categoria" name="categoria" required autoFocus value={categoria} onChange={(e) => setCategoria(e.target.value.toUpperCase())} placeholder="Ex.: CONSUMO" maxLength={40} />
                <Button type="button" variante="ghost" tamanho="sm" onClick={() => { setNovaCategoria(false); setCategoria(t?.categoria ?? "OUTROS"); }}>Cancelar</Button>
              </div>
            ) : (
              <Select id="categoria" name="categoria" disabled={sistema} value={categoria} onChange={(e) => { if (e.target.value === "__nova__") { setNovaCategoria(true); setCategoria(""); } else setCategoria(e.target.value); }}>
                {[...new Set([...categorias, categoria])].filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__nova__">+ Nova categoria…</option>
              </Select>
            )}
          </Field>
          <Field label="Prioridade" htmlFor="prioridade" dica="Maior vence"><Input id="prioridade" name="prioridade" type="number" min={0} max={100} value={prioridade} onChange={(e) => setPrioridade(e.target.value)} /></Field>
        </div>
        <p className="text-xs text-text-muted">Os termos comparam <strong>palavras inteiras</strong> (&quot;ISS&quot; não casa com &quot;emissão&quot;), sem diferença de maiúsculas, acentos e pontuação. Um por linha; alternativas na mesma linha com <code>|</code>, ex.: <code>ISS|ISSQN</code>.</p>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Contém TODOS estes termos" htmlFor="todas" dica="2 pontos cada."><Textarea id="todas" name="todas" rows={4} value={todas} onChange={(e) => setTodas(e.target.value)} /></Field>
          <Field label="Contém PELO MENOS UM destes" htmlFor="alguma" dica="1 ponto por termo encontrado."><Textarea id="alguma" name="alguma" rows={4} value={alguma} onChange={(e) => setAlguma(e.target.value)} /></Field>
          <Field label="NÃO contém nenhum destes" htmlFor="nenhuma"><Textarea id="nenhuma" name="nenhuma" rows={4} value={nenhuma} onChange={(e) => setNenhuma(e.target.value)} /></Field>
        </div>
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
          <Field label="No cabeçalho (começo da 1ª página) aparecem TODOS" htmlFor="cabecalho" dica="Layout: título e emissor costumam estar no topo. 3 pontos cada."><Textarea id="cabecalho" name="cabecalho" rows={3} value={cabecalho} onChange={(e) => setCabecalho(e.target.value)} /></Field>
          <Field label="CNPJ do emissor" htmlFor="cnpjEmissor" dica="Quem gera o documento (concessionária, prefeitura). Vale 5 pontos e nunca é tratado como cliente."><Textarea id="cnpjEmissor" name="cnpjEmissor" rows={3} value={emissor} onChange={(e) => setEmissor(e.target.value)} /></Field>
          <Field label="Pontos mínimos" htmlFor="minimo" dica="Para aceitar"><Input id="minimo" name="minimo" type="number" min={1} max={200} defaultValue={r?.minimo ?? 1} /></Field>
        </div>
        <details className="rounded-md border border-border p-3" open={nAss > 0}>
          <summary className="cursor-pointer text-sm font-semibold">Assinatura do layout {nAss ? `(${nAss} frases)` : "(vazia)"}</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-[1fr_auto]">
            <Field label="Frases fixas do layout" htmlFor="assinatura" dica="Preenchida pelo Aprender com PDF. O documento só é aceito se tiver o percentual mínimo destas frases: um documento parecido, mas de outro layout, fica de fora. Vale até 10 pontos.">
              <Textarea id="assinatura" name="assinatura" rows={6} value={assinatura} onChange={(e) => setAssinatura(e.target.value)} />
            </Field>
            <Field label="% mínimo" htmlFor="assinaturaMin" dica="50 a 100"><Input id="assinaturaMin" name="assinaturaMin" type="number" min={50} max={100} value={assinaturaMin} onChange={(e) => setAssinaturaMin(e.target.value)} /></Field>
          </div>
        </details>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Rótulo da competência" htmlFor="rotuloCompetencia" dica='Opcional. Ex.: "Mês de referência". Com rótulo, a competência é lida só depois dele; se não achar, o documento vai para conferência em vez de adivinhar.'>
            <Input id="rotuloCompetencia" name="rotuloCompetencia" value={rotComp} onChange={(e) => setRotComp(e.target.value)} placeholder="Em branco = leitura automática" />
          </Field>
          <Field label="Rótulo do vencimento" htmlFor="rotuloVencimento" dica='Opcional. Ex.: "Vencimento". Mesma regra: sem achar a data, vai para conferência.'>
            <Input id="rotuloVencimento" name="rotuloVencimento" value={rotVenc} onChange={(e) => setRotVenc(e.target.value)} placeholder="Em branco = leitura automática (só guias)" />
          </Field>
        </div>
        {t && <Field label="Situação" htmlFor="ativo"><Select id="ativo" name="ativo" defaultValue={t.ativo ? "sim" : "nao"}><option value="sim">Ativo</option><option value="nao">Inativo</option></Select></Field>}
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" carregando={pend}>{sistema ? "Salvar personalização" : t ? "Salvar template" : "Criar template"}</Button><Msg e={estado} /></div>
      </form>
    </div>
  );
}

const RESULTADO: Record<string, [string, string]> = {
  automatico: ["Faria sozinho", "text-success"],
  conferir: ["Iria para conferência", "text-warning"],
  nao_reconhecido: ["Não reconhecido", "text-danger"],
};
const SITUACAO_CLIENTE: Record<string, string> = { ok: "", ambiguo: "ambíguo: ", nao_encontrado: "não encontrado: " };
const dataBr = (d: string | null, mes = false) => (d ? (mes ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : d.split("-").reverse().join("/")) : "—");

export function TestarDocumento() {
  const [estado, acao, pend] = useActionState(testarDocumento, null);
  const linhas = estado?.linhas ?? [];
  const conta = (r: string) => linhas.filter((l) => l.resultado === r).length;
  return (
    <div className="space-y-3">
      <form action={acao} className="flex flex-wrap items-center gap-3">
        <label htmlFor="arqTeste" className="text-sm font-semibold">Testar PDFs</label>
        <input id="arqTeste" name="arquivo" type="file" accept="application/pdf" multiple required className="text-sm" />
        <Button type="submit" variante="secondary" tamanho="sm" carregando={pend}>Reconhecer</Button>
        <span className="text-xs text-text-muted">Até 20 de uma vez. Nada é gravado nem enviado.</span>
        {estado?.msg && <span role="alert" className="text-sm text-danger">{estado.msg}</span>}
      </form>
      {linhas.length > 0 && (
        <>
          <p className="text-sm">
            {linhas.length} PDF(s): <span className="text-success">{conta("automatico")} sozinho</span> · <span className="text-warning">{conta("conferir")} para conferência</span> · <span className="text-danger">{conta("nao_reconhecido")} não reconhecido(s)</span>.
            <span className="text-xs text-text-muted"> Confira se o template, o cliente e as datas de cada linha estão certos: é assim que se mede a precisão.</span>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-text-muted"><tr><th className="p-2">Arquivo</th><th className="p-2">Template</th><th className="p-2">Pontos / margem</th><th className="p-2">Cliente</th><th className="p-2">Competência</th><th className="p-2">Vencimento</th><th className="p-2">Resultado</th></tr></thead>
              <tbody className="divide-y divide-border">
                {linhas.map((l, k) => (
                  <tr key={k} className="align-top">
                    <td className="max-w-48 break-words p-2">{l.arquivo}</td>
                    <td className="p-2">
                      {l.template ?? (l.empate.length ? <span className="text-warning">empate: {l.empate.join(" × ")}</span> : "—")}
                      {l.avaliacoes.length > 0 && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-link">por quê</summary>
                          <ul className="mt-1 space-y-1">
                            {l.avaliacoes.map((a) => (
                              <li key={a.id}><span className={a.ok ? "font-semibold" : "text-text-muted"}>{a.descricao}</span> (prior. {a.prioridade}, {a.pontos} pts){a.casados.length ? ` · casou: ${a.casados.join(", ")}` : ""}{a.bloqueio || a.faltando.length ? <span className="text-danger"> · {[a.bloqueio ? `contém "${a.bloqueio}"` : null, ...a.faltando].filter(Boolean).join(", ")}</span> : null}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                    <td className="p-2">{l.template ? `${l.pontos}${l.margem !== null ? ` / +${l.margem}` : " / único"}` : "—"}</td>
                    <td className="p-2">{l.cliente ? <><span className={l.cliente.situacao === "ok" ? "" : "text-warning"}>{SITUACAO_CLIENTE[l.cliente.situacao]}{l.cliente.nomes.join(", ") || "—"}</span><div className="text-text-muted">{l.cliente.motivo}</div></> : "—"}</td>
                    <td className="p-2">{dataBr(l.competencia, true)}</td>
                    <td className="p-2">{dataBr(l.vencimento)}</td>
                    <td className="p-2"><span className={`font-semibold ${RESULTADO[l.resultado][1]}`}>{RESULTADO[l.resultado][0]}</span>{[...l.problemas, ...l.avisos].map((x) => <div key={x} className="text-text-muted">{x}</div>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function CodigoClienteForm({ empresas }: { empresas: { id: number; nome: string; doc: string }[] }) {
  const [estado, acao, pend] = useActionState(salvarCodigoCliente, null);
  return (
    <form action={acao} className="space-y-2">
      <div className="grid items-start gap-3 md:grid-cols-[2fr_1.3fr_1.5fr_auto]">
      <Field label="Cliente" htmlFor="empresaId">
        <Select id="empresaId" name="empresaId" required defaultValue="">
          <option value="" disabled>Escolha…</option>
          {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome} · {fmtDoc(e.doc)}</option>)}
        </Select>
      </Field>
      <Field label="Código" htmlFor="codigo"><Input id="codigo" name="codigo" required placeholder="Como no documento, ex.: 0012345678" /></Field>
      <Field label="Descrição (opcional)" htmlFor="descricaoCod"><Input id="descricaoCod" name="descricao" placeholder="Ex.: Instalação CPFL - matriz" /></Field>
      <AcaoAlinhada><Button type="submit" carregando={pend}>Ligar</Button></AcaoAlinhada>
      </div>
      <p className="text-xs text-text-muted">Pontos, traços e zeros à esquerda não importam: 0012.345-6 e 123456 são o mesmo código.</p>
      <Msg e={estado} />
    </form>
  );
}
