<div align="center">
  <img src="pack/oliva.svg" width="72" height="72" alt="">
  <h1>Oliva</h1>
  <p>A local notebook for Windows. Keep project plans, people and references on one board.</p>
  <p><strong><a href="https://github.com/viniciussalve/Oliva-App/releases/latest/download/Oliva-Setup.exe">Download for Windows x64</a></strong> · <a href="https://github.com/viniciussalve/Oliva-App/releases/latest">Release notes</a> · <a href="AI-GUIDE.md">Connect an AI client</a></p>
</div>

<img src="capturas/oliva.png" width="1440" height="856" alt="The sample board with three project columns and the Design note open, showing a checklist and a diagram of the people on the team.">

A **space** holds a board. Each column contains a tree of items, and each item can hold a rich-text note, checklists, images and attachments. You can write, search and organize your notes offline without an account.

The app is in **Brazilian Portuguese**. This guide uses the labels you will see on screen. The screenshot shows the current source tree. See the release notes for features in the downloadable version.

## Install on Windows

1. Download `Oliva-Setup.exe` from the [latest release](https://github.com/viniciussalve/Oliva-App/releases/latest). Choose the installer under **Assets**. The source archives are for developers.
2. Verify the download, then run the installer under your Windows account. The installer includes the runtime for local AI connections. You can skip AI setup entirely.
3. On first launch, choose **Começar** to [set up a space](#set-up-a-space), **Usar exemplos** to explore the sample board, or **Importar backup** to restore a space from a JSON file.

<details>
<summary>Verify the download in PowerShell</summary>

Download `Oliva-Setup.exe.sha256` from the **same release** as the installer. In the folder containing both files, run

```powershell
$expected = (Get-Content -LiteralPath .\Oliva-Setup.exe.sha256 -Raw).Split(' ')[0]
$actual = (Get-FileHash -LiteralPath .\Oliva-Setup.exe -Algorithm SHA256).Hash
$actual -eq $expected
```

The result should be `True`. If it is `False` or either command fails, stop and download both files again. A matching checksum confirms that the bytes match the checksum file. The updater separately verifies a signed manifest. Windows may still show an unknown publisher warning because the installer lacks a Windows Authenticode signature.

</details>

## Set up a space

1. In **Guia do Oliva**, choose **Começar**. Name your space and choose **Continuar**. Each space has its own board, so you can keep personal notes separate from work.
2. Choose **Em branco** for an empty column or preview a template. For example, **Projeto** includes **Objetivo**, **Escopo**, **Etapas** and **Entregas**. Rename the column if you like. Use **Voltar** to change the space name.
3. Choose **Criar espaço** to save the board. Select **Criar primeiro item** to start a note, **Abrir primeiro item** to edit a template item, or **Concluir** to explore on your own.

Once a column has items, open its **…** menu and choose **Salvar como modelo**. The template keeps item names, types and nesting. Notes and attachments stay in the original column. To reuse the template in the same space, choose **Nova coluna** → **Meus modelos**.

To switch boards, choose **Espaços** in the space menu or the bottom bar on a phone. Reopen **Guia do Oliva** there or from the space menu. On an existing board, choose **Conhecer o quadro** for a quick tour or **Criar novo espaço** to set up a separate board. Closing the guide before **Criar espaço** discards only the setup choices.

## Try the sample board

- Double-click **Design** in **Estúdio** or focus it and press Enter to open the note shown above. In the compact layout, tap once. Check a task or select text to see formatting tools.
- On a fresh line, type `/` and choose **Checklist**, **Título**, **Imagem** or **Anexar arquivo** with the arrow keys and Enter. Paste a web address on an empty line to make a reference card.
- Choose **Modo de escrita** to focus on the text. Press Esc to return. Open **Abrir em nova aba** to work with a second note.
- To start your own project, choose **Nova coluna** (+) and select a template or **Começar em branco**. Use **Adicionar item** (+) in the column header. Drag an item onto the middle of another to nest it.
- New columns and custom item types suggest an emoji based on the name. Select the emoji to change it.
- Click the space name, initially **Meu espaço**, to switch spaces, create an item type, change the theme or manage backups.

## Navigate on a phone

- Tap a column name at the top or swipe across the list to switch columns. **Colunas** opens the full list. Drag an item's icon to move it.
- Tap **+** at the bottom to add an item to the current column. Use **+ Coluna** at the top for a new column or template.
- Tap an item to edit it. Use **…** beside the item to pin it or see more actions. In the editor, **Novo** adds a subitem and **Concluir** returns to the board.
- Use **Buscar** to find items. In **Espaços**, use the search field to find a board or **+** to create a space.

## Back up and restore

Oliva saves each space locally in your current profile. **There is no automatic sync across devices.** The browser preview and Windows app have separate storage.

1. Click the space name → **Exportar backup**. Repeat for each space you want to keep. The JSON contains notes, types, templates and attachments in plain form. Store it privately.
2. To restore without overwriting other work, open the space menu → **Espaços** → **Novo espaço**. Give the new space a name and open it.
3. Choose **Importar backup**, select the JSON file and check the destination. **Importar** replaces the active space. Use **Exportar antes de continuar** to keep a copy first.
4. Check your columns, notes and attachments. Undo history, open tabs, theme and AI authorizations stay out of the backup.

If you see **Alterações sem salvar**, export a backup from that window before closing it. Check free disk space and whether another window has changed the same space. Restore the exported copy into a new space to compare the two versions.

## Keyboard shortcuts

| Where | Keys | Action |
| --- | --- | --- |
| Board | Ctrl+K | Search titles and notes. Try `@pessoa marina` in the sample space. |
| Board | N | Add an item outside the editor. |
| Focused item | Enter / F2 / Insert | Open the item, rename it or add a child. |
| Note | Ctrl+K / Alt+F10 | Edit a link or focus the formatting toolbar for selected text. |
| Code block | Ctrl+Enter | Continue writing below the block. |
| Note tabs | Left / Right / Delete | Switch tabs or close the focused tab. |
| Board or editor | Ctrl+Z / Ctrl+Shift+Z | Undo or redo. |
| Menu, panel or drag | Esc | Close or cancel. |

Focus a column by clicking its header or using Tab. **Ctrl+D** duplicates it. **Ctrl+C** or **Ctrl+X** followed by **Ctrl+V** copies or moves it to the right of the target column. **Ctrl+R** replaces the target's contents after confirmation and keeps its title and position. Esc cancels a cut. The column clipboard lasts only in the current space. Text editing and item selection take precedence.

## Optional AI connections

**Conectar IA** in the Windows app connects Codex, Cursor, ChatGPT Desktop or a compatible local MCP client. An authorized client can read the focused column's structure and note text when it starts a task. The client may send that text to its provider. Oliva excludes image and attachment contents and asks you to review proposed changes.

Read the [setup, access and revocation guide](AI-GUIDE.md) before granting access. Keep tokens and configuration snippets out of chats and support requests.

## Updates and help

Oliva normally checks GitHub Releases on startup and periodically while open. A verified update can install at the next launch. To check now, open the space menu → **Atualizações** → **Verificar agora**. Finish editing and reviewing AI tasks before selecting **Reiniciar e atualizar**. If the source is a local folder, choose **Usar GitHub Releases** to switch back.

**Upgrading from 1.0.28 or earlier?** The update signing key changed in 1.0.29. Export your spaces, close Oliva and run the latest official installer once to migrate. You can install over the existing copy.

[Report a problem](https://github.com/viniciussalve/Oliva-App/issues/new) with the Oliva version, Windows version, steps to reproduce and what you expected. Remove personal information from screenshots. Keep backups, credentials and private notes out of reports.

## Build from source

Use Node.js 22.16 or a later 22.x release and npm. Run these commands at the repository root.

```sh
npm ci
npm run build
npm test
npm start
```

Open [the local preview](http://127.0.0.1:4173). Rebuild and restart the server after edits. For desktop tests, Git LFS, packaging, release checks and documentation conventions, see the [maintainer guide](pack/README.md).
