# Oliva para Windows x64

## Trazer seu quadro

1. Abra o Oliva no navegador e exporte o backup em **Meu espaço**. Guarde uma cópia.
2. Execute **Oliva-Setup.exe**. Esta versão não tem assinatura digital e o Windows pode exibir um aviso.
3. No primeiro acesso, escolha **Importar backup**. A importação substitui o quadro do aplicativo. Confira as colunas e as notas antes de continuar. Tema, abas abertas e histórico de desfazer ficam fora da transferência.

O aplicativo e o navegador mantêm dados separados. A conexão MCP funciona no aplicativo desktop. Mantenha o Oliva aberto ao usar o agente.

## Conectar um aplicativo de IA

1. Clique no ícone de brilhos ao lado de **+** para abrir **Conectar IA**.
2. Em **Autorizar aplicativo**, digite o nome do cliente e clique em **Gerar configuração**. Gere uma configuração diferente para cada aplicativo.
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

## Atualizar o Oliva

Em **Meu espaço → Atualizações**, confira a versão instalada e a pasta de atualizações. A partir da versão 1.0.2, o Oliva procura Oliva-update.json e Oliva-Setup.exe juntos na pasta de origem do instalador ou na pasta que você escolher. Verifica ao iniciar, ao recuperar o foco e a cada cinco minutos. Não há consulta a um servidor de versões.

Para passar de uma versão anterior à 1.0.3, exporte um backup, feche o Oliva e execute o instalador de origem confiável uma vez. Não é preciso desinstalar.

A partir da 1.0.3, clique em **Atualizar** e depois em **Atualizar agora**. O Oliva valida a assinatura da atualização e a cópia do instalador antes de fechar. O instalador é iniciado em modo silencioso e solicita a reabertura do aplicativo. Conclua edições e tarefas de IA antes de iniciar. A assinatura interna da atualização é separada da assinatura de código do Windows.
