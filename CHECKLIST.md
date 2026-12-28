# Oliva · Checklist antes de entregar

- [x] Conferir se os ícones das ações, dos tipos, dos menus e do editor vêm de **Heroicons**. Usar `@heroicons/react/24/outline` e manter os ícones disponíveis offline. O logotipo do Oliva e os avatares de iniciais são elementos de identidade.
- [x] Conferir seleção por clique e abertura por duplo clique na árvore. Na lista do painel, abrir com um clique. O botão direito abre o menu. Testar a seta de expansão separadamente.
- [x] Verificar que itens e colunas podem ser arrastados diretamente e que nenhum botão ou comando de menu serve para mover. Os nove pontos usam três `EllipsisVerticalIcon` e indicam a possibilidade de arraste.
- [x] Testar reordenação, mudança de coluna, aninhamento, indicação do destino, cancelamento com Esc e persistência. Soltar um item deve manter o painel aberto ou fechado como estava. Em telas de toque, arrastar pelos pontos e navegar pelas abas.
- [x] Revisar o painel com nota vazia e preenchida. Conferir se a barra de formatação cabe no painel e se os botões continuam acessíveis no celular.
- [x] Conferir o + de Heroicons ao lado das ações da coluna, o intervalo de 8 px entre o título e o contador, a barra superior sem o botão Nova coluna e sem o divisor ao lado de Refazer, Ctrl K sem caixa e os 20 px entre a linha do título e a barra.
- [x] Testar criação direta pelo +, foco no título, descarte do rascunho vazio, colagem de listas, edição no painel, troca de tipo pelos dois ícones, duplicação e exclusão.
- [x] Abrir o painel sobre o quadro. Conferir entrada pela direita, fundo escurecido, fechamento por clique fora, X e Esc e preservação da rolagem.
- [x] Conferir o diagrama do Pele acima da lista, com nomes repetidos, mais de um nível, títulos com símbolos e árvores grandes. Navegar por um nó sem conexão e recolher a seção.
- [x] Criar, duplicar e excluir sem reabrir o painel nem remontar a coluna. Testar os efeitos locais e a preferência por movimento reduzido.
- [x] Validar as colunas de 280 px com o painel aberto e fechado, os recuos da árvore e a legibilidade dos textos, ícones e avatares.
- [x] Comparar os cantos do Lisse no computador e no celular sem conexão. Confirmar 60% de suavização onde couber e 50% na barra de 36 px. Verificar os raios das variantes, as sombras, o foco, os separadores do editor e os indicadores de arraste. Manter a árvore e os avatares sem suavização adicional.
- [x] Rodar `npm run build`, `npm test` e `npm run test:browser`. Revisar as capturas geradas antes de atualizar o HTML e o pacote.

Na próxima revisão, desmarque os itens e confirme cada um antes de entregar.

- [x] Medir traços dos Heroicons por tamanho no navegador. Até 16 px usar 2, em 18 px usar 1,8, em 20 px usar 1,7 e a partir de 22 px usar 1,6 na escala de 24 unidades.
- [x] Conferir painel único com título, editor e barra de formatação.
- [x] Conferir Ctrl, Shift, arraste em lote, pai com filho, ordem de colagem, exclusão e histórico.
- [x] Testar toque prolongado, barra contextual e Colar abaixo em 320, 390 e 412 px emulados.
- [x] Salvar, aplicar duas vezes, renomear e excluir um modelo. Verificar independência e backup.
- [x] Verificar cartões offline, duplicação, persistência, restauração e carregamento sob demanda do quadro de vídeo.
- [ ] Validar reprodução com um vídeo autorizado e conexão disponível.

A compilação verifica as fontes dos ícones. Os testes no navegador verificam a interface montada, incluindo o seletor de ícones e o cursor de arraste.

## Interações

- [x] Conferir a resposta visual ao pressionar o marcador e seu estado após recolher a pasta e recarregar a página.
- [x] Percorrer itens e histórico pelas setas sem fechar o painel.
- [x] Conferir os 4 px entre o botão de tipo e o título e os 28 px acima e abaixo das notas.
- [x] Arrastar o painel, inverter o gesto, reabrir durante a saída e repetir com movimento reduzido.
- [x] Mover a mesma linha duas vezes seguidas sem esperar uma animação terminar.
- [x] Fixar uma linha aninhada, conferir a linha ativa no topo e a referência desabilitada na pasta, recolher a pasta, recarregar e desafixar.
- [x] Verificar a busca em 320 e 1158 px, filtro por @, termos combinados, teclado e estado vazio.
- [x] Conferir os Heroicons do cabeçalho a 22 px e o botão de tipo sem fundo.
- [x] Testar o tema inicial do sistema e a persistência da escolha nos dois sentidos, no desktop e em tela móvel emulada.
- [x] Verificar Heroicons, diagrama, barra de notas e ação Novo no painel escuro. Conferir Estrutura sem contagem.

- [x] Conferir destaque, criação em quadro rolável, aplicação direta de modelos, edição do título na coluna, acesso aos modelos pelo botão flutuante e painel lateral, busca compacta e filtro de tipos em `test/polish.mjs`.

- [x] Conferir o status no topo e o alinhamento à esquerda nos dois extremos do quadro em 800, 1158 e 1550 px.

- [x] Conferir abertura por busca, troca por teclado, notas preservadas, editor único, persistência e fechamento de abas em `test/tabs.mjs`.
