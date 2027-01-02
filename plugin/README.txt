Oliva for ChatGPT Desktop on Windows
====================================

Use the assisted setup when available. In the installed Oliva app, open
Conectar IA > Configurar ChatGPT. Restart ChatGPT Desktop, choose the
catalog shown in Oliva and install the plugin. This option includes Node.js.

Use this manual kit if you need a project catalog. It requires Windows x64,
Oliva 1.0.26 or later, Node.js 22 or later on PATH as "node", and a ChatGPT
Desktop account with local plugin catalog support. Run both apps under the
same Windows account.

1. Extract the ZIP into a new folder. Keep .agents and plugins together.
   Open the folder as a local project in ChatGPT Desktop. If the client
   requires a Git repository, run git init in this new folder. If Oliva
   local is missing, check that the client supports project catalogs.
   Leave the personal catalog and the plugin cache intact.

2. In Oliva, use Conectar IA > Autorizar ChatGPT if available. Windows
   protects the credential for your account. If this worked or an existing
   authorization already works, skip to step 4.

3. On older versions without that button, open Conectar IA > Configuração
   manual. Choose Comando if prompted. Give ChatGPT Desktop its own JSON
   configuration. Read Autorizar-Oliva.ps1 before running it. Open PowerShell
   in the extracted folder and run .\Autorizar-Oliva.ps1
   Paste only the OLIVA_TOKEN value, without quotation marks, into the
   protected prompt. Clear the clipboard. Keep the token out of chats.
   If your organization blocks scripts, contact your administrator.

4. Install Oliva from the local catalog. Select a column in Oliva and keep
   the app open. In a new local conversation with the plugin enabled, ask
   for the titles of the top-level items in the focused column.

An authorized client can read titles, types and note text in the column
selected at the start of each task. ChatGPT may process this text. Oliva
excludes image and attachment contents. Review proposals in Oliva before
accepting changes. Other processes under your Windows account can also
access credentials protected for that account.

To disconnect, open Conectar IA in Oliva and choose Revogar > Confirmar.
Oliva removes an unchanged assisted credential. If you created the local
credential with this kit, run .\Autorizar-Oliva.ps1 -Remover after revoking
access. Deleting the credential file alone leaves the authorization active.
You can uninstall the plugin separately in ChatGPT Desktop.

Support https://github.com/viniciussalve/Oliva-App/issues
Keep configuration snippets, backups and private notes out of reports.
