# Componentes — Prazos de Entregas

Base acessível: **shadcn/ui (Radix)** + Tailwind v4 com `tokens.css`. Ícones: **Lucide** (ISC). Fonte: **Inter** (OFL) via `next/font`.
Nada de logos, ícones, textos ou cores do original. Todo texto de interface é escrito do zero.
Classes usam só tokens (`bg-surface text-text-muted border-border`), nunca hex.

Telas: S01 shell · S02 lista de obrigações · S03 cadastro de obrigação · S04 lista de empresas · S05 cadastro de empresa · S06 lista de entregas · S07 painel de baixa · S08 histórico · S09 edição de prazo.

---

```
AppShell
  partes     Sidebar + Topbar + área de conteúdo (max --content-max) + rodapé com usuário/escritório
  estados    sidebar expandida (200px) / recolhida (56px, só ícones com tooltip); < lg: sidebar vira drawer
  tokens     bg bg; sidebar bg sidebar, texto sidebar-text; topbar bg surface, borda inferior border
  a11y       <nav aria-label="Menu principal">, <main id="conteudo">, link "Pular para o conteúdo"
  atalhos    F2 Lista de entregas, F3 Empresas, F6 Obrigações (como no original, são padrões de produtividade)
  usado em   todas
```

```
SidebarItem
  variantes  link, grupo com submenu
  estados    default, hover (bg sidebar-active), ativo (bg sidebar-active + barra 3px accent à esquerda), focus-visible, recolhido
  extra      badge numérico (pill, bg danger, on-danger, text-xs) — ex.: solicitações abertas
  a11y       aria-current="page" no ativo; submenu com aria-expanded; tooltip com o rótulo quando recolhido
  usado em   S01
```

```
Button
  variantes  primary (bg accent / on-accent), secondary (bg surface, borda border-input, texto text),
             success (bg success / on-success — "Filtrar", "Salvar baixa"), danger (bg danger / on-danger — "Dispensar"),
             ghost (sem fundo, texto text-muted), icon (quadrado, só ícone)
  tamanhos   sm 28px, md 36px, lg 44px; padding-x 3/4/5
  estados    default, hover (accent-hover / 8% mais escuro), active, focus-visible (anel 2px focus), disabled (opacidade 50%, sem hover), loading (spinner + rótulo mantido)
  tokens     radius md, font sm/600
  a11y       <button> real; icon exige aria-label; loading mantém o rótulo para leitor de tela (aria-busy)
  usado em   S02, S03, S04, S05, S06, S07, S09
```

```
IconAction (ações por linha)
  variantes  baixa-rapida (CheckCircle, success), dispensa-rapida (XCircle, danger), historico (MessageSquare + contador), alterar-prazo (CalendarClock)
  tamanho    28px alvo de clique (ícone 16px)
  estados    default (text-muted), hover (cor da variante), focus-visible, disabled (obrigação "exigir robô" → baixa-rápida desabilitada com tooltip explicando)
  a11y       <button aria-label="Dar baixa rápida em {obrigação} – {empresa}">; dispensa-rapida pede confirmação inline (não usar window.confirm)
  usado em   S06
```

```
SearchInput
  partes     ícone Search, input, botão limpar (X) quando há texto
  estados    vazio, preenchido, focus, desabilitado
  tokens     altura 36px, borda border-input, radius md, placeholder text-muted
  a11y       <input type="search"> com <label> visualmente oculto
  usado em   S02, S04, S06
```

```
FilterBar
  partes     SearchInput + botão "+ Filtros" (abre FilterPanel) + chips de filtros ativos + Limpar + Filtrar
  estados    sem filtro, com filtros (chips), painel aberto
  comportamento  filtros vão para a URL (?q=&status=pendente,atrasada&legalDe=...) → recarregar e compartilhar mantém o filtro
  usado em   S02, S04, S06
```

```
FilterChip
  variantes  filtro ativo (removível)
  estados    default, hover, focus-visible
  tokens     bg surface-alt, borda border, radius pill, text-xs
  a11y       botão de remover com aria-label="Remover filtro {nome}"
  usado em   S06
```

```
StatusToggle (checkbox com cor)
  variantes  pendentes, atrasadas, justificadas, entregues, dispensadas
  estados    marcado, desmarcado, focus-visible
  tokens     quadrado 16px; fundo do rótulo status-*-bg quando marcado
  a11y       <input type="checkbox"> com <label>; grupo em <fieldset><legend>Status</legend>
  usado em   S06
```

```
DateRangeField
  partes     dois inputs de data (de / até) com rótulo
  campos     competência (mês/ano), prazo técnico, prazo legal, entregue/dispensado em
  estados    vazio, preenchido, inválido (até < de → mensagem em danger)
  a11y       <input type="date"> nativo (mês: type="month"); mensagem de erro com aria-describedby
  usado em   S06
```

```
StatusBadge
  variantes  pendente, atrasada, entregue, dispensada, justificada
  extra      marcador de multa: ícone CircleDollarSign 12px cor multa quando obrigação é passível de multa e está atrasada
  tokens     bg status-*-bg, texto status-*-fg, radius sm, text-xs/600, padding 1/2
  a11y       texto sempre presente (cor nunca é a única informação); multa com aria-label="Sujeita a multa"
  usado em   S06, S07
```

