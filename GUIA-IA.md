# Oliva para Windows x64

## Trazer seu quadro

1. Abra o Oliva no navegador e exporte o backup em **Meu espaço**. Guarde uma cópia.
2. Execute **Oliva-Setup.exe**. Esta versão não tem assinatura digital e o Windows pode exibir um aviso.
3. No primeiro acesso, escolha **Importar backup**. A importação substitui o quadro do aplicativo. Confira as colunas e as notas antes de continuar. Tema, abas abertas e histórico de desfazer ficam fora da transferência.

O aplicativo e o navegador mantêm dados separados. A conexão MCP funciona no aplicativo desktop. Mantenha o Oliva aberto ao usar o agente.

## Conectar um aplicativo de IA

### Codex local no Windows

1. Abra **Conectar IA** e confira a coluna de destino e os dados que o Codex poderá ler.
2. Clique em **Autorizar Codex**. O Oliva usa a CLI do Codex instalada no Windows para cadastrar o servidor local `oliva` no perfil do usuário. A credencial é protegida pelo Windows para a conta atual. O comando e o arquivo de configuração recebem apenas o caminho da credencial protegida.
3. Mantenha o Oliva aberto e reabra o Codex se necessário. Alguns clientes iniciam a conexão apenas no primeiro pedido. **Aguardando Codex** indica que o cadastro foi feito. **Conectado** indica que o Oliva autenticou a conexão.

Se a CLI não estiver disponível no PATH do Oliva, reabra o Oliva após instalá-la ou use **Configuração manual**. Se já houver uma entrada `oliva`, confira o cadastro no Codex. O Oliva não substitui uma entrada existente. Use o mesmo perfil local nos dois aplicativos. A conexão assistida não configura o Codex em outra máquina ou no WSL.

Ao confirmar **Revogar**, o Oliva encerra o acesso e tenta remover a configuração assistida do Codex. Se a entrada foi alterada ou a CLI estiver indisponível, confira o perfil manualmente. A revogação descarta um rascunho em andamento e preserva propostas já entregues para revisão.

### Plugin local do ChatGPT Desktop para Windows

Use o mesmo perfil do Windows nos dois aplicativos e uma versão do ChatGPT Desktop com suporte a catálogos pessoais. O instalador do Oliva 1.0.27 inclui o plugin em prévia e o Node.js necessário para executá-lo.

1. No Oliva instalado, abra **Conectar IA → Configurar ChatGPT**. O Oliva coloca o plugin no catálogo pessoal e protege a chave no Windows. Se já autorizou pelo Oliva e falta o plugin, use **Adicionar plugin ao catálogo pessoal**.
2. Reabra o ChatGPT Desktop. No diretório de plugins, escolha o catálogo indicado no Oliva e clique em **Instalar** no Oliva. Se você ainda não tinha um catálogo pessoal, procure **Oliva local**.
3. Selecione uma coluna e mantenha o Oliva aberto. Em uma nova conversa local do ChatGPT Desktop, habilite o plugin Oliva e peça “Liste os itens da coluna em foco”. O estado passa de **Aguardando ChatGPT** para **Conectado** após autenticação. O texto consultado pode ser enviado ao ChatGPT.
4. Para desconectar, use **Conectar IA → Revogar**. O Oliva remove a chave assistida se ela continuar inalterada. Para desinstalar o plugin, use o diretório no ChatGPT.

