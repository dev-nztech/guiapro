# GuiaPro: auditoria de segurança (28/11/2026)

Escopo: dependências npm, SQL injection, autenticação e força bruta, autorização entre
escritórios (IDOR), uploads, downloads, XSS, CSV, cabeçalhos HTTP, segredos e Docker.
Feito com revisão do código inteiro (rotas de API, Server Actions, consultas) e testes
dinâmicos no navegador em localhost.

## 1. Dependências (npm)

O `npm audit` não roda neste ambiente: o registro do npm está bloqueado pela rede. As versões
instaladas foram conferidas uma a uma com as bases de advisories (GitHub/GitLab/OSV).

| Pacote | Instalado | Situação | Ação |
| --- | --- | --- | --- |
| next | 15.5.29 | Atual da linha 15.5, com as correções de nov/2026 e o RCE do React (CVE-2026-126187, corrigido a partir de 15.5.28) | faixa fixada em `^15.5.29` |
| react / react-dom | 19.3.1 | Versão corrigida | `^19.3.1` |
| **next-auth** | 5.0.0-beta.29 | **Vulnerável**: GHSA-8fpg-xm3f-6cx3 (crítica: falha "aberta" se a configuração quebrar), GHSA-5jpx-9hw9-2fx4, GHSA-7rqj, GHSA-xmf8 | **5.0.0-beta.32** (puxa @auth/core 0.41.3) |
| **nodemailer** | 6.10.1 | **Vulnerável**: várias injeções SMTP/cabeçalho, DoS no parser de endereços, SSRF via `raw`; correções só na 10.x | **^10.6.0** (exige Node 20+; o Docker usa 22). `@types/nodemailer` removido (a 10 traz os tipos) |
| **drizzle-orm** | 0.44.7 | **Vulnerável**: CVE-2026-39356, SQL injection em identificadores (`sql.identifier`, `.as()`). O GuiaPro não usa essas APIs com dado do usuário, mas a correção é obrigatória | **^0.45.2** |
| mysql2 | 3.24.6 | Corrigido (advisories de 2026 fechados em 3.22/3.23.1) | `^3.24.6` |
| bcryptjs, zod, jose, sharp, tsx/esbuild | atuais | sem advisory aberto conhecido | — |

**Você precisa rodar no Windows** (na pasta do projeto):

```
npm install
npm audit --omit=dev
npm run typecheck
npm test
```

Se o `npm audit` ainda apontar algo, rode `npm audit fix` (sem `--force`) e me mande a saída.

## 2. SQL injection

- Todas as consultas usam o Drizzle com parâmetros (`eq`, `like`, `sql\`...${valor}\``): o valor
  vai como parâmetro `?` do MySQL, nunca concatenado.
- `sql.raw`, `sql.identifier` e `.query()` com texto montado: **nenhum uso com dado do usuário**.
  O único SQL montado é o `SHOW CREATE TABLE` do backup, com nomes vindos do próprio
  `information_schema` e crases removidas.
- Ordenação (`?ordem=`) passa por lista fechada.
- Teste dinâmico: `' OR '1'='1`, `UNION SELECT`, `SLEEP(5)` em busca, filtros, ordenação, datas e
  API. Nenhum vazamento, nenhum atraso de 5 s.
- **Corrigido:** datas inválidas na URL (`/entregas/envios?de=xyz`) davam erro 500 (o MySQL
  recusava a comparação; não era injeção). Agora valor fora do formato vira "sem filtro".

## 3. Autenticação

- **Corrigido (força bruta no login do escritório):** não havia limite de tentativas. Agora:
  8 falhas em 15 min bloqueiam o login, e 40 falhas do mesmo IP bloqueiam o IP. Vale para senha
  e para o código 2FA, fica no banco (funciona com vários containers) e foi testado (9ª tentativa
  bloqueada). O portal do cliente já tinha bloqueio por contato.
- **Corrigido (IP forjável):** o IP vinha do primeiro valor de `X-Forwarded-For`, que o
  próprio atacante escreve. Agora usa `X-Real-IP` (definido pelo nginx) ou o último valor.
  Vale para o log de acesso e para a auditoria do cofre de certificados.