```
DataTable
  partes     cabeçalho com ordenação, linhas, contador "N registros · página X de Y", paginação
  estados    carregando (skeleton de 8 linhas), vazio ("Nenhuma demanda com esses filtros." + botão Limpar filtros), erro (mensagem + Tentar de novo), preenchido
  linha      altura mínima --row-height; hover surface-hover; zebra opcional surface-alt
  ordenação  cabeçalho clicável com seta; aria-sort
  a11y       <table> semântica; <caption> oculta; linha expansível com botão aria-expanded
  usado em   S02, S04, S06
```

```
DemandaRow (linha da lista de entregas)
  colunas    obrigação + empresa [código | final do CNPJ] · prazo técnico + StatusBadge · departamento – responsável · prazo legal · competência · protocolo · comentários (contador) · IconActions
  estados    recolhida, expandida (abre BaixaPanel logo abaixo), salvando, salva (flash success 1s), conflito ("Outra pessoa já deu baixa nesta demanda" + recarregar)
  responsivo < md: vira cartão empilhado (obrigação, empresa, status, prazos, ações)
  usado em   S06
```

```
BaixaPanel
  campos     protocolo · anexar arquivo (FileDrop) · enviar por e-mail? (Select: Não / Agora / No horário do departamento / Junto com o próximo envio) · vencimento · mensagem ao cliente · comentário interno / justificativa
  ações      Salvar baixa (success) · Dispensar (danger) · Cancelar (ghost)
  regras     protocolo vazio segue configuração (considera entregue com "OK" ou mantém pendente); "Dispensar" com justificativa obrigatória quando a permissão exigir
  estados    editando, enviando arquivo (barra de progresso), erro de upload (> 30 MB, tipo inválido), salvando, salvo
  a11y       foco vai para o primeiro campo ao abrir; Esc fecha; erros ligados aos campos
  usado em   S07
```

```
FileDrop
  estados    vazio ("Arraste o arquivo ou clique para escolher"), arrastando sobre (borda accent tracejada), enviando (progresso), anexado (nome + tamanho + remover), erro
  regras     máx. 30 MB; PDF, imagem, ZIP, XML
  a11y       <input type="file"> real e acessível por teclado
  usado em   S07, S05 (arquivos da empresa)
```

```
MonthDeadlineSelect (prazo por mês)
  opções     Sem entrega · 1º–20º dia útil · Último dia útil · Dia 1–31
  partes     12 selects em grade (3×4 em desktop, 1 coluna em mobile) + botão "Repetir janeiro em todos os meses"
  estados    default, alterado (ponto indicador), erro
  a11y       cada select com rótulo do mês
  usado em   S03
```

```
Select / Combobox
  variantes  select simples, combobox com busca (empresas, obrigações, usuários)
  estados    default, aberto, focus, desabilitado, erro, carregando opções
  base       Radix Select / cmdk
  usado em   S03, S05, S06, S07
```

```
FormField
  partes     rótulo, controle, dica (text-muted, text-xs), erro (danger, text-xs, ícone)
  estados    default, foco, erro, desabilitado, obrigatório (asterisco + "obrigatório" para leitor de tela)
  usado em   S03, S05, S07, S09
```

```
ResponsavelChip
  variantes  por departamento ("Fiscal · Nome")
  tokens     bg surface-alt, borda border, radius pill, text-xs
  usado em   S04, S05
```

```
Timeline (histórico)
  item       ícone da ação · quem · o quê · quando (data e hora local) · detalhe opcional
  estados    vazio ("Sem movimentações ainda."), carregando, preenchido
  a11y       <ol> com <time datetime>
  usado em   S08
```

```
InlineDateEdit
  partes     data atual → input date + Salvar / Cancelar
  estados    lendo, editando, salvando, erro
  regra      prazo técnico não pode passar do prazo legal (erro inline)
  usado em   S09
```

```
Toast
  variantes  sucesso, erro, info
  comportamento  canto inferior direito, 5s, pausa no hover, botão fechar
  a11y       role="status" (sucesso/info), role="alert" (erro)
  usado em   todas
```

```
Pagination
  partes     « ‹ números › » + "N registros"
  estados    primeira página, meio, última, uma página só (oculta)
  a11y       <nav aria-label="Paginação">, aria-current na página atual
  usado em   S02, S04, S06
```

```
ExportMenu
  itens      Excel · Excel com comentários · PDF lista · PDF lista com comentários
  base       Radix DropdownMenu
  usado em   S06
```

```
EmptyState
  partes     ícone Lucide 32px text-muted, título, frase curta, ação primária opcional
  textos     escritos para este app; nenhum copiado
  usado em   S02, S04, S06, S08
```

## Construção dos primitivos

Os primitivos são montados na rota `/design` logo no início do `replica-build` (passo 1, junto com o esqueleto do app), porque o projeto Next.js ainda não existe. Checklist dessa rota: todos os componentes acima, em todos os estados, em 390px e 1440px, navegação só por teclado, e screenshot salvo em `replica/clone-screens/design.png`.
