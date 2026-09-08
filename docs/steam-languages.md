# Linguagens e distribuição na Steam

Atualizado após a implementação do protótipo 0.3. O destino confirmado do Cidade Reiniciada é a Steam, com a experiência de instalar, abrir o jogo e programar. Python, JavaScript, Lua, Java, Go e Swift estão integrados à versão local e passaram pelas oito missões com execução real no macOS arm64.

## Como outros jogos fazem

Jogos de programação podem integrar o ambiente que executa os programas do jogador. JOY OF PROGRAMMING anuncia Python real e disponibiliza a interface Python do jogo. Isso demonstra o uso de uma linguagem de propósito geral em um jogo vendido pela Steam. [Página do jogo](https://store.steampowered.com/app/2216770/), [interface oficial pyjop](https://github.com/maschere/pyjop).

Bitburner tem versões web e Steam. O projeto oficial documenta a construção do aplicativo Electron, e seu modelo oficial de scripts atende às versões Web e Electron/Steam. É uma referência concreta para reaproveitar uma interface web em um jogo desktop. [Código oficial](https://github.com/bitburner-official/bitburner-src), [construção do aplicativo](https://github.com/bitburner-official/bitburner-src/blob/dev/CONTRIBUTING.md), [modelo oficial de scripts](https://github.com/bitburner-official/typescript-template).

A arquitetura proposta para Cidade Reiniciada usa esse princípio: o jogo leva o ambiente de execução necessário, e a biblioteca de comandos conecta o programa do jogador ao mundo. O trabalho é integrar, empacotar e testar as ferramentas correspondentes a cada linguagem e sistema.

## O que já está implementado

| Linguagem | Execução atual | Evidência local |
| --- | --- | --- |
| Python | CPython/Pyodide com arquivos do jogo, em Worker | Oito missões, sintaxe, limites, variáveis e organização |
| JavaScript | AsyncFunction em Worker | Oito missões, console, linhas e interrupção |
| Lua | Interpretador Lua e biblioteca reduzida do robô | Oito missões, lições, consultas, pausa e interrupção |
| Java | javac, biblioteca Robot e JVM supervisionada | Oito missões, tipos reais, diagnóstico e processos filhos |
| Go | go build e executável supervisionado; gofmt no editor | Oito missões, consultas, diagnóstico e pausa |
| Swift | swiftc, biblioteca robot e executável supervisionado | Oito missões, try/throws reais, diagnóstico e pausa |

As seis linguagens têm materiais próprios, destaque de sintaxe, exportação e rascunhos separados. O seletor habilita as ferramentas presentes na instalação. A demo puramente estática continua com Python e JavaScript; o servidor local acrescenta os quatro executores nativos.

`server/native-runner.js` supervisiona compilação e execução. O cliente em `dist/native-runtime.js` transmite eventos com identificadores de tentativa e ação. O motor continua validando as regras do mundo. Interromper invalida a tentativa e encerra seu processo; uma resposta antiga não pode mover Nilo numa tentativa nova.

Foram aprovados 148 testes, sem falhas nem pulos, nesta máquina macOS arm64, na revalidação de 8 de setembro de 2026. Isso inclui as oito missões nas seis linguagens, verificações do transporte utilizado pelo editor e regressões de diagnósticos Python sem `await`. A inspeção visual das novas telas ficou pendente por indisponibilidade do navegador de automação.

## Empacotar para o jogador

Electron permanece uma opção para hospedar a interface HTML/CSS/Three.js e controlar os executores locais. O projeto ainda não contém um aplicativo Electron empacotado. A implementação nativa foi separada da interface para ser aproveitada nesse aplicativo, sem exigir um servidor remoto de compilação.

O pacote deve incluir:

- A interface, Three.js e CPython/Pyodide já fornecidos em `dist`.
- O interpretador Lua compilado para o sistema de destino.
- Uma distribuição Java com compilador e JVM; somente uma JVM não compila novos programas.
- A distribuição Go, biblioteca padrão e gofmt, com compilação local sem downloads de módulos.
- Swift com as bibliotecas, SDKs e dependências exigidos pelo sistema de destino.

Os caminhos e o modo que aceita somente ferramentas do pacote já estão implementados e documentados em [execução local](native-languages.md). `CIDADE_BUNDLED_ONLY=1` impede que uma instalação aparentemente completa dependa, sem perceber, do PATH do desenvolvedor. O processo desktop deverá configurar também um cache gravável nos dados do aplicativo.

No aplicativo Electron, a interface deve manter Node desabilitado, isolamento de contexto e uma ponte restrita às operações do jogo. Os programas dos jogadores precisam de isolamento próprio por sistema: executar em processos separados, sozinho, não limita acesso a arquivos e rede. O supervisor atual é local e não deve ser exposto como serviço público. [Orientações do Electron](https://www.electronjs.org/docs/latest/tutorial/security).

## Plataformas e próxima prova de distribuição

Windows continua sendo a hipótese de primeiro lançamento, ainda sem uma decisão de exclusividade. macOS e Linux também podem receber pacotes próprios. A Steam oferece distribuição nesses sistemas, mas cada pacote precisa das ferramentas e verificações correspondentes. [Plataformas na Steam](https://partner.steamgames.com/doc/store/application/platforms).

A próxima prova deve produzir um aplicativo instalável com as linguagens incluídas e executar a suíte em uma máquina limpa, sem JDK, Go, Swift ou Lua previamente instalados. Ela deve medir primeira compilação, memória, tamanho instalado e encerramento dos processos, além de verificar WebGL, áudio, persistência, teclado e os controles visuais.

O objetivo de lançamento é que o jogador escolha a linguagem e jogue sem configurar compiladores. A integração das linguagens já funciona no ambiente local; o pacote desktop completo, o isolamento e a validação por sistema são o trabalho restante para essa experiência na Steam. Nenhuma publicação, contratação ou custo de cadastro foi realizado nesta implementação.
