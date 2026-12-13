import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { integracoesMicrosoft, resolverLoginMicrosoft, type IntegracaoMicrosoft } from "@/data/login-microsoft";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db, t } from "@/db";
import { dentroDaJanela, descreverJanela } from "@/lib/acesso";
import { decifrar } from "@/lib/cifra";
import { registrarLog } from "@/lib/log-usuario";
import { verificarTotp } from "@/lib/totp";
import { ipDoCliente } from "@/lib/ip";
import { loginBloqueado } from "@/lib/limite-login";

const credenciais = z.object({
  email: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
  codigo: z.string().trim().max(10).optional(),
});

class PrecisaCodigo extends CredentialsSignin { code = "codigo_2fa"; }
class CodigoErrado extends CredentialsSignin { code = "codigo_invalido"; }
class ForaDoHorario extends CredentialsSignin { code = "fora_do_horario"; }
class Bloqueado extends CredentialsSignin { code = "bloqueado"; }

/** Prefixo do provedor Microsoft: um por escritório com a integração ligada ("microsoft-<escritorioId>"). */
export const PREFIXO_MICROSOFT = "microsoft-";

/** Provedor Microsoft (Entra ID) montado com as credenciais salvas em Sistema → Microsoft 365. */
function provedorMicrosoft(i: IntegracaoMicrosoft) {
  return MicrosoftEntraID({
    id: `${PREFIXO_MICROSOFT}${i.escritorioId}`,
    name: "Microsoft",
    clientId: i.clientId,
    clientSecret: i.segredo,
    issuer: `https://login.microsoftonline.com/${i.tenantId}/v2.0`,
    // só o necessário para identificar a pessoa (sem ler e-mails, arquivos ou foto)
    authorization: { params: { scope: "openid profile email" } },
    async profile(claims) {
      // devolve o usuário do GuiaPro (id do banco) ou { id: "negado", erro } — o signIn abaixo barra o negado
      return (await resolverLoginMicrosoft(claims, i.escritorioId)) as unknown as { id: string };
    },
  });
}

const provedorSenha = Credentials({
  credentials: { email: {}, password: {}, codigo: {} },
  async authorize(raw, request) {
    const parsed = credenciais.safeParse(raw);
    if (!parsed.success) throw new CredentialsSignin();
    const ip = ipDoCliente(request?.headers);
    const login = parsed.data.email;
    // força bruta: bloqueia antes de testar a senha (a resposta é a mesma exista o login ou não)
    if (await loginBloqueado(login, ip)) {
      await registrarLog({ login, acao: "login_falhou", ip, detalhe: "bloqueado por excesso de tentativas" });
      throw new Bloqueado();
    }
    const [u] = await db
      .select()
      .from(t.usuarios)
      .where(and(eq(t.usuarios.email, login), eq(t.usuarios.ativo, true)))
      .limit(1);
    if (!u) {
      // gasta o mesmo tempo de um login válido para não revelar quais e-mails existem
      await bcrypt.hash(parsed.data.password, 10);
      await registrarLog({ login, acao: "login_falhou", ip, detalhe: "usuário inexistente ou inativo" });
      throw new CredentialsSignin();
    }
    const base = { escritorioId: u.escritorioId, usuarioId: u.id, login, ip };
    if (!(await bcrypt.compare(parsed.data.password, u.senhaHash))) {
      await registrarLog({ ...base, acao: "login_falhou", detalhe: "senha incorreta" });
      throw new CredentialsSignin();
    }
    const janela = { dias: u.acessoDias, inicio: u.acessoInicio, fim: u.acessoFim };
    if (u.papel !== "admin" && !dentroDaJanela(janela)) {
      await registrarLog({ ...base, acao: "fora_do_horario", detalhe: descreverJanela(janela) });
      throw new ForaDoHorario();
    }
    if (u.totpAtivo && u.totpSegredo) {
      if (!parsed.data.codigo) throw new PrecisaCodigo();
      if (!verificarTotp(decifrar(u.totpSegredo), parsed.data.codigo)) {
        await registrarLog({ ...base, acao: "codigo_2fa_falhou" });
        throw new CodigoErrado();
      }
    }
    await db.update(t.usuarios).set({ ultimoAcesso: new Date(), ultimoIp: ip }).where(eq(t.usuarios.id, u.id));
    await registrarLog({ ...base, acao: "login" });
    return {
      id: String(u.id),
      name: u.nome,
      email: u.email,
      escritorioId: u.escritorioId,
      papel: u.papel,
      podeDispensar: u.podeDispensar,
    };
  },
});

// Configuração lida a cada chamada: os provedores Microsoft vêm do banco (cache curto em integracoesMicrosoft).
export const { handlers, auth, signIn, signOut } = NextAuth(async () => ({
  ...authConfig,
  pages: { ...authConfig.pages, error: "/login" },
  callbacks: {
    ...authConfig.callbacks,
    signIn({ user, account }) {
      if (!account?.provider.startsWith(PREFIXO_MICROSOFT)) return true;
      const erro = (user as { erro?: string }).erro;
      return erro ? `/login?erro=${encodeURIComponent(erro)}` : true;
    },
  },
  providers: [...(await integracoesMicrosoft()).map(provedorMicrosoft), provedorSenha],
}));
