# GuiaPro

**GuiaPro** — desenvolvido por **NZ Tech**. Sistema de gestão de prazos, guias e entregas do escritório contábil, com portal do cliente, gestão de processos,
solicitações, AC Docs, certificados, leitor de guias e o robô e-Contínuo.
Next.js 15 + MySQL 8, em Docker num servidor Linux.

- Inventário de tudo o que precisa estar instalado: [`requirements.txt`](requirements.txt)
- Planejamento e histórico das versões: pasta [`replica/`](replica/) (`build-log.md`, `features.csv`)

**Sumário**

1. [Componentes](#1-componentes)
2. [Instalação no servidor (Docker)](#2-instalação-no-servidor-docker)
3. [Variáveis de ambiente](#3-variáveis-de-ambiente)
4. [Agendamentos (cron)](#4-agendamentos-cron) — **leia inteiro antes de pôr em produção**
5. [Backup e restauração](#5-backup-e-restauração)
6. [e-Contínuo (agente Windows)](#6-e-contínuo-agente-windows)
7. [Atualizar para uma nova versão](#7-atualizar-para-uma-nova-versão)
8. [Segurança](#8-segurança)
9. [Desenvolvimento (Windows)](#9-desenvolvimento-windows)
10. [Estrutura do código](#10-estrutura-do-código)

---

## 0. Produção atual: VPS Hostinger + deploy automático pelo GitHub

O GuiaPro roda na VPS Hostinger (KVM 2, Ubuntu 24.04, Gerenciador Docker), no projeto **`guiapro`**, em
`https://guiapro.maltez.com.br`. A seção 2 (instalação manual com `docker-compose.yml`) continua valendo para outro servidor.

**Caminho de um acesso:** Cloudflare (proxy) → Traefik da VPS (HTTPS/Let's Encrypt, portas 80/443, compartilhado com
os outros sistemas) → `guiapro_nginx` → `guiapro_app` (Next.js). Agendamentos em `guiapro_rotinas`.
Banco: MySQL compartilhado da VPS (`mysql_shared`, rede `db-shared`), banco `prazos_entregas` e usuário `guiapro`
com acesso **somente** a esse banco.

**Deploy:** cada `git push` na `main` dispara `.github/workflows/deploy.yml`:
1. confere tipos, testes e `npm audit` (bloqueia só falha crítica); sincroniza o `package-lock.json` se preciso;
2. monta as imagens `ghcr.io/dev-nztech/guiapro` e `ghcr.io/dev-nztech/guiapro-nginx` (`:latest` e `:<commit>`),
   guardando a anterior como `:anterior`;
3. chama a API da Hostinger (`/docker/guiapro/update`): baixa as imagens novas e recria os contêineres;
4. o `app` aplica as migrações pendentes (`scripts/migrar.ts`) antes de subir;
5. espera `/api/saude` responder com o banco ok; se não responder em 6 min, volta as imagens `:anterior`.

**Onde fica cada coisa:**
| O quê | Onde |
|---|---|
| Código e workflow | GitHub `dev-nztech/guiapro` |
| Chave da API da Hostinger | GitHub › Settings › Secrets › `HOSTINGER_API_KEY` |
| Senhas de produção (banco, `AUTH_SECRET`, `CHAVE_CIFRA`, SMTP) | Variáveis do projeto `guiapro` no Gerenciador Docker (hPanel) |
| Compose da VPS | `deploy/docker-compose.hostinger.yml` (se mudar, atualize o projeto no hPanel colando o arquivo) |
| Anexos, backups | volumes `guiapro_arquivos` e `guiapro_backups` na VPS |

**Primeiro acesso:** a variável `SEED_ADMIN_SENHA` do projeto cria o login `admin` na primeira subida. Entre, troque
a senha em "Dados do meu perfil", ative o 2FA e **apague `SEED_ADMIN_SENHA`** das variáveis do projeto.

## 1. Componentes

```
                 navegador / portal do cliente          agente e-Contínuo (Windows do escritório)
                               │  HTTPS                           │  HTTPS + token de API
                               ▼                                  ▼
                    ┌──────────────────────────── proxy reverso (nginx/Caddy) ─────────────┐
                    └──────────────────────────────────┬────────────────────────────────────┘
                                                       ▼ :3000
   ┌────────────────────────┐   mesma imagem   ┌────────────────────────┐
   │ contêiner  app         │◄────────────────►│ contêiner  rotinas     │  cron + flock + timeout
   │ next start (site, API) │                  │ executa scripts/*.ts   │  (rotinas agendadas)
   └──────────┬─────────────┘                  └──────────┬─────────────┘
              │ volume "arquivos" (/dados/arquivos) ◄──────┤  pasta ./backups (no servidor)
              ▼                                            ▼
                         ┌──────────────────────────────────┐
                         │ MySQL 8 (contêiner db ou externo) │
                         └──────────────────────────────────┘
```

| Contêiner | Função | Usuário |
|---|---|---|
| `app` | Site, portal do cliente, API (`/api/v1`), recebimento do e-Contínuo, OCR | `node` |
| `rotinas` | Daemon do `cron` que executa as rotinas agendadas (seção 4) | cron como `root`, rotinas como `node` |
| `db` (opcional) | MySQL 8.0. Só sobe com `--profile banco` | `mysql` |

`app` e `rotinas` usam **a mesma imagem** e compartilham o volume de anexos.

---

## 2. Instalação no servidor (Docker)

Pré-requisitos no host: Docker Engine 24+ com o plugin `docker compose`, relógio sincronizado (NTP) e um
proxy reverso com HTTPS. A lista completa está no `requirements.txt`.

### 2.1 Copiar o projeto e configurar

```bash
sudo mkdir -p /opt/prazos && sudo chown "$USER" /opt/prazos
cd /opt/prazos
# copie o projeto para cá (git clone ou cópia da pasta, sem node_modules, .next e .env.local)

cp env.producao.example .env.producao
chmod 600 .env.producao
nano .env.producao        # preencha: banco, AUTH_SECRET, CHAVE_CIFRA, AUTH_URL, APP_URL, SMTP, ALERTA_EMAIL
```

Gere os segredos com `openssl rand -base64 33`, um valor para `AUTH_SECRET` e outro para `CHAVE_CIFRA`.
**Guarde a `CHAVE_CIFRA` num cofre de senhas.** Sem ela não dá para ler as senhas SMTP dos usuários nem os
segredos de verificação em duas etapas.

Só se for usar o MySQL em contêiner: crie o arquivo `.env`, ao lado do `docker-compose.yml`, com a senha de
root do MySQL. Ele é lido pelo compose e pelo `docker/migrar.sh`.

```bash
echo "MYSQL_ROOT_PASSWORD=$(openssl rand -base64 24)" > .env && chmod 600 .env
```

### 2.2 Construir a imagem

```bash
docker compose build
```

O build roda `apt-get` (OCR, cron, fuso), `npm ci` e `npm run build`. O servidor precisa de saída para a
internet durante o build.

### 2.3 Banco de dados

**MySQL em contêiner:**

```bash
docker compose --profile banco up -d db
docker compose --profile banco ps        # espere o db ficar "healthy"
./docker/migrar.sh                       # cria o banco prazos_entregas e aplica as migrações
```

Depois crie o usuário que o sistema usa, com a mesma senha de `DATABASE_PASSWORD` do `.env.producao`:

```bash
docker compose exec -it db mysql -uroot -p
```

```sql
CREATE USER 'prazos_app'@'%' IDENTIFIED BY 'A_MESMA_SENHA_DO_.env.producao';
GRANT SELECT, INSERT, UPDATE, DELETE, LOCK TABLES, SHOW VIEW ON prazos_entregas.* TO 'prazos_app'@'%';
FLUSH PRIVILEGES;
```

> **Senha com caracteres especiais.** Se a senha tiver `#`, `$`, aspas ou espaço, coloque o valor entre aspas
> simples no `.env.producao` (`DATABASE_PASSWORD='...'`) e teste o login antes de seguir.

**MySQL já existente em outro servidor:** em `.env.producao`, ponha `DATABASE_HOST=<ip ou nome>`. Depois:

```bash
MYSQL="mysql -h <ip> -u root -p" ./docker/migrar.sh
```

Crie o usuário `prazos_app` com os mesmos `GRANT` acima, limitado ao IP do servidor Docker, e libere a porta
3306 no firewall só para esse IP. O banco precisa se chamar **`prazos_entregas`**: as migrações usam esse
nome fixo.

O `migrar.sh` só aplica as migrações que faltam, porque consulta a tabela `migracoes`. Pode rodar de novo a
qualquer momento.

### 2.4 Dados iniciais (uma vez só)

```bash
docker compose run --rm app npm run seed -- --senha "UMA-SENHA-FORTE-AQUI"
```

Isso cria o escritório, o login `admin` com a senha informada, os departamentos, os regimes e os feriados
nacionais. Em produção o seed **recusa** rodar sem `--senha` ou com senha de menos de 12 caracteres
(nada de `admin/admin` exposto na rede).

### 2.5 Subir

```bash
docker compose --profile banco up -d     # com MySQL em contêiner
# ou
docker compose up -d                     # MySQL externo

docker compose ps                        # app e rotinas "healthy"
docker compose logs -f rotinas           # deve mostrar a agenda carregada
```

### 2.6 Proxy reverso (exemplo nginx)

```nginx
server {
    listen 443 ssl http2;
    server_name prazos.seudominio.com.br;
    # ssl_certificate ... ; ssl_certificate_key ... ;

    client_max_body_size 32m;          # guias e PDFs do e-Contínuo até 30 MB
    proxy_read_timeout 300s;           # OCR de PDF escaneado pode levar alguns segundos

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;   # obrigatório: bloqueio de força bruta por IP
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

O `docker-compose.yml` já publica a porta só em `127.0.0.1:3000`: só o proxy (no mesmo servidor) acessa o
sistema. Se o proxy estiver em outra máquina, troque pelo IP interno, nunca `0.0.0.0`.

---

## 3. Variáveis de ambiente

Todas ficam no `.env.producao` (modelo comentado em `env.producao.example`).

| Variável | Obrigatória | Para quê |
|---|---|---|
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD` | sim | Conexão com o MySQL. `DATABASE_NAME` é sempre `prazos_entregas` |
| `AUTH_SECRET` | sim | Assina as sessões de login. Trocar desloga todo mundo |
| `CHAVE_CIFRA` | recomendada | Cifra senhas SMTP e segredos de 2FA. **Nunca troque.** Vazia = usa o `AUTH_SECRET` |
| `AUTH_URL`, `APP_URL` | sim | Endereço público (https://…), usado no login e nos links dos e-mails |
| `AUTH_TRUST_HOST` | sim atrás de proxy | `true` |
| `FILES_DIR` | já no compose | Pasta dos anexos (`/dados/arquivos`, volume `arquivos`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM_NAME`, `MAIL_FROM_ADDRESS` | sim, para e-mail | Sem SMTP nenhuma rotina de envio manda nada, e o log diz isso |
| `ALERTA_EMAIL` | recomendada | Recebe os avisos das rotinas (falha e atraso) quando a lista em Sistema › Rotinas estiver vazia |
| `SAUDE_TOKEN` | opcional | Exige `?token=` no `/api/saude` (monitor externo) |
| `BACKUP_DIR`, `BACKUP_DIAS` | não | Pasta (`/backups`) e retenção (padrão 14 dias) |
| `OCR_IDIOMA`, `OCR_TESSERACT`, `OCR_PDFTOPPM` | não | Padrões: `por`, `tesseract`, `pdftoppm` |
| `ROBO_PASTA`, `ROBO_ESCRITORIO_ID`, `ROBO_BAIXAR`, `ROBO_ENVIO` | não | Robô de guias numa pasta do servidor (seção 4.3, rotina 9) |
| `TZ` | já no compose | `America/Sao_Paulo` |

---

## 4. Agendamentos (cron)

As rotinas agendadas fazem o sistema funcionar sozinho: geram as demandas do mês, enviam as guias da fila,
avisam clientes e fazem o backup. **Se o cron parar, o sistema continua abrindo normalmente, mas deixa de
gerar demandas e de enviar e-mails, sem nenhum erro na tela.** Por isso esta seção é longa: leia toda.

### 4.1 Como uma rotina é executada

```
cron (contêiner rotinas, horário de Brasília)
  └─ /app/docker/rodar-rotina.sh <rotina> <tempo-limite>         (como usuário node)
       1. carrega as variáveis do contêiner (/run/prazos/rotinas.env)
       2. flock -n /var/lock/prazos/<rotina>.lock  → se a anterior ainda roda: registra "PULADA" e sai (código 0)
       3. timeout <tempo-limite> node …/tsx scripts/<rotina>.ts
            └─ executarRotina()                                   (src/lib/rotinas.ts)
                 a. grava "rodando" em rotinas_execucoes
                 b. GET_LOCK no MySQL  → se outra cópia (outro contêiner, botão na tela) roda: "pulada"
                 c. faz o trabalho de todos os escritórios
                 d. grava "ok" + resumo, ou "erro" + detalhes, e manda e-mail para ALERTA_EMAIL
       4. tudo vai para /var/log/prazos/rotinas.log  (→ docker compose logs rotinas)
```

São três proteções independentes:

| Proteção | Onde | Protege contra |
|---|---|---|
| `flock -n` | `docker/rodar-rotina.sh` | Uma execução demorada encavalar com a próxima no mesmo contêiner |
| `GET_LOCK` do MySQL | `src/lib/rotinas.ts` e a fila de envio | Duas cópias em contêineres ou servidores diferentes, e o cron rodando junto com o botão "Forçar envio" |
| `timeout` | `docker/rodar-rotina.sh` | Rotina pendurada (SMTP sem resposta, banco fora) segurando a trava para sempre |

As duas travas são liberadas pelo sistema operacional e pelo MySQL se o processo morrer. Não existe "trava
presa" para apagar à mão.

**Códigos de saída** do `rodar-rotina.sh`, no log:

| Código | Significado |
|---|---|
| 0 | OK, ou PULADA porque a anterior ainda rodava |
| 1 | A rotina deu erro (o detalhe está nas linhas anteriores do log e na tela Rotinas) |
| 2 | Nome de rotina inválido |
| 3 | Faltou o arquivo de variáveis (o contêiner não subiu pelo `rotinas-entrypoint.sh`) |
| 124 / 137 | Passou do tempo limite e foi encerrada |

### 4.2 Agenda completa

O arquivo `docker/crontab` vira `/etc/cron.d/prazos` quando o contêiner sobe:

```cron
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
MAILTO=""

# m   h     dia mês sem  usuário  comando
*     *     *   *   *    node     /app/docker/rodar-rotina.sh vigia 55
30    0     *   *   *    node     /app/docker/rodar-rotina.sh gerar-demandas 3600
0     1     *   *   *    node     /app/docker/rodar-rotina.sh gerar-processos 3600
*/15  6-20  *   *   1-6  node     /app/docker/rodar-rotina.sh enviar-fila 840
15    7     *   *   *    node     /app/docker/rodar-rotina.sh relatorio-certificados 1800
30    7     *   *   *    node     /app/docker/rodar-rotina.sh avisar-certificados 1800
0     8     *   *   *    node     /app/docker/rodar-rotina.sh cobrar-documentos 1800
30    8     *   *   *    node     /app/docker/rodar-rotina.sh lembrar-vencimentos 1800
0     7     *   *   1    node     /app/docker/rodar-rotina.sh planejamento-semanal 1800
0     23    *   *   *    node     /app/docker/rodar-rotina.sh backup 7200
#*/5  *     *   *   *    node     /app/docker/rodar-rotina.sh robo-guias 280
```

Como ler uma linha: `minuto hora dia-do-mês mês dia-da-semana usuário comando`.
Exemplos: `*/15 6-20 * * 1-6` = a cada 15 minutos (:00, :15, :30, :45) das 06:00 às 20:45, de segunda (1) a
sábado (6). `0 7 * * 1` = segunda-feira às 07:00. O último número de cada linha é o tempo limite em segundos.

| # | Rotina | Quando | Tempo limite | Manda e-mail? | Rodar 2× duplica? | Alerta de atraso na tela |
|---|---|---|---|---|---|---|
| 0 | `vigia` | a cada minuto | 55 s | só avisos de atraso | não | sem sinal há 5 min = "Agendador parado" |
| 1 | `gerar-demandas` | todo dia 00:30 | 60 min | não | não | 26 h sem sucesso |
| 2 | `gerar-processos` | todo dia 01:00 | 60 min | não | não | 26 h |
| 3 | `enviar-fila` | a cada 15 min, 06:00–20:45, seg–sáb | 14 min | **sim** (guias) | não | 40 h |
| 4 | `avisar-certificados` | todo dia 07:30 | 30 min | sim | não | 26 h |
| 4b | `relatorio-certificados` | todo dia 07:15 | 30 min | sim (administradores) | não | 26 h |
| 5 | `cobrar-documentos` | todo dia 08:00 | 30 min | sim | não | 26 h |
| 6 | `lembrar-vencimentos` | todo dia 08:30 | 30 min | sim | não | 26 h |
| 7 | `planejamento-semanal` | segunda 07:00 | 30 min | sim (equipe) | não | 7 dias + 2 h |
| 8 | `backup` | todo dia 23:00 | 120 min | não | não (cria outro arquivo) | 26 h |
| 9 | `robo-guias` | opcional, a cada 5 min | 4 min 40 s | depende da configuração | não | — |

**Por que estes horários:**
- **Rotinas 1 e 2** rodam de madrugada: quando a equipe chega, as demandas e os processos do dia já existem.
- **Rotina 3** tem tempo limite de 14 minutos, menor que o intervalo de 15. Assim uma execução nunca encontra
  a anterior viva; e, se encontrar, o `flock` pula.
- **Rotinas 4 a 7** ficam em horário comercial, espaçadas de 30 minutos, para os clientes receberem os
  e-mails de manhã e para não competirem pelo SMTP.
- **Rotina 8**, o backup, roda às 23:00, depois do expediente e antes da geração das 00:30.

### 4.3 O que cada rotina faz

#### 0. `vigia`, a cada minuto
- **Faz três coisas:**
  1. grava o **sinal de vida** do agendador (a tela mostra "Agendador ativo" e o `/api/saude` usa);
  2. executa os pedidos **"Rodar agora"** feitos na tela, cada um num processo separado, pelo mesmo
     `rodar-rotina.sh` do cron, com `flock`, tempo limite e log. Nada roda dentro do site;
  3. manda os **avisos de atraso**: um e-mail quando uma rotina passa do intervalo sem sucesso e outro
     quando normaliza, sem repetir.
- **Não grava** no histórico (seriam 1.440 linhas por dia). Só escreve no log quando faz algo.
- **Pedidos com mais de 1 hora** sem serem executados (vigia fora do ar) são cancelados, para não disparar
  uma rotina muito depois do clique.
- **Se o vigia parar,** o "Rodar agora" e os avisos de atraso param junto. As rotinas agendadas continuam,
  porque cada uma tem sua própria linha no cron. É por isso que existe o monitoramento externo (seção 4.10).

#### 1. `gerar-demandas`, todo dia 00:30
- **Faz:** para cada empresa ativa e cada obrigação ligada a ela, calcula a demanda do mês: competência,
  prazo legal e prazo técnico. O cálculo usa dia útil e feriados (nacionais, estaduais e municipais, cadastrados
  em Feriados). Gera o mês atual e, conforme Configurações › meses de geração, os seguintes.
  Também gera as tarefas esporádicas com data própria por empresa.
- **Não duplica:** o banco tem chave única empresa + obrigação + competência; o que já existe é ignorado.
  Rodar todo dia (e não só no dia 1) pega empresas e obrigações cadastradas no meio do mês.
- **Se não rodar:** a lista de entregas fica sem as demandas novas. O botão "Gerar demandas" na tela faz o mesmo.
- **Depende de:** só do banco.

#### 2. `gerar-processos`, todo dia 01:00
- **Faz:** abre os processos recorrentes (Gestão de processos › Recorrentes) cuja próxima data chegou, a
  partir do modelo, e avança a próxima data.
- **Não duplica:** a próxima data avança logo depois de criar. Se o servidor ficou dias parado, cria as
  ocorrências atrasadas.
- **Depende de:** só do banco.

#### 3. `enviar-fila`, a cada 15 minutos, 06:00–20:45, segunda a sábado (a mais importante)
- **Faz:**
  1. Pega os anexos com envio **agendado** e **pré-agendado** que estão "na fila", mais os **imediatos que
     falharam**.
  2. Agrupa por empresa e departamento, ou só por empresa quando a empresa usa "envio unificado".
  3. Respeita o horário de cada departamento: em Configurações › Departamentos, "no horário" espera a hora
     configurada; "de hora em hora" sai em toda execução. Pré-agendados só saem junto com um agendado do
     mesmo grupo.
  4. Manda **um e-mail por grupo**, com os PDFs anexados e um link de leitura por guia (o "envelope").
  5. Manda também por WhatsApp, se estiver ativo.
- **Falhas:** cada falha soma uma tentativa; o anexo volta para a fila e é tentado de novo nas próximas
  execuções. **Na 5ª falha** vira "Falhou" e aparece em Lista de entregas › Guias enviadas.
- **Não duplica:**
  - o `flock` e o `GET_LOCK("fila-envio")` garantem uma execução por vez;
  - o mesmo `GET_LOCK` também vale para o botão "Forçar envio", que avisa "a fila já está sendo enviada" se o
    cron estiver rodando;
  - cada anexo é marcado "enviado" logo depois do envio.
- **Envio imediato:** o envio na hora continua acontecendo no clique. Se falhar, o anexo vai para a fila
  (antes ficava parado como "falhou") e esta rotina tenta de novo, **sem esperar o horário do departamento**.
- **Depende de:** SMTP configurado. Sem SMTP, registra "SMTP não configurado; nada enviado" e não marca nada.
- **Domingo e madrugada:** nada sai. As guias esperam a primeira execução de segunda às 06:00. Para enviar
  também aos domingos, troque `1-6` por `*` no crontab (seção 4.7).

#### 4. `avisar-certificados`, todo dia 07:30
- **Faz:** para cada certificado digital não renovado, compara os dias até o vencimento com as faixas de
  Configurações (padrão 30, 15 e 5 dias) e manda um e-mail aos contatos da empresa que recebem guias.
- **Não duplica:** cada certificado guarda a última faixa avisada; cada faixa sai uma vez só.
- **Se não rodar num dia:** no dia seguinte avisa a faixa em que o certificado estiver.
- **Depende de:** SMTP.

#### 4b. `relatorio-certificados`, todo dia 07:15
- **Faz:** manda **um e-mail aos administradores ativos** (no e-mail do login) com os certificados
  **vencidos** e os que **vencem em até N dias**. O N é 5 por padrão e se muda em Certificados › Relatório
  diário aos administradores, onde também dá para desligar o relatório ou enviá-lo na hora.
- **Se não houver nenhum certificado nessa situação:** não manda nada e registra isso na tela Rotinas.
- **Não duplica:** guarda a data do último envio, então rodar de novo no mesmo dia não reenvia. O botão
  "Enviar relatório agora" manda mesmo assim.
- **Depende de:** SMTP e de administradores com e-mail válido no login.

#### 5. `cobrar-documentos`, todo dia 08:00 (AC Docs)
- **Faz:** cria as cobranças de documentos do mês (as matrizes do AC Docs aplicadas às empresas) e manda
  lembretes dos documentos ainda não enviados pelo cliente, respeitando o intervalo mínimo entre lembretes.
- **Não duplica:** há chave única na cobrança e data do último lembrete.
- **Depende de:** SMTP.

#### 6. `lembrar-vencimentos`, todo dia 08:30
- **Faz:** pega as guias **enviadas e ainda não abertas** pelo cliente que vencem dentro de X dias
  (Configurações › Regras gerais) e manda um lembrete por empresa. Pula empresas com envio bloqueado.
- **Não duplica:** cada anexo é marcado "lembrete enviado".
- **Depende de:** SMTP, e de a rotina 3 já ter enviado a guia.

#### 7. `planejamento-semanal`, segunda 07:00
- **Faz:** manda a cada usuário que ativou "planejamento por e-mail" (Painel › Personalizar) a lista de
  demandas da semana e das atrasadas.
- **Não duplica:** cada usuário guarda a semana do último envio. Rodar de novo na mesma semana não manda outra
  vez. O botão "Enviar o meu planejamento" na tela continua mandando sempre que clicado.
- **Depende de:** SMTP.

#### 8. `backup`, todo dia 23:00
- **Faz:** grava em `./backups` (no servidor):
  - `banco-AAAA-MM-DD_HHMM.sql.gz`: o banco inteiro (estrutura e dados), compactado;
  - `anexos-AAAA-MM-DD_HHMM.zip`: todos os arquivos (guias, documentos, logos).
- **Retenção:** apaga os arquivos com mais de `BACKUP_DIAS` dias (padrão 14). Também limpa o histórico de
  rotinas com mais de 90 dias.
- **Segurança do arquivo:** cada arquivo é gravado primeiro como `.parcial` e só ganha o nome final quando
  termina. Um backup interrompido nunca parece completo.
- **Importante:** o backup fica no mesmo servidor. **Copie para fora** (seção 5.2).

#### 9. `robo-guias`, opcional
- Só serve se as guias forem salvas numa pasta montada no contêiner (`ROBO_PASTA`). O normal é usar o agente
  e-Contínuo no Windows (seção 6), que não precisa desta rotina.
- Para ativar:
  1. monte a pasta no serviço `rotinas` do compose;
  2. defina `ROBO_PASTA`;
  3. tire o `#` da linha no `docker/crontab`;
  4. faça o rebuild (seção 4.7).

### 4.4 Fuso horário (não pule)

- O contêiner `rotinas` roda com `TZ=America/Sao_Paulo` e `/etc/localtime` de Brasília. O `rotinas-entrypoint.sh`
  confirma isso a cada inicialização. **O cron usa esse relógio**: `30 0 * * *` é 00:30 em Brasília.
- O banco grava datas em UTC. O sistema converte para Brasília na tela e nos cálculos de "hoje". Não mude o
  fuso do MySQL.
- O Brasil está sem horário de verão desde 2019. Se voltar, o `tzdata` da imagem precisa ser atualizado
  (rebuild com `docker compose build --pull`).
- Para conferir:

  ```bash
  docker compose exec rotinas date                         # deve mostrar -03
  docker compose exec rotinas cat /etc/timezone            # America/Sao_Paulo
  ```

### 4.5 Variáveis de ambiente no cron

O cron **não repassa** as variáveis do contêiner para os comandos. Sem tratamento, as rotinas rodariam sem
senha do banco. Por isso:

1. O `docker/rotinas-entrypoint.sh` grava as variáveis em `/run/prazos/rotinas.env`, com permissão `640`
   (só root e o usuário `node` leem).
2. O `rodar-rotina.sh` carrega esse arquivo antes de cada execução.

Consequência: **depois de mudar o `.env.producao`, recrie o contêiner** (`docker compose up -d rotinas`).
`restart` não basta, porque não relê o `env_file`.

### 4.6 Logs e monitoramento

**Onde ver:**

| O quê | Comando ou lugar |
|---|---|
| Log ao vivo das rotinas | `docker compose logs -f rotinas` |
| Arquivo de log | `/var/log/prazos/rotinas.log` no contêiner (volume `logs-rotinas`); rotação automática a cada 20 MB, guarda 5 |
| Histórico, último sucesso e atrasos | **Sistema › Rotinas agendadas**, no próprio sistema |
| Alerta de falha | E-mail para `ALERTA_EMAIL` a cada erro |
| Contêiner vivo | `docker compose ps`: o healthcheck do `rotinas` confere se o processo do cron está de pé |

Cada execução escreve uma linha como estas:

```
[2026-12-01 00:30:02] gerar-demandas: OK em 3.4s — Meu escritório: 812 nova(s) de 2140 calculada(s) para 2026-12, 2027-01
[2026-12-01 09:15:00] enviar-fila: PULADA pelo flock: a execução anterior ainda está rodando
[2026-12-01 10:00:41] enviar-fila: ERRO: terminou com código 1 em 40s (detalhes nas linhas acima)
```

**Checklist diário (1 minuto):** abra Sistema › Rotinas agendadas e confira que nenhuma rotina aparece "em
atraso" e que a última execução de cada uma está OK.

### 4.7 Rodar à mão, testar e mudar horários

**Rodar uma rotina agora**, exatamente como o cron roda (com trava, tempo limite e log):

```bash
docker compose exec rotinas su node -s /bin/bash -c "/app/docker/rodar-rotina.sh gerar-demandas"
docker compose exec rotinas tail -n 20 /var/log/prazos/rotinas.log
```

**Testar a instalação inteira** depois de subir. Rode cada uma das que não mandam e-mail e confira na tela
Rotinas:

```bash
for r in gerar-demandas gerar-processos backup; do
  docker compose exec rotinas su node -s /bin/bash -c "/app/docker/rodar-rotina.sh $r"
done
ls -lh backups/
```

**Conferir a agenda que o cron carregou:**

```bash
docker compose exec rotinas cat /etc/cron.d/prazos
docker compose exec rotinas sh -c 'kill -0 $(cat /var/run/crond.pid) && echo cron rodando'
```

**Mudar um horário:**
1. Edite `docker/crontab`, mantendo **uma linha em branco no final**, a coluna `node` e o caminho completo.
2. Recrie: `docker compose build && docker compose up -d rotinas`.
3. Se mudou a frequência de uma rotina, ajuste também `ROTINAS` em `src/lib/rotinas.ts` (campos `cron`,
   `quando` e `alertaAposHoras`). É isso que a tela usa para dizer se a rotina está em atraso.

**Regras do crontab que derrubam agendamentos sem aviso:**
- O arquivo em `/etc/cron.d` precisa terminar com quebra de linha. A última linha sem ela é ignorada.
- Fim de linha do Windows (CRLF) quebra o cron e o bash. O Dockerfile converte, mas cuidado ao editar no
  servidor.
- O nome do arquivo em `/etc/cron.d` não pode ter ponto (`prazos` funciona; `prazos.cron` não).
- O `%` tem significado especial no crontab. Não use em comandos.

### 4.8 Controles na tela (Sistema › Rotinas agendadas)

Só para quem tem permissão de configurações.

| Controle | Como funciona | Proteções |
|---|---|---|
| **Rodar agora** | Registra um pedido; o vigia executa em até 1 minuto, igual ao cron. O resultado aparece em "Pedidos" e no histórico | Confirmação na linha, reforçada nas rotinas que mandam e-mail; trava contra duas cópias; as rotinas de e-mail não reenviam o que já saiu no dia; ignora a pausa porque foi pedido de propósito |
| **Pausar / Retomar** | A rotina continua sendo chamada pelo cron, mas sai como "Pausada" sem fazer nada | Motivo obrigatório; prazo de 4 h, 24 h, 3 dias ou 7 dias, retomando sozinha no fim; faixa amarela no topo para os administradores enquanto durar; pausar o backup pede confirmação extra; rotina pausada continua sendo vigiada e avisa atraso; uma execução já em andamento termina normalmente |
| **Avisos por e-mail** | Destinatários e tipos (erro, atraso) | Se a lista na tela estiver vazia, vale a variável `ALERTA_EMAIL` |

**Horários não se mudam pela tela, de propósito.** Ficam no `docker/crontab` (seção 4.7): permitir que a
aplicação altere o cron do servidor seria uma brecha de segurança.

### 4.9 Sem o contêiner `rotinas` (cron do próprio servidor)

Se preferir o cron do host, remova o serviço `rotinas` do compose e use `crontab -e` no servidor, com o mesmo
`flock`:

```cron
CRON_TZ=America/Sao_Paulo
* * * * *       cd /opt/prazos && flock -n /tmp/prazos-vigia.lock timeout 55 docker compose exec -T app npm run -s vigia >> /var/log/prazos-rotinas.log 2>&1
30 0 * * *      cd /opt/prazos && flock -n /tmp/prazos-gerar-demandas.lock timeout 3600 docker compose exec -T app npm run -s gerar-demandas >> /var/log/prazos-rotinas.log 2>&1
*/15 6-20 * * 1-6 cd /opt/prazos && flock -n /tmp/prazos-enviar-fila.lock timeout 840 docker compose exec -T app npm run -s enviar-fila >> /var/log/prazos-rotinas.log 2>&1
# … uma linha por rotina, com os horários da seção 4.2
```

Aqui o `CRON_TZ` é necessário porque o host normalmente está em UTC. Neste modo, o "Rodar agora"
executa a rotina dentro do contêiner `app` (`npm run <rotina>`), sem o `flock` do shell; a trava do banco
continua evitando duas cópias. O `GET_LOCK` e o registro na tela
continuam funcionando, porque ficam dentro do sistema.

### 4.10 Monitoramento externo (`/api/saude`)

Os avisos por e-mail saem do próprio servidor: se o servidor, o contêiner de rotinas ou o SMTP pararem,
ninguém é avisado. Para cobrir isso, aponte um monitor de fora (Uptime Kuma, Healthchecks.io, Zabbix,
Grafana…) para:

```
https://<AUTH_URL>/api/saude            (ou /api/saude?token=XXXX com SAUDE_TOKEN definido)
```

- **200** `{"status":"ok"}`: banco no ar, agendador com sinal há menos de 5 min e nenhuma rotina atrasada.
- **503** `{"status":"atencao","problemas":[...]}`: o corpo diz o que parou (agendador sem sinal ou qual rotina
  atrasou). Banco fora do ar também dá 503.
- Rotina **pausada** de propósito não derruba a saúde (aparece em `pausadas`).
- Não expõe dados de clientes. Para exigir senha, defina `SAUDE_TOKEN` no `.env.producao`.
- **Configuração sugerida no monitor:** checar a cada 5 minutos e alertar após 2 falhas seguidas.

### 4.11 Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Tela Rotinas: "nunca" em todas | Cron não está rodando, ou a migração 011 não foi aplicada | `docker compose ps`; `docker compose logs rotinas`; `./docker/migrar.sh` |
| "Agendador parado" / pedido "Aguardando" que não sai | O vigia não está rodando (contêiner `rotinas` parado ou migração 013 faltando) | `docker compose ps rotinas`; `docker compose logs rotinas`; `./docker/migrar.sh` |
| Faixa amarela "Rotina pausada" | Alguém pausou uma rotina; o motivo e o prazo aparecem na tela | Retome em Sistema › Rotinas, ou espere o prazo |
| Rotinas rodam 3 h antes ou depois | Fuso errado | Seção 4.4. Confira `date` no contêiner `rotinas` |
| Log: "arquivo de ambiente … não encontrado" | Contêiner subiu sem o entrypoint | Recrie: `docker compose up -d --force-recreate rotinas` |
| Log: `Access denied for user` | Senha do banco errada ou com caracteres especiais | Corrija o `.env.producao` (aspas simples) e recrie o contêiner |
| `enviar-fila` sempre PULADA | Uma execução está pendurada | Espere o tempo limite (14 min). Se repetir, veja SMTP e firewall da porta 587 |
| `enviar-fila` OK mas nada sai | SMTP não configurado ou departamento "no horário" com horário ainda não alcançado | Veja o resumo da execução na tela Rotinas |
| E-mail de alerta não chega | `ALERTA_EMAIL` vazio ou o próprio SMTP falhando | O erro também fica no log e na tela |
| Backup com erro de espaço | Disco cheio | Reduza `BACKUP_DIAS` ou aumente o disco; copie os backups para fora |

---

## 5. Backup e restauração

### 5.1 O que é copiado

A rotina `backup` (seção 4.3, rotina 8) grava todo dia em `/opt/prazos/backups`:
- `banco-*.sql.gz`: o banco inteiro;
- `anexos-*.zip`: todos os arquivos.

Também dá para baixar os dois arquivos na hora pela tela Configurações › Armazenamento.

### 5.2 Copiar para fora do servidor (obrigatório)

Um backup no mesmo disco não protege contra perda do servidor. Adicione no cron **do host**, depois das 23:00:

```cron
CRON_TZ=America/Sao_Paulo
30 23 * * * flock -n /tmp/prazos-offsite.lock rsync -a --delete /opt/prazos/backups/ backup@outro-servidor:/backups/prazos/ >> /var/log/prazos-offsite.log 2>&1
```

O destino pode ser um NAS, outro servidor ou um bucket (`rclone`). Teste a restauração ao menos uma vez por mês.

### 5.3 Restaurar

```bash
# banco (MySQL em contêiner). O dump recria as tabelas: confira o arquivo antes.
gunzip -c backups/banco-2026-12-01_2300.sql.gz | docker compose exec -T -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" db mysql -uroot prazos_entregas

# anexos (para o volume "arquivos")
docker run --rm -v prazos_arquivos:/dados -v "$PWD/backups":/b alpine sh -c "cd /dados && unzip -o /b/anexos-2026-12-01_2300.zip"
docker compose exec -u root app chown -R node:node /dados/arquivos
```

---

## 6. e-Contínuo (agente Windows)

Funciona como no original. Um agente no Windows do escritório vigia a pasta onde o sistema contábil salva os
PDFs e manda cada arquivo ao servidor. O servidor reconhece o documento por template e cuida do resto conforme
a configuração do template:
- liga o documento à obrigação;
- dá baixa na demanda, ou cria a demanda se faltar;
- envia ao cliente;
- devolve ao agente o caminho da cópia local organizada.

- **Configurar:** Sistema › e-Contínuo › Configurar obrigações. Ligue cada template às obrigações do
  escritório. Os templates sem obrigação ficam "Indefinida/Sem uso".
- **Instalar o agente:** Sistema › e-Contínuo › Instalar agente. São 4 arquivos; o `instalar.cmd` não pede
  administrador e cria o atalho de inicialização.
- **Token:** em Configurações › API, crie um token com escopo **escrita**, um por computador.
- **Servidor:** o agente usa `https://<AUTH_URL>/api/v1/robo/documentos`. O proxy precisa aceitar 32 MB e
  300 s (seção 2.6).
- **OCR:** PDFs escaneados são lidos pelo Tesseract em português, já instalado na imagem.

---

## 7. Atualizar para uma nova versão

```bash
cd /opt/prazos
# 1. backup antes de tudo
docker compose exec rotinas su node -s /bin/bash -c "/app/docker/rodar-rotina.sh backup"
# 2. código novo (git pull ou cópia)
# 3. imagem nova
docker compose build --pull
# 4. migrações novas (só aplica as que faltam)
./docker/migrar.sh
# 5. recriar os contêineres
docker compose up -d
docker compose ps && docker compose logs --tail 20 rotinas
```

Faça isso fora dos horários das rotinas: evite 00:20–01:30 e as manhãs das 07:00–09:00.

---

## 8. Segurança

- `.env.producao` e `.env` com `chmod 600`, fora do Git. O `.dockerignore` impede que entrem na imagem.
- Publique a porta 3000 só em `127.0.0.1` e exponha o sistema só pelo proxy com HTTPS.
- MySQL: usuário `prazos_app` só com os privilégios da seção 2.3, sem acesso de fora.
- Troque a senha do `admin` no primeiro acesso. Ative a verificação em duas etapas para os administradores.
- Tokens de API: um por integração ou agente; revogue o que não for mais usado (Configurações › API).
- **Certificados digitais (.pfx):**
  - o arquivo enviado no cadastro fica no banco cifrado com AES-256-GCM (`CHAVE_CIFRA`); a senha só fica
    guardada, também cifrada, se o usuário marcar "Guardar a senha";
  - só administradores (ou quem tem permissão de configurações) baixam o arquivo e veem a senha;
  - cada envio, download, visualização de senha e remoção fica registrado (tabela `certificado_acessos`, com IP);
  - o sistema lê só os dados públicos do certificado: a chave privada não é usada. A exceção é um `.pfx` sem
    MAC, raro, em que ela é aberta na memória só para conferir a senha e apagada em seguida;
  - **perder a `CHAVE_CIFRA` = perder os .pfx guardados.** Guarde-a fora do servidor.
- **Não versione `.env.example` com senhas reais.** O modelo deve ter os valores em branco.
- **WhatsApp:** token, id do número e id da conta são informados em Configurações > Integrações (não no .env). O token fica
  cifrado no banco com a `CHAVE_CIFRA` e a tela mostra só os 4 últimos caracteres. Trocar a `CHAVE_CIFRA` exige informar o token de novo.
- **Proxy reverso:** o nginx precisa enviar `proxy_set_header X-Real-IP $remote_addr;`. O bloqueio de força
  bruta por IP e os logs de acesso usam esse cabeçalho (o `X-Forwarded-For` do cliente é forjável).
- **Login:** 8 tentativas erradas (senha ou código 2FA) em 15 min bloqueiam o login por 15 min; 40 falhas
  do mesmo IP bloqueiam o IP. Para liberar antes, apague as linhas recentes de `login_falhou` desse login
  em `usuario_logs`.
- **Uploads:** o conteúdo é conferido pelos primeiros bytes (não só pelo tipo informado pelo navegador);
  os downloads saem com `Content-Security-Policy: sandbox`.
- **Cabeçalhos HTTP:** CSP, HSTS, `X-Frame-Options`, `nosniff` etc. vêm do `next.config.ts`; não precisa
  repetir no nginx (se repetir, use os mesmos valores).
- **Dependências:** rode `npm audit --omit=dev` a cada atualização. O relatório completo da auditoria está em
  `replica/seguranca.md`.

---

## 9. Desenvolvimento (Windows)

1. **Node.js 20.19 ou mais novo** (`node -v`) e MySQL 8 local.
2. Na pasta do projeto, no PowerShell:

   ```powershell
   Copy-Item .env.example .env.local      # preencha banco, AUTH_SECRET, FILES_DIR, SMTP
   npm install
   npm run auth-secret                    # copie a linha AUTH_SECRET=... para o .env.local
   npm test
   npm run seed                           # só na primeira vez
   npm run dev                            # http://localhost:3000  (admin / admin)
   ```

3. As rotinas rodam à mão do mesmo jeito: `npm run gerar-demandas`, `npm run enviar-fila` etc.
4. **Desempenho no computador local.** `npm run dev` é o modo de desenvolvimento: cada tela é compilada na primeira
   vez que abre (alguns segundos) e o servidor acumula memória com o tempo. É normal ser lento e não reflete a produção.
   - `npm run dev` usa o Turbopack (compila bem mais rápido e gasta menos memória). Se algo estranhar, `npm run dev:webpack`.
   - Reinicie o `npm run dev` se ficar aberto por muitas horas (a memória do modo dev só cresce).
   - Para ver a velocidade real, use o modo produção na sua máquina: `npm run local` (compila tudo uma vez, depois
     `http://localhost:3000` responde como no servidor). Pare o `npm run dev` antes (mesma porta).
   - Windows Defender: coloque a pasta do projeto como exclusão (Segurança do Windows › Proteção contra vírus ›
     Exclusões). Ele examina cada arquivo que o Next gera em `.next` e `node_modules` e deixa tudo mais lento.
   Elas leem o `.env.local` sozinhas (`scripts/_env.ts`).
4. Migrações no MySQL Workbench: abra `replica/migrations/NNN_*.sql` e execute o arquivo inteiro, na ordem.

---

## 10. Estrutura do código

```
src/app/(app)/*            telas internas (entregas, empresas, obrigações, processos, solicitações, e-Contínuo, rotinas…)
src/app/portal/*           portal do cliente
src/app/api/v1/*           API com token (inclui /robo para o agente e-Contínuo)
src/data/*                 camada de dados (toda consulta filtra pelo escritório e pelas permissões da sessão)
src/lib/*                  regras de negócio (prazos, fila de e-mail, OCR, templates do e-Contínuo, rotinas…)
src/lib/rotinas.ts         executarRotina(): trava GET_LOCK, registro em rotinas_execucoes, alerta por e-mail
scripts/*.ts               rotinas do cron (uma por arquivo) e seed
docker/crontab             agenda do cron
docker/rodar-rotina.sh     flock + timeout + log de cada rotina
docker/rotinas-entrypoint.sh  prepara variáveis/fuso e inicia o cron
docker/migrar.sh           aplica schema e migrações que faltam
public/econtinuo/*         agente Windows (instalar.cmd, iniciar.cmd, econtinuo.ps1, econtinuo.json)
replica/schema.sql         schema inicial;  replica/migrations/NNN_*.sql  migrações em ordem
```
