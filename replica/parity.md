# Paridade — réplica × Acessórias

> **Atualização 27/11/2026, 17h:** o placar de 93% abaixo media **só o módulo de prazos de entregas**, no nível de detalhe do primeiro recon.
> O recon do sistema inteiro (`recon-completo.md`, 119 funcionalidades) dá **22% de cobertura**: 13 de 47 essenciais feitas, 8 parciais.
> Veredito para o sistema inteiro: **ainda não substitui o Acessórias**. Fases em `recon-completo.md`.

## Placar anterior (só prazos de entregas)

27/11/2026. Base: `replica/features.csv` e os testes de `replica/bugs.md`.

## Placar

| | |
|---|---|
| **Paridade de funcionalidades** | **93%** (peso: essencial 3, desejável 2, opcional 1; parcial vale metade) |
| Essenciais | **25 de 25** feitas |
| Desejáveis | 7 de 10 feitas, 3 parciais |
| Opcionais | 2 de 8 feitas |
| Fora do escopo (não contam) | robô e-Contínuo, área do cliente / app |
| Bugs S1/S2 abertos | 0 (B01 e B04 corrigidos e conferidos no navegador) |

Por área, da mais fraca para a mais forte: Entregas 90% · Empresas 95% · Obrigações 96% · Sistema 100%.

## Layout

Comparação feita a olho, não por imagem: as telas do original têm dados reais de clientes, e por isso não foram salvas. A estrutura confere com o original:

- menu escuro à esquerda, com atalhos F2, F3 e F6;
- linha da lista com obrigação e empresa [código | final do CNPJ], prazo técnico + status colorido, departamento · responsável, prazo legal + competência, protocolo e ações (✓ e ✗);
- checkboxes de status coloridos;
- cadastro de obrigação com os 12 meses em grade.

As cores e os ícones são diferentes de propósito.

## Comportamento

| fluxo | original | réplica | decisão |
|---|---|---|---|
| Baixa com guia | a linha se expande ali mesmo, na lista | abre a página da demanda (1 clique a mais para voltar) | **manter por enquanto**; abrir um painel na própria linha é melhoria futura |
| Baixa rápida / dispensa rápida | 1 clique; a dispensa não pede confirmação | 1 clique na baixa; a dispensa pede confirmação ("Dispensar? Sim/Não") | **manter**: evita dispensa por engano |
| Envio de guia | lista de opções | opções visíveis + botão "Enviar por e-mail" em cada arquivo, que também serve para reenviar | **manter** (melhor que o original) |
| Histórico da demanda | balão com contador | contador na lista + linha do tempo na página, com comentários | igual |
| Exportação | Excel e PDF | CSV que o Excel abre direto; PDF pelo imprimir do navegador | gerar .xlsx nativo e PDF em uma próxima rodada |
| Leitura da guia pelo cliente | envelope azul/vermelho | não tem | falta (opcional) |

## Veredito

**Pronto para uso interno**: todas as essenciais feitas, paridade acima de 80% e nenhum bug S1 ou S2 aberto.

Antes de colocar a equipe para usar:
1. Testar a **importação de empresas por CSV** com uma planilha real (não foi testada pelo navegador).
2. Criar um **usuário colaborador** e testar com ele: sem acesso a Configurações, Usuários ou alteração de prazo, e com a permissão de dispensa respeitada.
3. Trocar a senha do `admin` e apagar os dados de teste (EMPRESA TESTE LTDA / DARF Teste).

## Próximos 5 itens (por valor)

1. **Painel de baixa dentro da lista** (sem trocar de página): é o fluxo mais usado do dia.
2. **Exportação .xlsx nativa e PDF da lista.**
3. **Tarefa agendada com recorrência própria** (ex.: renovação de certificado a cada 12 meses).
4. **Rastreio de leitura da guia** (link com token no e-mail).
5. **Consulta de CNPJ na BrasilAPI** no cadastro da empresa.