O cadastro usa o [catálogo pessoal do ChatGPT](https://developers.openai.com/plugins/build/plugins) em `~/.agents/plugins/marketplace.json` e mantém os arquivos do plugin em `~/.codex/plugins/oliva-local/`. O Oliva preserva as demais entradas e não modifica o cache do ChatGPT. Se houver outra entrada chamada Oliva, confira a origem antes de usar **Já tenho o plugin. Apenas autorizar**.

O Oliva 1.0.26 publicado usa a [instalação manual do kit](plugin/LEIA-ME.txt), que requer Node.js 22 ou posterior no PATH. Se já autorizou pelo kit, continue usando a conexão existente. Para trocar, revogue o cliente e execute a opção de remoção do kit antes de autorizar de novo. O Oliva preserva chaves anteriores.

Para gerar os arquivos na raiz do projeto com as dependências da raiz e de `pack` instaladas, execute `npm run test:plugin`. A pasta `pack/release/chatgpt` recebe o kit com catálogo local, o ZIP independente do plugin e as somas SHA-256. Use apenas o ZIP independente em uma futura submissão. O diretório público exige aprovação prévia para [plugins locais](https://developers.openai.com/plugins/deploy/desktop-only).

### URL local no Oliva 1.0.27

Para clientes instalados no mesmo computador que aceitam **Streamable HTTP** e **Bearer token**.

1. Abra **Conectar IA → Configuração manual → URL local**. Informe o nome do cliente e selecione **Gerar configuração**.
2. No cliente, escolha Streamable HTTP. Copie a **URL do servidor** e o **Token Bearer** nos campos correspondentes. Se o cliente pedir cabeçalhos, use `Authorization: Bearer <token>`. Nunca inclua o token na URL ou em uma conversa.
3. Com o Oliva aberto, solicite a lista de ferramentas e confira **Acesso autenticado**. Clique em **Concluir**. A indicação de acesso recente dura um minuto. Se perder o token, revogue o acesso e gere outro.
4. Selecione uma coluna no Oliva e peça uma consulta. A autorização cobre a coluna escolhida ao iniciar cada tarefa. O provedor de IA pode receber o texto consultado. As alterações ainda exigem **Aceitar** ou **Rejeitar**.

Cada cliente deve ter uma autorização própria. O Oliva salva o endereço de porta e apenas um resumo do segredo. O servidor escuta em `127.0.0.1` enquanto houver autorizações por URL e o Oliva estiver aberto. Feche o cliente antes de sair do Oliva. Se aparecer **URL indisponível**, não envie a chave para essa porta. Reabra o Oliva ou revogue as autorizações por URL e gere novas. Ao revogar a última, a porta é fechada.

Esta opção não serve para serviços na nuvem, páginas web externas ou clientes que exigem OAuth. Não encaminhe a porta para a rede. Para o Codex no Windows, prefira a conexão assistida.

### Configuração manual por comando

1. Clique no ícone de brilhos ao lado de **+** para abrir **Conectar IA**.
2. Clique em **Configuração manual**, digite o nome do cliente e clique em **Gerar configuração**. Gere uma configuração diferente para cada aplicativo.
3. Em **Codex · TOML**, copie o trecho para o arquivo de configuração indicado. Para clientes JSON compatíveis, acrescente a entrada `oliva` a `mcpServers`, mantendo as outras conexões. Salve e recarregue o cliente.
4. Confira o status no Oliva. Para interromper o acesso, use **Revogar** no mesmo painel.

**Guarde a configuração em segredo.** Ela contém uma credencial. Quem tiver uma cópia poderá usá-la localmente. O nome identifica a autorização e não verifica a identidade do executável. Nunca cole essa configuração no chat. Se houver exposição, revogue e gere outra.

A autorização permite ao cliente ler a estrutura e o texto das notas da coluna em foco quando iniciar uma tarefa. O conector local não fornece os arquivos anexados. O cliente de IA pode enviar o texto ao provedor do modelo. Revise os dados antes de conectar.

## Trabalhar com o agente

Selecione a coluna que deseja editar. Sem uma coluna selecionada, o Oliva prepara uma nova. O destino fica fixo até concluir a tarefa. Faça o pedido no aplicativo de IA. Por exemplo, com o quadro sem seleção, peça o seguinte.

> Use o Oliva para criar uma coluna Planejamento semanal com os grupos Prioridades, Em andamento e Concluído.

A borda animada e as linhas de carregamento indicam qual coluna está bloqueada. Você pode trabalhar nas demais. Há uma tarefa por vez, com até 200 operações por proposta.

- Use **Cancelar** para encerrar a edição. Se a conexão cair durante a edição, o rascunho é descartado e a coluna é liberada. Há um limite de 10 minutos para a edição.
- Quando a proposta estiver pronta, confira as diferenças na própria coluna. Trechos de notas reescritos em texto simples podem perder formatação. Excluir um item também remove seus anexos.
- Use **Aceitar** ou **Rejeitar**. Uma proposta já entregue pode ser revisada mesmo após a desconexão, enquanto o Oliva permanecer aberto. Para desfazer uma aprovação, use **Ctrl+Z**.

## Consultar e organizar notas com MCP local

Estas ferramentas estão disponíveis a partir da versão 1.0.26. Para usá-las, mantenha o Oliva aberto e reinicie o cliente MCP após atualizar o aplicativo. Clientes compatíveis com servidores locais via stdio podem usar a configuração manual.

Selecione uma coluna e experimente um destes pedidos no cliente conectado.

- “Na coluna selecionada, procure notas sobre protótipos. Leia só as relevantes, resuma e encerre a consulta.”
- “Liste os itens da raiz e mostre os subitens de Design.”
- “Proponha agrupar Marina e Pedro em Equipe criativa dentro de Design. Aguarde minha revisão.”

### Fluxo para clientes MCP

Selecione uma coluna no Oliva e peça ao assistente, por exemplo, “Encontre a nota Design na coluna selecionada, resuma os próximos passos e encerre a consulta”. O cliente cuida das chamadas abaixo.

1. Inicie com `start({"mode":"focused","view":"summary"})`. O Oliva exige uma coluna em foco e retorna o título, a quantidade de itens na raiz e os tipos disponíveis. A coluna fica reservada à conexão por até dez minutos. O formato padrão de `start()` continua retornando a árvore completa.
2. Use `list_items({})` para listar a raiz ou informe `parentId` para ver os filhos de um item. Use `search({"query":"prototipo"})` para procurar todas as palavras nos títulos e textos, ignorando acentos e maiúsculas. O filtro opcional `type` recebe um ID de tipo. Ambas as ferramentas retornam até 20 itens por padrão. Use `limit` de 1 a 50 e envie `nextOffset` como `offset` enquanto houver mais resultados.
3. Use `read_item({"id":"ID_DO_ITEM"})` para ler o texto da nota escolhida. Para notas longas, continue com `offset` até receber `nextOffset: null`. A leitura omite anexos, imagens, cartões de referência, destinos de links formatados e blocos de código. Endereços escritos como texto permanecem visíveis.
4. Encerre uma consulta com `cancel({})` para liberar a coluna. Para propor uma mudança, escolha `organize` ou `propose` no lugar de `cancel`.

`organize({"ids":["ID_A","ID_B"],"parentId":"ID_DESTINO","groupTitle":"Equipe criativa"})` propõe criar um grupo e mover os itens com seus descendentes, na ordem indicada. Omita `groupTitle` para mover diretamente e `parentId` para usar a raiz. Selecione até 199 itens sem repetir IDs nem incluir um ancestral junto com seus descendentes. Para outras operações, use `propose`.

O resultado `pending_user_review` significa que o Oliva aguarda **Aceitar** ou **Rejeitar**. Uma proposta pendente impede novas consultas. O resumo reduz os dados enviados inicialmente, mas a autorização continua permitindo consultar o texto da coluna inteira durante a tarefa.

### Clientes MCP modernos no Oliva 1.0.27

O conector local aceita MCP 2026-07-28 por stdio ou Streamable HTTP. Clientes por comando mantêm suas credenciais. A conexão por URL usa uma chave separada.

- Clientes modernos podem chamar `server/discover` ou usar `tools/list` diretamente. Cada requisição leva em `params._meta` os campos `io.modelcontextprotocol/protocolVersion` com o valor `2026-07-28` e `io.modelcontextprotocol/clientCapabilities` com as capacidades do cliente, por exemplo `{}`.
- Por comando, a descoberta e a listagem funcionam mesmo com o Oliva fechado. Por URL, mantenha o Oliva aberto e autentique cada pedido. Selecione uma coluna e chame `start`. Se uma consulta perder a conexão, confira a seleção e inicie outra tarefa.
- Guarde o `taskId` recebido em `start` e inclua-o nos argumentos de cada ferramenta seguinte, por exemplo `search({"taskId":"ID_DA_TAREFA","query":"Design"})`. Use a mesma conexão local até concluir a tarefa. Uma tarefa por vez continua sendo o limite do Oliva.
- Para interromper uma chamada por comando, envie `notifications/cancelled` com o `requestId`. Por URL, interrompa a requisição HTTP. Uma operação já enviada pode terminar. Confira a revisão no Oliva antes de repetir uma proposta. Para liberar a coluna após uma consulta, use a ferramenta `cancel` com o `taskId`.
- Em HTTP moderno, envie `MCP-Protocol-Version`, `Mcp-Method` e, para ferramentas, `Mcp-Name` conforme a [especificação](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). No fluxo HTTP de 2025, reutilize o `Mcp-Session-Id` recebido em `initialize`. A versão 2024-11-05 só está disponível por comando.
- Clientes anteriores usam `initialize` e os exemplos acima sem `taskId`. O conector mantém as versões 2025-11-25, 2025-06-18, 2025-03-26 e 2024-11-05.

## Atualizar o Oliva

Conclua as edições e tarefas de IA, exporte um backup e feche o aplicativo. Baixe o [instalador para Windows x64](https://github.com/viniciussalve/Oliva-App/releases/latest) e siga as [instruções de instalação](README.md#instalação). A versão 1.0.24 requer atualização manual para receber o atualizador pelo GitHub.
