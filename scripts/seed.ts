// Prepara o banco: escritório, administrador, departamentos, regimes, configurações e feriados nacionais.
// Uso: npm run seed
// Cria o login padrão  admin / admin  (troque a senha antes de liberar o acesso pela rede).
import "./_env";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool, t } from "../src/db";
import { importarFeriadosNacionais } from "../src/lib/feriados";

function arg(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const nomeEscritorio = arg("escritorio") ?? "Meu escritório";
  const nome = arg("nome") ?? "Administrador";
  const email = (arg("login") ?? "admin").toLowerCase();

  const [existe] = await db.select().from(t.usuarios).where(eq(t.usuarios.email, email)).limit(1);
  if (existe) {
    console.log(`Usuário ${email} já existe. Nada a fazer.`);
  } else {
    const senha = arg("senha") ?? "admin";
    // produção: nada de admin/admin exposto na rede
    if (process.env.NODE_ENV === "production" && (senha === "admin" || senha.length < 12)) {
      console.error('Em produção informe uma senha forte (12+ caracteres): npm run seed -- --senha "..."');
      process.exit(1);
    }

    await db.transaction(async (tx) => {
      const [esc] = await tx.insert(t.escritorios).values({ nome: nomeEscritorio });
      const escritorioId = (esc as unknown as { insertId: number }).insertId;
      const [u] = await tx.insert(t.usuarios).values({
        escritorioId,
        nome,
        email,
        senhaHash: await bcrypt.hash(senha, 12),
        papel: "admin",
        podeDispensar: "sim",
      });
      const userId = (u as unknown as { insertId: number }).insertId;
      await tx.insert(t.departamentos).values(
        ["Fiscal", "Contábil", "Pessoal", "Societário"].map((n) => ({ escritorioId, nome: n, responsavelPadraoId: userId })),
      );
      await tx.insert(t.regimesTributarios).values(
        ["Simples Nacional", "Lucro Presumido", "Lucro Real", "MEI"].map((n) => ({ escritorioId, nome: n })),
      );
      await tx.insert(t.configuracoes).values({ escritorioId });
      console.log(`Pronto. Login: ${email}  Senha: ${senha === "admin" ? "admin" : "(a informada)"}`);
    });
  }

  const ano = new Date().getFullYear();
  for (const a of [ano, ano + 1]) {
    const n = await importarFeriadosNacionais(a);
    console.log(`Feriados nacionais ${a}: ${n} importado(s).`);
  }
}

main()
  .catch((e) => {
    console.error("Erro:", e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
