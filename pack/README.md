# Instalador do Oliva para Windows x64

Use uma distribuição oficial do Node.js 22 para Windows x64 com o npm no PATH. Esta edição foi montada com o Node.js 22.16.0 portátil, que inclui o arquivo LICENSE ao lado de node.exe. Se a licença do Node estiver em outra pasta, indique o caminho completo do arquivo na variável NODE_LICENSE. A primeira compilação precisa de internet para baixar as ferramentas e o Electron.

Na raiz do projeto, instale as dependências pelo PowerShell na primeira execução e sempre que os arquivos de dependências mudarem.

```powershell
npm.cmd ci
npm.cmd ci --prefix pack
```

Para cada entrega, use o perfil que contém a chave de publicação e execute o comando a seguir na raiz do projeto.

```powershell
npm.cmd run build:desktop
```

O comando recompila a interface a partir de `src` diretamente na pasta exclusiva do pacote em `pack/.build`. O comando antigo `npm.cmd run build` dentro de `pack` executa o mesmo processo. Ambos ignoram o HTML em `dist` na raiz. Se a compilação falhar, o processo para e os arquivos de uma entrega anterior permanecem na pasta de saída.

O instalador e o manifesto assinado ficam em `pack/release`. Para escolher outra pasta, use `npm.cmd run build:desktop -- C:\Entregas` na raiz. Caminhos relativos são resolvidos a partir de `pack`. Nenhum arquivo é publicado automaticamente. Ao finalizar, pode excluir `pack/.build`.

Para conferir a interface e os arquivos do Electron sem gerar o instalador, execute `npm run build:desktop -- --prepare-only`. Essa etapa também funciona no Linux e dispensa a chave de publicação. O comando mostra a pasta do app preparado.

O script cria o ícone da folha a partir de oliva.svg, empacota a interface e os arquivos .cjs de desktop e insere node.exe, a licença do Node e mcp.cjs em resources/bridge. A integração usa essa cópia local do Node sem exigir uma instalação separada. O instalador NSIS instala apenas para o usuário atual e cria atalhos. Para atualizações, mantenha o nome Oliva e o mesmo identificador de app.setAppUserModelId em desktop/main.cjs e incremente a versão em pack/package.json.

A verificação automática extrai o pacote 7z embutido no instalador, valida a integridade da extração e compara o executável, os arquivos da integração e os arquivos internos do aplicativo com os originais. Essa verificação não executa o instalador nem altera o registro do Windows. Sem um certificado configurado o instalador sai sem assinatura digital, o que pode gerar um aviso do Windows.

## Publicação de atualizações

No GitHub Releases de `viniciussalve/Oliva-App`, publique uma versão estável marcada como mais recente. Use a tag `vX.Y.Z` correspondente à versão de `pack/package.json`. Anexe `pack/release/Oliva-update.json` e `pack/release/Oliva-Setup.exe` do mesmo build antes de publicar. Um arquivo de soma SHA-256 sozinho não comprova a assinatura.

Para acessar o repositório privado, instale o GitHub CLI em `%ProgramFiles%\GitHub CLI` e execute `gh auth login --hostname github.com` com uma conta com acesso de leitura. O Oliva consulta a release ao iniciar e, com o quadro aberto, a cada hora. Baixa o pacote em segundo plano, verifica a assinatura e o SHA-256 e repete a validação antes de instalar na próxima abertura. Em **Atualizações**, use **Atualizar agora** para antecipar o reinício ou **Verificar agora** para repetir a consulta.

Quem já escolheu uma pasta continua usando essa pasta até selecionar **Usar GitHub Releases**. Para instalações antigas sem esse recurso, instale manualmente a primeira versão que o inclui.

O build gera Oliva-update.json e Oliva-Setup.exe. Distribua o par na mesma pasta. A chave privada de publicação permanece no perfil do responsável em .oliva-publisher/release.pem. Mantenha uma cópia privada e protegida fora do projeto. Não a inclua nas entregas. Apenas a chave pública integra o aplicativo. Para uma distribuição independente, separe a chave pública original desktop/release-key.cjs e inicialize um novo par com node pack/sign.cjs --init em um perfil novo. A mudança da chave de confiança exige uma instalação manual.

Para testar o fluxo sem instalar, rode node test/updates.cjs pack/release a partir da raiz do projeto. A execução do instalador é simulada.

A partir da versão 1.0.4, novas autorizações usam uma cópia do Node em LocalAppData/OlivaMCP identificada pelo hash do binário. O script mcp.cjs continua no pacote para receber correções após cada atualização. O cliente precisa carregar a nova configuração para usar o caminho estável.
