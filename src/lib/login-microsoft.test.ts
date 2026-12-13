import { test } from "node:test";
import assert from "node:assert/strict";
import { decidirLoginMicrosoft, ehConvidado, ehGuid, emailsDaConta, situacaoSegredo, traduzirErroAzure } from "./login-microsoft";

test("GUID do Azure", () => {
  assert.equal(ehGuid("72f988bf-86f1-41af-91ab-2d7cd011db47"), true);
  assert.equal(ehGuid("72f988bf86f141af91ab2d7cd011db47"), false);
  assert.equal(ehGuid("contoso.onmicrosoft.com"), false);
});

test("erros do Azure em português", () => {
  assert.match(traduzirErroAzure("AADSTS7000215: Invalid client secret provided."), /VALOR do segredo/);
  assert.match(traduzirErroAzure("AADSTS7000222: The provided client secret keys are expired."), /venceu/);
  assert.equal(traduzirErroAzure("AADSTS12345: algo"), "O Azure recusou as credenciais (AADSTS12345).");
});

test("vencimento do segredo", () => {
  assert.deepEqual(situacaoSegredo(null, "2026-12-13"), { nivel: "sem_data", dias: null });
  assert.deepEqual(situacaoSegredo("2027-06-01", "2026-12-13"), { nivel: "ok", dias: 170 });
  assert.deepEqual(situacaoSegredo("2027-01-10", "2026-12-13"), { nivel: "atencao", dias: 28 });
  assert.deepEqual(situacaoSegredo("2026-12-01", "2026-12-13"), { nivel: "vencido", dias: -12 });
});

const OID = "11111111-2222-3333-4444-555555555555";
const claims = { oid: OID, tid: "aaaa", preferred_username: "Ana@Escritorio.com.br", name: "Ana Souza" };
const esc = (modo: "desligado" | "cadastrados" | "automatico") => ({ id: 1, modo });
const usuario = (x: Partial<{ id: number; escritorioId: number; ativo: boolean; azureOid: string | null }> = {}) => ({ id: 7, escritorioId: 1, ativo: true, azureOid: null, ...x });

test("e-mails da conta: minúsculas, sem repetir, só e-mail válido", () => {
  assert.deepEqual(emailsDaConta({ preferred_username: "Ana@X.com", email: "ana@x.com", upn: "nada" }), ["ana@x.com"]);
});

test("convidado B2B é reconhecido pelo #EXT#", () => {
  assert.equal(ehConvidado({ preferred_username: "joao_gmail.com#EXT#@escritorio.onmicrosoft.com" }), true);
  assert.equal(ehConvidado(claims), false);
});

test("sem escritório com o locatário, ou desligado: nega", () => {
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: null, porOid: null, porEmail: null }), { tipo: "negar", codigo: "nao_habilitado" });
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("desligado"), porOid: usuario(), porEmail: null }), { tipo: "negar", codigo: "nao_habilitado" });
});

test("sem oid ou tid: nega", () => {
  assert.equal(decidirLoginMicrosoft({ claims: { ...claims, oid: "" }, escritorio: esc("automatico"), porOid: null, porEmail: null }).tipo, "negar");
});

test("conta já vinculada entra; inativo ou de outro escritório não", () => {
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("cadastrados"), porOid: usuario({ azureOid: OID }), porEmail: null }), { tipo: "entrar", usuarioId: 7, vincular: false });
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("cadastrados"), porOid: usuario({ ativo: false }), porEmail: null }), { tipo: "negar", codigo: "inativo" });
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("cadastrados"), porOid: usuario({ escritorioId: 2 }), porEmail: null }), { tipo: "negar", codigo: "outro_escritorio" });
});

test("mesmo e-mail: vincula na primeira vez; já vinculado a outra conta nega", () => {
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("cadastrados"), porOid: null, porEmail: usuario() }), { tipo: "entrar", usuarioId: 7, vincular: true });
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("cadastrados"), porOid: null, porEmail: usuario({ azureOid: "outro" }) }), { tipo: "negar", codigo: "outra_conta" });
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("automatico"), porOid: null, porEmail: usuario({ ativo: false }) }), { tipo: "negar", codigo: "inativo" });
});

test("sem usuário: modo cadastrados nega; automático cria; convidado nunca é criado", () => {
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("cadastrados"), porOid: null, porEmail: null }), { tipo: "negar", codigo: "sem_usuario" });
  assert.deepEqual(decidirLoginMicrosoft({ claims, escritorio: esc("automatico"), porOid: null, porEmail: null }), { tipo: "criar", email: "ana@escritorio.com.br", nome: "Ana Souza" });
  const convidado = { ...claims, preferred_username: "x_gmail.com#EXT#@esc.onmicrosoft.com", email: "x@gmail.com" };
  assert.deepEqual(decidirLoginMicrosoft({ claims: convidado, escritorio: esc("automatico"), porOid: null, porEmail: null }), { tipo: "negar", codigo: "convidado" });
});
