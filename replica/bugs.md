# Bugs e verificações

Teste manual no navegador, 27/11/2026, app rodando em http://localhost:3000 (npm run dev), viewport 1440×900.

## Fluxos verificados

| caso | resultado |
|---|---|
| Login admin/admin → Lista de entregas | ok |
| F01 Nova obrigação: dia 20 em janeiro + "Repetir janeiro" + regime Simples | ok — 12 meses salvos, aviso 2 dias |
| F02 Nova empresa: escolher Simples marca a obrigação padrão sozinho | ok |
| Contato com e-mail na empresa | ok |
| F03 Gerar demandas (nov e dez/2026) | ok — prazos conferidos à mão: 19/11 (antecipou feriado 20/11), 18/12 (antecipou domingo), técnicos 17/11 e 16/12, competências Out e Nov, novembro marcado como atrasada |
| F03 Gerar de novo | ok — 0 novas, sem duplicar |
| Página da demanda: comentário no histórico | ok |
| Enviar por e-mail sem anexo | ok — bloqueia com "Para enviar por e-mail, anexe a guia." |
| Alterar prazo com técnico depois do legal | ok — bloqueia; com datas válidas salva e marca "(alterado)" |
| Baixa com protocolo | ok — Entregue, protocolo e "entregue por" corretos |
| Voltar para pendente com motivo | ok — volta a Atrasada, histórico registra motivo |
| Baixa rápida na lista | ok |
| Dispensa em lote | ok |
| Exportar para Excel | ok — CSV com BOM, ";" e filtros aplicados |
| Telas: feriados, usuários, novo usuário, perfil, configurações, importar, edição de obrigação e empresa | ok — todas carregam (HTTP 200) |
| Feriados nacionais 2026 importados pelo seed | ok — 14 feriados |

## Bugs

| ID | sev. | passos | esperado | obtido | situação |
|---|---|---|---|---|---|
| B01 | S1 | abrir qualquer demanda (`/entregas/1`) | página da demanda | erro "Can't resolve 'nodemailer'" | corrigido: nodemailer 7 conflitava com o next-auth; fixado na versão 6 e `npm install` |
| B04 | S2 | ver o histórico de uma demanda | hora local (16:46) | 3 h atrasada (13:46) nos registros com data automática do MySQL | corrigido: conexão em UTC (`SET time_zone`). Precisa reiniciar o `npm run dev`. Registros criados antes da correção continuam 3 h atrasados |
| B05 | S4 | dispensar em lote a última pendente da página | mensagem de confirmação | barra some junto com a linha, sem mensagem | corrigido: a barra fica visível |
| B02 | S4 | Lista de entregas em janela estreita (~600 px) | cabeçalho em uma linha | botões "Exportar" e "Gerar demandas" quebram em 3 linhas | corrigido: botões não quebram texto e o cabeçalho passa para a linha de baixo |
| B03 | S4 | leitor de tela nos checkboxes de regime (cadastro de obrigação) | nome do regime | anuncia o número do id | aberto |

## Ainda não testado

- **Anexar arquivo e envio por e-mail** (imediato, agendado): a ferramenta de teste não consegue escolher arquivo no seu computador. Teste manual: abra uma demanda pendente, anexe um PDF, escolha "Enviar agora".
- **Importação CSV**: mesmo motivo (upload).
- Usuário colaborador sem permissão de dispensa (precisa criar um usuário e entrar com ele).
