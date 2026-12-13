<p align="center"><img src="branding/logo.svg" width="76" alt="Logo do Save It!"></p>
<h1 align="center">Save It!</h1>
<p align="center">Um lugar para os links que você quer reencontrar.</p>
<p align="center"><a href="https://github.com/daadvi/Save-It/releases/latest">Baixar o aplicativo</a> · <a href="#como-usar">Como usar</a> · <a href="#importar-sua-coleção">Importar sua coleção</a></p>

Salve um vídeo para assistir depois, um jogo para conhecer ou uma página que vale guardar. O Save It! reúne tudo em um mural visual, com miniaturas, pastas e subpastas. Entre com a mesma conta no Android e no computador para continuar de onde parou.

O visual neobrutalista combina bordas marcadas, cores suaves e cartões de tamanhos variados. Você escolhe as cores e organiza a coleção do seu jeito.

![Mural do Save It! no computador](docs/screenshots/mural.png)

## Por dentro do app

- **Um mural para explorar.** Imagens e descrições vêm do próprio link. Toque em um cartão para ler os detalhes completos.
- **Pastas com personalidade.** Escolha uma cor, crie subpastas e veja uma pequena prévia do que guardou em cada pasta.
- **Compartilhamento no Android.** Compartilhe um link com o Save It! e escolha onde salvá-lo. Se ele já estiver na coleção, você pode movê-lo.
- **Pendentes e concluídos.** Marque o que já viu e encontre esses itens na aba Concluídos.
- **Busca e filtros.** Encontre um marcador pelo título, descrição ou pasta e filtre por sites, vídeos, imagens e jogos.
- **Sua coleção em dois dispositivos.** A conta por e-mail e senha sincroniza marcadores, pastas e preferências.

![Pastas coloridas com prévias do conteúdo](docs/screenshots/pastas.png)

<table><tr>
<td width="32%" align="center"><img src="docs/screenshots/celular.png" width="300" alt="Interface do Save It! em tela de celular"></td>
<td width="68%" align="center"><img src="docs/screenshots/configuracoes.png" alt="Configurações de aparência, importação e exportação"></td>
</tr></table>

As imagens são capturas da interface em execução no navegador, nas larguras de computador e celular, com uma coleção de demonstração. O APK usa essa mesma interface.

## Baixar

Os arquivos estão na [release mais recente](https://github.com/daadvi/Save-It/releases/latest).

| Dispositivo | Arquivo | Como abrir |
| --- | --- | --- |
| Windows | `Save-It-Windows.zip` | Extraia em uma pasta permanente e abra `Criar-atalho.cmd`. Use o atalho **Save It!** criado na Área de Trabalho, com a logo do app. |
| Computador | `Save-It.html` | Guarde o arquivo e abra-o no navegador. No Windows, o botão **Criar atalho** também gera um atalho com a logo. |
| Android 8.0 ou superior | `Save-It-1.18.1.apk` | Abra o APK no celular e autorize a instalação pelo aplicativo usado no download, caso o Android solicite. |

O pacote do Windows inclui o HTML e o ícone. Mantenha os dois juntos na pasta extraída. O atalho abre o Save It! no navegador padrão. O arquivo `.html` pode continuar exibindo o ícone do navegador no Explorer.

Para atualizar no computador, substitua o HTML na mesma pasta e continue usando o mesmo navegador.

## Como usar

1. Crie sua conta, confirme o e-mail e entre. Um tutorial apresenta o aplicativo no primeiro acesso.
2. Escolha **Salvar link**, cole um endereço e selecione a pasta. No Android, você também pode usar **Compartilhar → Save It!** em outro app.
3. Organize os marcadores em **Pastas**. O menu de três pontos permite editar o nome, a cor e a pasta superior.
4. Toque no visto para concluir um marcador. Você pode restaurá-lo em **Concluídos**.
5. Em **Configurações**, ajuste a aparência, faça um backup ou reveja o tutorial.

O primeiro acesso precisa de internet. Uma sessão já validada permite consultar a cópia do dispositivo sem conexão. As alterações pendentes são sincronizadas quando a conexão volta.

## Importar sua coleção

Importe JSON ou HTML em **Configurações**. Antes de confirmar, o Save It! mostra quantos links e pastas encontrou e permite ignorar duplicados.

Backups do próprio app e do Savr têm suporte à estrutura de pastas. Outros arquivos JSON e HTML também podem ser lidos, preservando pastas e subpastas quando a hierarquia é reconhecível. Se a estrutura estiver danificada, o app procura links HTTP e HTTPS no texto e oferece a recuperação em **Sem pasta**.

A opção **Importar só os links** permite começar pelo conteúdo e organizar as pastas depois. O JSON exportado pelo Save It! preserva notas, cores, conclusão e hierarquia. O HTML exportado pode ser importado por outros navegadores.

Com as prévias externas ativadas, o app procura imagens e descrições ausentes. Alguns sites limitam esse acesso. Você pode consultar novamente os metadados em **Configurações → Atualizar prévias**.

## Desenvolvimento

A interface é compartilhada pelo HTML para computador e pelo WebView do Android. O código Kotlin integra compartilhamento, abertura de links e seleção de arquivos ao sistema.

Para compilar, use JDK 17 ou 21 e Android SDK 35.

```sh
./gradlew testDebugUnitTest assembleDebug
```

O APK de desenvolvimento fica em `app/build/outputs/apk/debug/app-debug.apk`. A configuração de conta, as regras do Firestore e a geração dos arquivos com sincronização estão em [sync/README.md](sync/README.md).
