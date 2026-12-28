# Instalador do Oliva para Windows x64

Use uma distribuição oficial do Node.js 22 para Windows x64 com o npm no PATH. Esta edição foi montada com o Node.js 22.16.0 portátil, que inclui o arquivo LICENSE ao lado de node.exe. Se a licença do Node estiver em outra pasta, indique o caminho completo do arquivo na variável NODE_LICENSE. A primeira compilação precisa de internet para baixar as ferramentas e o Electron.

Execute em PowerShell na raiz do projeto, onde estão src, desktop e pack.

```powershell
npm.cmd ci
npm.cmd run build
Set-Location pack
npm.cmd ci
npm.cmd run build
```

O instalador fica em pack/release/Oliva-Setup.exe. Para escolher a pasta de saída, use por exemplo `npm.cmd run build -- C:\Entregas`. A compilação usa uma pasta temporária exclusiva em pack/.build e não publica arquivos. Ao finalizar, pode excluir essa pasta de trabalho.

O script cria o ícone da folha a partir de oliva.svg, empacota a interface e os arquivos .cjs de desktop e insere node.exe, a licença do Node e mcp.cjs em resources/bridge. A integração usa essa cópia local do Node sem exigir uma instalação separada. O instalador NSIS instala apenas para o usuário atual e cria atalhos. Para atualizações, mantenha o nome Oliva e o mesmo identificador de app.setAppUserModelId em desktop/main.cjs e incremente a versão em pack/package.json.

A verificação automática extrai o pacote 7z embutido no instalador, valida a integridade da extração e compara o executável, os arquivos da integração e os arquivos internos do aplicativo com os originais. Essa verificação não executa o instalador nem altera o registro do Windows. Sem um certificado configurado o instalador sai sem assinatura digital, o que pode gerar um aviso do Windows.

## Publicação de atualizações

O build gera Oliva-update.json e Oliva-Setup.exe. Distribua o par na mesma pasta. A chave privada de publicação permanece no perfil do responsável em .oliva-publisher/release.pem. Mantenha uma cópia privada e protegida fora do projeto. Não a inclua nas entregas. Apenas a chave pública integra o aplicativo. Para uma distribuição independente, separe a chave pública original desktop/release-key.cjs e inicialize um novo par com node pack/sign.cjs --init em um perfil novo. A mudança da chave de confiança exige uma instalação manual.

Para testar o fluxo sem instalar, rode node test/updates.cjs pack/release a partir da raiz do projeto. A execução do instalador é simulada.

A partir da versão 1.0.4, novas autorizações usam uma cópia do Node em LocalAppData/OlivaMCP identificada pelo hash do binário. O script mcp.cjs continua no pacote para receber correções após cada atualização. O cliente precisa carregar a nova configuração para usar o caminho estável.
