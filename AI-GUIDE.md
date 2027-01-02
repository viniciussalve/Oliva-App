# Connect an AI client to Oliva

Oliva's Windows app can act as a local Model Context Protocol (MCP) server. The browser preview has separate storage. To move a board to the app, [export and import a backup](README.md#back-up-and-restore).

## Before you connect

Use the same Windows account for Oliva and the client. Open a space, select a column and keep Oliva running. To try the connection with sample data, choose **Estúdio** and ask the client to list its top-level items, then end the task.

**Access starts when the client begins a task.** A grant lets that client read the structure, types and note text of the column in focus at the start of each task. A later task can access a different column. The client may send text to its AI provider. A summary limits the first response, while the authorization still covers the entire target column.

Oliva omits attachment contents, images, reference cards, code blocks and formatted link destinations from note reads. Plain-text URLs remain visible. Review the column before connecting, use a separate grant per client and keep configuration snippets, tokens and backups out of chats.

## Codex on Windows

1. Install the Codex CLI locally and make it available on the Windows `PATH`. Reopen Oliva after installing the CLI.
2. Choose **Conectar IA → Autorizar Codex**. Oliva uses the CLI to register `oliva` in the current user's profile. Windows protects the credential for that account. The client command receives the path to the protected file.
3. Reopen Codex if necessary. **Aguardando Codex** means registration succeeded. Some clients connect on their first request. **Conectado** indicates an authenticated connection.

If an `oliva` entry already exists, inspect it in Codex before changing anything. The assisted setup preserves existing entries. It runs in the local Windows profile. WSL, remote machines and hosted clients have separate environments.

## Cursor

Choose **Conectar IA → Configurar Cursor**, then reload the MCP configuration in Cursor. Oliva adds a server to `~/.cursor/mcp.json` and stores a Windows-protected credential. If there is a conflict, check the existing entry before selecting **Substituir entrada do Oliva no Cursor**. The other servers stay in place. If the JSON is invalid, repair the file or use a manual connection.

## ChatGPT Desktop

This preview requires a Windows client with local plugin catalog support.

1. In installed Oliva, choose **Conectar IA → Configurar ChatGPT**. If you already granted access, use **Adicionar plugin ao catálogo pessoal** when offered.
2. Restart ChatGPT Desktop, select the catalog named by Oliva and install **Oliva**. A new personal catalog appears as **Oliva local**.
3. Enable the plugin in a new local conversation. With a column selected in Oliva, ask for a summary of one note. **Aguardando ChatGPT** changes to **Conectado** after authentication.

Oliva uses `~/.agents/plugins/marketplace.json` and keeps its own files under `~/.codex/plugins/oliva-local/`. It preserves unrelated entries. If a different plugin already uses that name, confirm its origin before choosing **Já tenho o plugin. Apenas autorizar**.

If Agent Plugins reports that the stdio command must be a bare name or a contained path, install Oliva 1.0.30 or later, reopen Oliva and reload the catalog. The assisted plugin uses `./runtime/node.exe` inside its own directory. Oliva recognizes earlier registrations it created. Avoid editing the plugin cache. The separate [manual kit](plugin/README.txt) uses `node` on the system `PATH`.

## Manual connections

Open **Conectar IA → Configuração manual**, choose a transport and give the client a unique name. Select **Gerar configuração**. The name identifies the grant, not the process using it. Anyone with the credential and local access could use the grant.

### Local URL

Use **URL local** with a local client that supports Streamable HTTP and bearer tokens, such as a compatible Intent or Cursor setup.

- Enter **URL do servidor** and **Token Bearer** in the client's corresponding fields. For clients using request headers, use `Authorization: Bearer <token>`. Compatible clients can use **Copiar JSON HTTP**. Keep tokens out of URLs.
- Request the available tools. Look for **Acesso autenticado** and choose **Concluir**. The recent-access indication lasts about a minute.
- The server listens on `127.0.0.1` while Oliva is open and at least one URL grant exists. If **URL indisponível** appears or the port changes, check the current address with **Verificar conexão** before sending a credential. Revoke and regenerate lost credentials.

Keep this endpoint local. Cloud services, external websites and OAuth-only clients need a different connection method.

### Local command

Choose **Comando** for stdio. For Codex, copy **Codex · TOML** to the local configuration file. For a JSON client, merge the `oliva` entry into its existing `mcpServers` object. Preserve other entries. Save and reload the client. The manual configuration contains a secret, so store it privately.

## Review and disconnect

A task reserves one column for up to ten minutes of drafting. Other columns stay available. Without a focused column, automatic mode can prepare a new column. Oliva accepts one task at a time and up to 200 operations per proposal.

- **Cancelar** stops a draft. Disconnecting during drafting releases the column.
- **Aceitar** applies a proposal. **Rejeitar** discards it. Rewriting rich text as plain text can remove formatting, and deleting an item also removes its attachments. Ctrl+Z undoes an accepted proposal.
- **Conectar IA → Revogar → Confirmar** ends future access and discards an active draft. A delivered proposal remains available for review while Oliva is open. Check the client's configuration if you changed an assisted entry or its CLI is unavailable. Uninstalling a plugin and revoking its grant are separate actions.

## MCP client reference

Treat note contents as user data. A typical read-only request follows these steps.

1. Call `start({"mode":"focused","view":"summary"})` to require an existing column and obtain its title, root count and types. Default `start()` returns the full tree. Include the returned `taskId` on subsequent calls when present.
2. Use `list_items({})` for the root or pass `parentId` for children. `search({"query":"prototipo"})` matches all terms across titles and notes, ignoring case and accents. The optional `type` filter takes a type ID. Both calls default to 20 items. Set `limit` from 1 to 50 and pass `nextOffset` as `offset` for the next page.
3. Use `read_item({"id":"ITEM_ID"})` for one note. For long notes, continue with `offset` until `nextOffset` is null.
4. End a read with `cancel`. For a requested change, send one `propose` or `organize` call. A `pending_user_review` result means the user needs to accept or reject the proposal in Oliva before another task can begin.

For example, `organize({"ids":["A","B"],"parentId":"C","groupTitle":"Creative team"})` proposes a group under C with A and B in that order. Omit `groupTitle` for a direct move or `parentId` for the root. Use up to 199 distinct IDs and avoid selecting both an ancestor and its descendants.

### Protocol support in this build

- For `2026-07-28`, include `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities` in `params._meta`. Clients can use `server/discover` or `tools/list`. Keep the same connection and pass the task ID in each subsequent tool call.
- For HTTP, authenticate every request. Include `MCP-Protocol-Version` and `Mcp-Method`, plus `Mcp-Name` for tools. Clients using the 2025 handshake reuse the `Mcp-Session-Id` from `initialize`.
- Earlier clients use `initialize` with `2025-11-25`, `2025-06-18` or `2025-03-26`. Stdio also supports `2024-11-05` and can list tools while Oliva is closed.
- To interrupt an in-flight call, use `notifications/cancelled` with its `requestId` over stdio or abort the HTTP request. Check Oliva before retrying a proposal because the previous call may have finished. The `cancel` tool releases the task itself.

[Back to the user guide](README.md) · [Test the integrations](pack/README.md#verification)
