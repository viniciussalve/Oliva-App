# Oliva

[Instalador do Oliva 1.0.24 para Windows x64](instalador/Oliva-Setup.exe) · [SHA-256](instalador/Oliva-Setup.exe.sha256)

Para conectar o Codex local, abra **Conectar IA → Autorizar Codex**. Consulte o [guia da conexão assistida](GUIA-IA.md#codex-local-no-windows) para ver os requisitos e a opção manual.

Esta cópia é para instalação manual e não tem assinatura digital. O Windows pode mostrar um aviso. Se você clonou o repositório e recebeu apenas um arquivo de texto, instale o Git LFS e execute `git lfs pull` na raiz.

Um espaço local para organizar ideias em árvores independentes. Abra `dist/index.html` no navegador. O arquivo inclui o código, os ícones e a fonte de reserva, sem dependência de rede para a interface. A versão avulsa Oliva-App.html tem o mesmo conteúdo.

No computador, as setas flutuantes ao lado do **+** alinham a primeira ou a última coluna à esquerda. O indicador de salvamento fica ao lado do nome do espaço. Clique numa coluna para destacá-la. Clique no espaço entre as colunas para voltar à visão geral. O funil abre a busca com os tipos disponíveis. Escolha um tipo e digite para refinar.

## Abas do painel

Use **+** na faixa de abas para buscar outro item. Abrir o mesmo item novamente ativa sua aba. Use as setas do teclado com uma aba em foco para alternar. O × da aba ou Delete fecha apenas aquela aba e preserva o item. O × do cabeçalho, Esc e Concluir recolhem o painel. As abas de itens salvos continuam disponíveis ao reabrir o painel ou recarregar a página. Rascunhos intocados continuam descartáveis.

## Seleção e cópia

Na árvore, Ctrl ou Cmd alterna linhas, inclusive entre colunas. Shift seleciona um intervalo visível na mesma coluna. Esc limpa a seleção. Arraste uma linha selecionada para mover o conjunto. Delete pede uma confirmação para o lote.

- **Ctrl+D** duplica cada ramo abaixo do original. Se pai e filho estiverem selecionados, o ramo é processado uma vez.
- **Ctrl+C** guarda uma cópia local dos ramos na sessão da aba. Clique na linha de destino e use **Ctrl+V** para inserir abaixo, na ordem visual. A posição de um item fixado é a de origem na hierarquia. Cópias chegam sem fixação.
- No celular, toque para abrir e segure para selecionar. Toques seguintes alternam itens. Use a barra superior para copiar, duplicar ou excluir. Depois de copiar, abra as reticências do destino e escolha **Colar abaixo**.
- Uma operação em lote ocupa uma etapa no histórico. A cópia de itens não interfere na área de transferência de texto.

## Modelos

Use o **+** flutuante no canto inferior direito para abrir o painel **Nova coluna**. Clique em um modelo para criar uma coluna preenchida ou escolha **Começar em branco** para digitar o título diretamente no cabeçalho. Enter ou um clique fora confirma o nome. Esc mantém “Sem título”. Nas reticências de uma coluna preenchida, escolha **Salvar como modelo**. A seção **Meus modelos** permite aplicar, renomear e excluir. O backup inclui os modelos e tipos do espaço. Cada aplicação preserva apenas os nomes, tipos, ordem e hierarquia, com identificadores próprios.

## Cartões nas notas

Cole um endereço HTTP ou HTTPS sozinho. O cartão mantém o endereço, permite copiá-lo e abre o site em outra aba. Links dentro de frases continuam no texto. O Oliva não consulta sites em segundo plano. Spotify, GitHub e Figma têm cartões identificados. Outros sites exibem o domínio.

No YouTube, **Carregar vídeo** solicita o player somente após um clique. A exibição depende de conexão e de permissão do serviço, que pode bloquear a incorporação no arquivo local. O endereço permanece disponível. Os testes usaram URLs de exemplo offline, sem reproduzir mídia.

## Primeiro uso

- Abra **Meu espaço** e escolha **Tema escuro** ou **Tema claro**. O Oliva segue a preferência do sistema até você escolher um tema. A escolha fica neste navegador, separada do backup.

- O marcador move a linha para o topo da coluna, inclusive quando a pasta de origem está recolhida. Se for um subitem, uma referência esmaecida no grupo indica a posição original. Ela não aceita cliques e não altera a contagem. Ao desafixar, a linha volta à posição de origem. Duplicar mantém a cópia sem marcador.
- Digite `@` na busca e escolha um tipo pelo mouse ou pelas setas e Enter. Combine o filtro com palavras do título ou da nota, como `@pessoa marina`. Os tipos personalizados também aparecem nas sugestões.
- O antigo tipo Equipe passa a Item ao abrir espaços e backups antigos. Os dados dos itens são mantidos.
- No painel, as setas percorrem o histórico e, quando ele acaba, os itens visíveis da coluna. Fora dos campos de edição, use Alt + ← ou Alt + →.
- Arraste a parte livre do cabeçalho para a direita para fechar o painel. Inverta o gesto antes de soltar para mantê-lo aberto.

O exemplo inicial contém três colunas editáveis. Para iniciar um espaço vazio, abra **Meu espaço → Começar em branco**. O Oliva confirma a ação antes de remover o conteúdo. A exclusão de um item inclui os seus descendentes.

- Na árvore do computador, clique para selecionar e use duplo clique ou Enter para abrir os detalhes. Na lista do painel, um clique abre o subitem. O botão direito abre o menu de ações. Use as setas para navegar no menu e Esc para sair.
- No celular, toque no nome para abrir as notas e use Voltar ou Concluir para retornar à árvore. A seta da linha abre e fecha o ramo. As reticências na árvore dão acesso às ações do item em telas de toque.
- Use o **+** no cabeçalho de cada coluna para adicionar um item. No celular, também há o atalho **Novo item**. Uma lista colada com tabulações ou espaços preserva a hierarquia. Para criar um filho, escolha **Adicionar subitem** no menu do item ou **Novo** no painel.
- O painel entra pela direita sobre o quadro. Para fechar, clique no fundo escurecido, no X ou pressione Esc. No computador, ainda dá para arrastar entre a lista do painel e o quadro.
- Em **Estrutura**, clique no nome de um subitem no diagrama ou na lista para abrir os detalhes dele. Em diagramas maiores, role dentro da figura. Acima de 80 descendentes, o desenho resume os primeiros 32 filhos diretos, indica quantos outros há e mostra a contagem dos ramos. A lista de filhos permanece completa.
- Duplicar mantém o estado dos ramos recolhidos e insere a cópia logo após o original. As animações de adição, cópia, remoção e abertura do painel respeitam a preferência do sistema por movimento reduzido.
- O botão **+** abre o painel com o título em foco. Digite o nome ali e pressione Enter para escrever uma nota. Fechar sem editar descarta o rascunho. Alterar o tipo ou escrever uma nota também salva o item, mesmo sem nome. No cabeçalho de um item salvo, use os ícones para duplicar ou excluir.
- No cabeçalho do rascunho, use **Copiar existente** para reutilizar um item de qualquer coluna. As cópias mantêm o nome e são independentes, inclusive nos subitens.
- O tipo é opcional. Use **Item** como classificação genérica. Clique no ícone ao lado do título ou na árvore para escolher um tipo no menu flutuante. Os tipos personalizados ficam disponíveis em todo o espaço.
- Em **Criar tipo**, escolha um dos 18 atalhos ou abra **Heroicons (316)** para buscar por nome em português ou inglês. A coleção de contorno fica disponível offline. Enter seleciona o primeiro resultado da busca.
- Arraste o item pelo nome, pelo ícone ou pelo espaço livre na linha. Solte na borda superior ou inferior de outro item para reordenar, no centro para aninhar ou em uma área vazia da coluna para deixá-lo na raiz. Para mudar a ordem das colunas, arraste o cabeçalho ou a linha em **Gerenciar colunas**. Esc cancela o arraste.
- Os nove pontos indicam onde é possível arrastar. No celular, comece o arraste do item pelos pontos para manter o restante da linha livre para rolagem. Solte sobre outra aba para mudar de coluna.
- As notas aceitam texto formatado, listas, tarefas, links, imagens e anexos de até 10 MB por arquivo. Use as reticências da barra de formatação no celular. Toque em um link para abri-lo, alterá-lo ou removê-lo.
- Uma busca considera todas as colunas e pesquisa nomes, tipos e texto das notas. Os arquivos de exemplo representam itens que podem receber anexos.

## Dados

As alterações ficam no IndexedDB do navegador. O salvamento não depende de conta ou servidor. Para retomar, use o mesmo arquivo ou endereço, dispositivo, perfil e navegador. Uma janela privada, outro endereço ou a remoção dos dados do navegador podem impedir o acesso ao conteúdo anterior. Use uma aba para edição. Se outra aba modificar a versão salva, o aplicativo avisa e permite exportar a cópia local para evitar sobrescrever o trabalho alheio.

Para transferir seu espaço, use **Meu espaço → Exportar backup** e, no outro dispositivo, **Importar backup**. A importação substitui o espaço após confirmação. Exporte o espaço atual antes de importar outro. O backup JSON contém também os anexos, sem criptografia. Desfazer e refazer são recursos da sessão atual. Não há sincronização automática.

## Celular

A interface muda para uma coluna por vez, com abas, ações inferiores, formulários na parte inferior e detalhes em tela inteira. No celular, use um navegador que execute o HTML. Alguns visualizadores de arquivos abrem apenas uma prévia. Para testar na mesma rede Wi-Fi privada com Node.js 22 no computador, descompacte o pacote e, no PowerShell dentro da pasta, rode:

```powershell
$env:HOST = "0.0.0.0"
node serve.mjs
```

Abra o endereço HTTP do computador no celular, com a porta 4173, por exemplo `http://192.168.1.10:4173`. Use o IPv4 real do computador. O servidor entrega apenas o aplicativo, sem compartilhar os dados do navegador. Interrompa com Ctrl+C. Não exponha esse servidor na internet. Também é possível servir apenas a pasta dist em uma hospedagem estática privada.

## Atalhos

Fora de campos de edição, N cria um item e Ctrl/Cmd + K abre a busca. Ctrl/Cmd + Z desfaz e Ctrl/Cmd + Shift + Z refaz. Com o nome da linha em foco, use as setas verticais para navegar, as horizontais para abrir ou recolher, F2 para renomear e Insert para adicionar um filho. No editor, use Ctrl/Cmd + K para links.

## Desenvolvimento

No Windows x64, execute `npm ci` e `npm ci --prefix pack` na raiz para instalar as dependências. Depois, `npm run build:desktop` recompila a interface e gera o instalador. Consulte os [requisitos de assinatura e distribuição](pack/README.md).

Use nomes em inglês no código e mantenha os textos da interface em português. Use `camelCase` para funções, variáveis e propriedades, `PascalCase` para componentes React e `kebab-case` para arquivos de código, classes e variáveis CSS. Mantenha o prefixo `ol-` nas classes dos componentes compartilhados. Use o sufixo `.test` antes da extensão nos testes com `node:test`. Preserve os nomes definidos por bibliotecas, protocolos e formatos de dados salvos.

Use Node.js 22 e npm. O arquivo compilado já está em dist. Para editar, execute `npm ci`, depois `npm run build` e `npm start`. O servidor padrão é restrito a `127.0.0.1:4173`. Após editar o código, compile e reinicie o servidor. O aplicativo usa React, Tiptap, Heroicons, Segoe UI e Inter como alternativa.

- `src/model.js` contém os tipos, dados de exemplo, operações de árvore e validação do backup.
- `src/storage.js` cuida do armazenamento local e do controle de versão entre abas.
- `src/icons.js` reúne os nomes em português e os atalhos dos [Heroicons](https://heroicons.dev/), com os componentes de contorno do pacote `@heroicons/react`.
- `src/main.jsx`, `src/board.jsx`, `src/ui.jsx` e `src/editor.jsx` implementam o espaço, a árvore, as janelas e as notas.
- `src/move.jsx` controla o arraste, a indicação do destino e a rolagem automática.
- `src/diagram.jsx` usa o [Pele](https://github.com/obsidianmd/pele) 1.13.0 para gerar o diagrama localmente. O desenho usa os títulos e as relações entre os itens. Cada ocorrência recebe um identificador próprio, inclusive quando os nomes se repetem.
- `src/motion.js` anima as linhas afetadas pela operação. O quadro e o painel mantêm suas posições.
- `src/corners.js` e `src/corners.css` aplicam o [Lisse](https://corne.rs/) às superfícies e aos botões. O pacote `@lisse/core` está incluído no HTML para uso offline. Os componentes usam os raios definidos nos estilos e até 60% de suavização. A barra de formatação de 36 px de altura mantém o raio de 12 px e usa 50%. A árvore, os avatares e o contorno reto do painel permanecem como antes.
- `src/oliva.jsx` e `src/oliva.css` trazem as peças do Storybook. Os estilos do aplicativo estão em `app.css` e `interaction.css`.

## Verificação

Siga a [checklist de entrega](CHECKLIST.md). A compilação confere a origem dos ícones e os testes visuais verificam os ícones exibidos. Arraste pelo nome ou pelo cabeçalho da coluna. No celular, arraste o item pelo ícone de tipo. Clique na linha vertical para recolher o grupo.

Execute `npm test` para os testes do modelo. `npm run test:browser` usa o Edge instalado e o Playwright para testar o arquivo compilado. Para outro Chromium, forneça o caminho em BROWSER_PATH. Para rodar os fluxos móveis no WebKit, instale o navegador com `npx playwright-core install webkit` e defina a variável de ambiente ENGINE como webkit antes de rodar o teste. O teste do WebKit usa um servidor temporário restrito ao computador. O script `node test/visual.mjs` gera capturas para inspeção.

O teste `node test/feel.mjs` cobre pressão, fixação, navegação, espaço das notas e gestos interrompidos. O teste `node test/menus.mjs` verifica os cliques esquerdo e direito, os atalhos do teclado e o posicionamento dos menus. O teste `node test/handles.mjs` cobre arraste direto na árvore, no painel e nas colunas, cancelamento, toque e persistência da ordem.

O teste `node test/panel.mjs` cobre a sobreposição, a estabilidade do quadro, a navegação do diagrama, os títulos repetidos, as árvores grandes e as animações locais com e sem movimento reduzido.

O teste `node test/corners.mjs` abre o HTML sem rede, compara as curvas com a geometria gerada pelo Lisse e confere a adaptação ao tamanho da tela. Em navegadores sem suporte ao recorte por caminho, os componentes usam os cantos arredondados originais.

Os testes de base cobrem telas de 320 × 620, 390 × 844 e 412 × 915 px com toque emulado, rotação e altura reduzida em Chromium e WebKit, além da versão desktop no Edge. O teste adicional `test/flows.mjs` verifica seleção, arraste em lote, modelos, cartões, backup e toque emulado no Edge. A emulação não reproduz todas as variações de teclados virtuais, gestos do sistema ou particularidades de aparelhos físicos.
