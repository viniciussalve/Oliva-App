<div align="center">
  <img src="pack/oliva.svg" width="72" alt="">
  <h1>Oliva</h1>
  <p>Organize projetos, ideias e referências em um quadro de notas para Windows.</p>
  <p><strong><a href="https://github.com/viniciussalve/Oliva-App/releases/latest/download/Oliva-Setup.exe">Baixar para Windows x64</a></strong> · <a href="https://github.com/viniciussalve/Oliva-App/releases/latest">Novidades e arquivos da versão</a> · <a href="GUIA-IA.md#codex-local-no-windows">Conectar o Codex</a></p>
</div>

![Quadro do Oliva com as colunas Estúdio, Projetos e Referências e seus itens organizados em árvore](capturas/oliva.png)

Use uma coluna para cada projeto. Dentro dela, agrupe tarefas, pessoas e materiais de consulta em uma árvore. Cada item tem sua própria nota, com texto formatado, listas, imagens e anexos. Você pode escrever e consultar o quadro **offline, sem criar conta**.

## Instalação

1. Baixe o [instalador oficial](https://github.com/viniciussalve/Oliva-App/releases/latest/download/Oliva-Setup.exe) e execute `Oliva-Setup.exe` no Windows de 64 bits (x64).
2. Abra o Oliva e escolha **Usar exemplos** para explorar o quadro da imagem ou **Começar em branco** para criar o seu.
3. Já tem um espaço salvo? Escolha **Importar backup** e selecione o arquivo JSON.

O instalador da versão 1.0.24 ainda não tem assinatura digital do Windows. O sistema pode exibir um aviso. Confira a origem e a integridade do arquivo antes de executá-lo.

<details>
<summary>Como verificar o download</summary>

Na pasta do instalador, abra o PowerShell e execute

```powershell
Get-FileHash .\Oliva-Setup.exe -Algorithm SHA256
```

Compare o valor de `Hash` com o [SHA-256 da mesma versão](https://github.com/viniciussalve/Oliva-App/releases/latest/download/Oliva-Setup.exe.sha256). Se houver diferença, descarte o arquivo.

</details>

## Seu primeiro projeto

1. Clique no **+** no canto inferior direito para criar uma coluna. Escolha um modelo ou dê um nome à coluna, como *Viagem*.
2. Use o **+** no cabeçalho da coluna para adicionar *Roteiro*. Pressione **Enter** depois do título para escrever uma nota.
3. Arraste *Museus* e *Restaurantes* para o centro de *Roteiro* para agrupá-los. Cole um endereço em uma linha vazia para criar um cartão de referência.
4. Use **Ctrl + K** fora do editor para pesquisar títulos e notas. Digite `@` para filtrar por tipo, como `@pessoa marina` no quadro de exemplos.

| Atalho | Ação |
| --- | --- |
| **N** | Criar um item fora do editor |
| **Enter** ou duplo clique | Abrir o item selecionado |
| **Ctrl + K** no editor | Inserir ou editar um link |
| **Ctrl + Z** / **Ctrl + Shift + Z** | Desfazer ou refazer |
| **Esc** | Fechar o menu ou painel aberto |

## Seus dados e backups

O Oliva salva as alterações no perfil local do dispositivo. Não há sincronização automática entre computadores. Em **Meu espaço → Exportar backup**, salve uma cópia antes de trocar de máquina ou atualizar o aplicativo.

O JSON inclui notas e anexos sem criptografia. Guarde-o em um local privado. **Importar backup** substitui o espaço atual após confirmação.

## Integração opcional com IA

Com a CLI do Codex instalada, abra **Conectar IA → Autorizar Codex**. Mantenha o Oliva aberto enquanto faz o pedido. Você pode revisar, aceitar ou rejeitar cada proposta.

Ao iniciar uma tarefa, o cliente autorizado pode enviar títulos, tipos e notas da coluna em foco ao provedor de IA. Os anexos ficam de fora. Consulte o [guia de conexão e revogação de acesso](GUIA-IA.md) para configurar o Codex ou outro cliente MCP.

## Atualizações e ajuda

Para atualizar a versão 1.0.24, exporte um backup, feche o Oliva e execute o [instalador mais recente](https://github.com/viniciussalve/Oliva-App/releases/latest). Não é preciso desinstalar antes.

O atualizador pelo GitHub e os comandos de notas com `/` estão no código da próxima versão. A versão 1.0.24 disponível para download ainda não inclui esses recursos.

Encontrou um problema? [Abra uma issue](https://github.com/viniciussalve/Oliva-App/issues/new) com a versão do Oliva, a versão do Windows e os passos para reproduzir. Remova dados pessoais das capturas e nunca publique backups ou chaves de acesso.