- **Corrigido (senha padrão):** em produção (`NODE_ENV=production`) o `seed` não cria mais
  `admin/admin`; exige `--senha` com 12+ caracteres.
- Já estava correto: bcrypt, mesma demora com e-mail inexistente, sessão de 10 h, permissões e
  inativação revalidadas no banco a cada requisição, `callbackUrl` ignorado (sem open
  redirect), tokens de API com 192 bits guardados só como hash SHA-256, links públicos com
  48 hex + validade, cookie do portal `httpOnly`/`secure`/`sameSite`.

## 4. Autorização (um escritório/usuário vendo dados de outro)

Revisadas todas as rotas e as 82 gravações (`update`/`delete`) das Server Actions.

- **Corrigido:** em Usuários, editar um id de outro escritório não alterava o usuário, mas
  trocava os "filtros forçados" dele. Agora confere o escritório antes.
- **Corrigido (escalada de privilégio):** quem tinha só a permissão "Usuários" podia trocar a
  senha de um administrador, tirar o 2FA dele ou inativá-lo. Agora só administrador mexe em
  administrador.
- Demais gravações: o registro é carregado antes com filtro de escritório (ok).
- Observação: feriados e rotinas são globais do servidor (não por escritório). Com um único
  escritório, que é o seu caso, não há impacto.

## 5. Uploads, downloads e XSS

- **Corrigido:** o tipo do arquivo vinha só do navegador (falsificável). Agora o conteúdo é
  conferido pelos primeiros bytes (PDF, PNG, JPG, ZIP/Office, DOC/XLS, XML, TXT); HTML/SVG/script
  disfarçado é recusado. Vale também para o upload público por link e para o logo.
- **Corrigido:** rotas de download agora mandam `Content-Security-Policy: sandbox` e `nosniff`.
  Mesmo um arquivo malicioso antigo abre isolado, sem acesso à sessão.
- **Corrigido:** checagem de caminho (`/dados/arquivos-x` passava como se fosse `/dados/arquivos`).
- **Corrigido:** escape do HTML dos e-mails não tratava aspas; os transportes SMTP passaram a
  usar `disableUrlAccess` (anexo nunca é buscado por URL).
- XSS: nenhum `dangerouslySetInnerHTML`. Teste com `"><svg onload=...>` em todos os filtros de
  todas as telas: nada refletido.

## 6. CSV (injeção de fórmula)

- **Corrigido:** as 7 exportações tinham cópias da função de escape, sem tratar TAB, CR e espaço
  antes do `=`. Agora usam uma só (`celulaCsv`), com teste.

## 7. Cabeçalhos HTTP (novo, em `next.config.ts`)

CSP (só o próprio servidor, sem frames de fora), `X-Frame-Options: DENY`, `nosniff`,
`Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS (produção) e sem
`X-Powered-By`.

## 8. Segredos e servidor (ação sua)

1. **`.env.example` tem o que parece ser uma senha real do banco e é versionado** (o
   `.gitignore` libera esse arquivo). Troque essa senha no MySQL e deixe no `.env.example`
   só um valor de exemplo. Se o projeto já foi para algum Git, considere a senha vazada.
2. No `docker-compose.yml`, publique a porta só para o proxy: `"127.0.0.1:3000:3000"`.
3. nginx na frente, com HTTPS, e com `proxy_set_header X-Real-IP $remote_addr;`
   (o bloqueio de força bruta por IP depende disso).
4. `AUTH_SECRET` e `CHAVE_CIFRA` longos e diferentes entre si; usuário MySQL da aplicação sem
   privilégio de `GRANT`/`SUPER`; backups fora do servidor.
5. Rode `npm audit` a cada atualização e acompanhe os releases de segurança do Next.js
   (mensais).

## Arquivos

Novos: `src/lib/assinatura-arquivo.ts`, `src/lib/ip.ts`, `src/lib/limite-login.ts`,
`src/lib/seguranca-entrada.test.ts`, `replica/migrations/014_seguranca.sql` (índices do bloqueio).
Alterados: `package.json`, `next.config.ts`, `src/auth.ts`, `src/lib/{arquivos,csv,email,filtros-entregas,leitor-servico,solicitacoes-servico}.ts`,
`scripts/seed.ts`, exportações e Server Actions de upload/usuários/certificados.
