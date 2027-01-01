# Instalador do Oliva para Windows x64

Use uma distribuição oficial do Node.js 22 para Windows x64 com o npm no PATH. Esta edição foi montada com o Node.js 22.16.0 portátil, que inclui o arquivo LICENSE ao lado de node.exe. Se a licença do Node estiver em outra pasta, indique o caminho completo do arquivo na variável NODE_LICENSE. A primeira compilação precisa de internet para baixar as ferramentas e o Electron.

Na raiz do projeto, instale as dependências pelo PowerShell na primeira execução e sempre que os arquivos de dependências mudarem.

```powershell
npm.cmd ci
npm.cmd ci --prefix pack
```

Para validar o MCP com o Codex CLI instalado, execute `npm.cmd run test:harness`. Se o executável não estiver no PATH, indique o caminho em `CODEX_EXE`. O teste usa perfis temporários do Electron e do Codex, sem enviar mensagens a um modelo. O relatório fica em `dist/mcp-harness.json`.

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

O fluxo **Atualização assinada do Oliva** inicia quando uma mudança em `instalador/Oliva-update.json` chega à `main`. O GitHub recebe o manifesto já assinado. O fluxo automático não usa a chave privada.

### Próxima versão

Se a versão já foi incrementada em `pack/package.json` e no lockfile, use `npm.cmd run build:desktop -- ../instalador` no Windows para gerar os arquivos assinados com esse número. O atalho e `release:prepare` avançam o número novamente.

Para criar o atalho **Oliva - Preparar próxima versão** na área de trabalho, execute `npm.cmd run release:shortcut` uma vez no Windows. O atalho usa a cópia local do projeto e o Node.js que o criou. Mantenha a pasta atualizada. Se mudar de pasta, exclua o atalho antigo e crie outro.

Abra o atalho e confira a versão, a pasta e a branch antes de confirmar. Ao terminar, ele confere a assinatura e abre a pasta `instalador`. Cancelar mantém a versão atual. O atalho não faz commit, push nem publicação.

No Windows x64, com as dependências instaladas e o Git LFS ativo, abra a raiz do projeto no perfil de publicação.

```powershell
npm.cmd run release:prepare
```

O comando avança a última parte da versão, compila, extrai e confere o instalador e assina o manifesto. Para escolher uma versão maior, use por exemplo `npm.cmd run release:prepare -- 1.1.0`. Execute uma vez por entrega. A assinatura cobre versão, tamanho e SHA-256 do instalador. Ela não substitui o certificado do Windows.

Envie juntos `pack/package.json`, `pack/package-lock.json`, `instalador/Oliva-Setup.exe`, `instalador/Oliva-Setup.exe.sha256` e `instalador/Oliva-update.json`. Ao integrar na `main`, acompanhe o fluxo em **Actions**. O GitHub verifica a versão interna, a chave pública, a assinatura e o instalador. Publica a release estável com o kit do ChatGPT Desktop e confere os anexos. As regras de aprovação do ambiente `oliva-release` continuam valendo.

### Configuração inicial

1. No perfil que assinava as versões anteriores, execute `npm run updates:key`. O comando verifica se a chave privada em `~/.oliva-publisher/release.pem` corresponde à pública do aplicativo. Ele não exibe a chave. Guarde uma cópia de segurança protegida fora do repositório. Nunca cole a chave no chat.
2. Prefira assinar localmente. Instale as dependências de `pack` com `npm ci --prefix pack` e confira se o Git LFS baixou o instalador. Execute `npm run updates:sign`. Envie com a versão apenas o manifesto público gerado em `instalador/Oliva-update.json`, o executável e a soma SHA-256.
3. Para assinar pelo GitHub em vez do perfil local, configure o ambiente `oliva-release` com acesso restrito à branch protegida `main` e revisão obrigatória. Cadastre a chave PEM original como segredo de ambiente `OLIVA_RELEASE_KEY` somente se o responsável autorizar essa custódia. O fluxo usa o segredo apenas se o manifesto estiver ausente. Um manifesto antigo ou inválido bloqueia a publicação.

### Repetir uma publicação ou completar a versão mais recente

1. Para uma versão nova, atualize a versão em `pack/package.json` e seu lockfile. Gere o instalador em Windows com o perfil de publicação. Coloque o executável, a soma SHA-256 e o manifesto correspondentes em `instalador`. Para uma versão já publicada sem manifesto, preserve o executável original. Gere somente o manifesto com `npm run updates:sign` ou use a assinatura do ambiente protegido.
2. Depois de integrar os arquivos à `main`, abra **Actions → Atualização assinada do Oliva → Run workflow**. Selecione `main`. O fluxo cria uma release nova ou completa a mais recente quando a versão e o SHA-256 do executável publicado coincidem. Não substitui um manifesto existente. Se houver um rascunho de uma tentativa interrompida, confira os anexos antes de prosseguir.
3. Confira os anexos e use **Verificar agora** numa instalação anterior. A consulta de uma versão já instalada não dispara reinstalação. O manifesto de atualização não é uma assinatura Authenticode do Windows.

Se a chave original tiver sido perdida, as instalações existentes não aceitarão assinaturas de outra chave. Uma migração exige uma nova versão instalada manualmente. Não desative a validação nem publique a chave privada.

No GitHub Releases de `viniciussalve/Oliva-App`, publique uma versão estável marcada como mais recente. Use a tag `vX.Y.Z` correspondente à versão de `pack/package.json`. Anexe `pack/release/Oliva-update.json` e `pack/release/Oliva-Setup.exe` do mesmo build antes de publicar. Um arquivo de soma SHA-256 sozinho não comprova a assinatura.

O Oliva consulta a versão pública pelo GitHub Releases sem exigir conta ou GitHub CLI. Verifica ao iniciar e, com o quadro aberto, a cada hora. Baixa o pacote em segundo plano, verifica a assinatura e o SHA-256 e repete a validação antes de instalar na próxima abertura. Em **Atualizações**, use **Atualizar agora** para antecipar o reinício ou **Verificar agora** para repetir a consulta.

Quem já escolheu uma pasta continua usando essa pasta até selecionar **Usar GitHub Releases**. Para instalações antigas sem esse recurso, instale manualmente a primeira versão que o inclui.

O build gera Oliva-update.json e Oliva-Setup.exe. Distribua o par na mesma pasta. A chave privada de publicação permanece no perfil do responsável em .oliva-publisher/release.pem. Mantenha uma cópia privada e protegida fora do projeto. Não a inclua nas entregas. Apenas a chave pública integra o aplicativo. Para uma distribuição independente, separe a chave pública original desktop/release-key.cjs e inicialize um novo par com node pack/sign.cjs --init em um perfil novo. A mudança da chave de confiança exige uma instalação manual.

Para testar o fluxo sem instalar, rode node test/updates.cjs pack/release a partir da raiz do projeto. A execução do instalador é simulada.

A partir da versão 1.0.4, novas autorizações usam uma cópia do Node em LocalAppData/OlivaMCP identificada pelo hash do binário. O script mcp.cjs continua no pacote para receber correções após cada atualização. O cliente precisa carregar a nova configuração para usar o caminho estável.
