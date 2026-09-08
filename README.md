# Cidade Reiniciada — Protótipo 0.3

Jogo de programação e reconstrução criado para Caio. O jogador programa Nilo, um robô de manutenção, para recuperar recursos e devolver energia a um quarteirão abandonado.

## Jogar e executar localmente

O jogo integra **Python, JavaScript, Lua, Java, Go e Swift reais**. Python/JavaScript executam em Workers; as quatro novas linguagens executam em processos locais supervisionados. Não são necessários serviços pagos nem chaves de API.

Com Node.js 22 ou superior instalado, na raiz do projeto:

```sh
npm start
```

Abra `http://localhost:8000` no navegador. O servidor atende somente esta máquina e informa quais ferramentas encontrou. Nesta máquina, as seis linguagens estão disponíveis. Para conferir em outro ambiente, use `npm run runtimes`. As instruções de configuração ficam em [execução local das linguagens](docs/native-languages.md).

Para a demo estática, apenas com Python e JavaScript, continua disponível `npm run start:web` ou `python3 -m http.server 8000 --directory public`.

Não abra `index.html` por `file://`: WebAssembly, módulos e Workers precisam de um servidor HTTP. O mapa requer WebGL 2 e aceleração gráfica. A versão hospedada precisa de conexão para carregar seus arquivos; servindo esta cópia localmente, o jogo não depende de uma CDN.

## Conteúdo implementado

- Um quarteirão 3D isométrico com câmera ajustável, oito missões e um robô animado.
- Abertura automática para novos jogadores, escolha de linguagem e guia em quatro etapas que acompanha a primeira execução sem fornecer a solução completa.
- Python real via CPython/Pyodide 0.28.2 e JavaScript real via AsyncFunction, cada um em seu Web Worker dedicado.
- Lua real no interpretador local; Java compilado com javac e executado na JVM; Go e Swift compilados e executados como programas nativos. O editor mostra a preparação, permite interromper e destaca as linhas das ações e dos erros.
- As seis linguagens têm rascunhos, lições, quatro pistas por missão, destaque de sintaxe e exportação próprios. Go usa métodos como `robot.Move`, Java usa `Robot.move`, Swift usa `try` e Lua usa blocos com `end`.
- Seletor de linguagem diretamente no editor, com troca imediata, identificação da linguagem ativa e exemplo de sintaxe. O painel “Como escrever nesta linguagem” explica a estrutura; rascunhos existentes são preservados.
- Troca de linguagem pelo editor, preservando conquistas e rascunhos separados nas seis linguagens. Os salvamentos anteriores são migrados sem apagar código Python/JavaScript. Ao abrir uma instalação sem a linguagem anteriormente escolhida, o rascunho é preservado e Python fica selecionado.
- Explicações de conceitos antes das missões, com exemplos independentes e perguntas para reflexão. O manual apresenta os comandos da etapa atual.
- Sequência, `for`, `if`, variáveis, repetição com condição (`while` ou `for` em Go) e integração; funções disponíveis no desafio final, com a sintaxe de cada linguagem.
- Movimento com colisões, bateria, coleta, sensor, recarga, depósito e reparo.
- Editor com destaque de sintaxe, números de linha, controles para indentar e recuar blocos, desfazer/refazer, exportação `.py`, `.js`, `.lua`, `.java`, `.go` ou `.swift` e indicação da linha de uma ação. Java é exportado como `Programa.java`, compatível com o nome da classe pública.
- Botão “Organizar código” em Python para padronizar recuos reconhecíveis em quatro espaços, corrigir misturas equivalentes de tabs/espaços e remover recuo externo de trechos colados. A organização preserva a estrutura dos programas válidos e não executa o código. Quando faltam informações para definir um bloco, indica a linha para ajuste manual.
- Console, observação de variáveis durante chamadas do robô em Python, pausa, próxima ação, interrupção, reinício e velocidade. Nas outras linguagens, o painel explica como imprimir valores no console.
- Terminal com diagnósticos específicos em português: linha e coluna quando disponíveis, trecho do programa, motivo da falha, orientação e botão para ir ao erro no editor. A mensagem original pode ser expandida. Há tratamento para nomes e métodos incorretos, argumentos, tipos, recuo, delimitadores, `try`, `await`, limites e erros das ações do robô.
- JavaScript usa Acorn localmente para localizar erros de sintaxe antes das ações. Python trata chamadas sem `await` como erro da tentativa, inclusive na última linha e em consultas guardadas em variáveis. O diagnóstico indica a linha de criação da chamada e continua funcionando nas tentativas seguintes.
- Organização de Go com o `gofmt` real, sem executar o programa; indentação com tabs em Go e reconhecimento dos blocos Lua no Enter.
- Quatro pistas por missão, reveladas uma por vez, sob solicitação. As pistas nunca revelam o programa completo.
- Progresso, códigos e nível das pistas salvos neste navegador; sem conta e sem sincronização em nuvem.
- Rádio da estação com três composições instrumentais originais, sintetizadas com Web Audio: “Luzes da estação”, “Entre ruas e estrelas” e “Depois da meia-noite”. Piano elétrico, baixo, acordes com sétimas e nonas e batidas com swing. As faixas seguem em sequência automaticamente, em andamentos de 72–84 BPM. Não usam áudio, vozes, melodias ou samples extraídos da referência do YouTube.
- A música começa após a interação do jogador, continua entre missões e pausa quando a aba fica oculta. Controles de música, próxima faixa, volume da trilha e efeitos separados, com preferências salvas.
- Sons sintetizados opcionais. Não há imagens, músicas ou modelos de terceiros além das bibliotecas indicadas em THIRD_PARTY_NOTICES.md.

## API de programação

Em Python e JavaScript, use `await` para esperar a ação de Nilo terminar. Em Python há suporte a `await` no nível superior; JavaScript executa dentro de uma função assíncrona. Lua, Java e Go aguardam o retorno de cada chamada. Swift usa `try` para propagar erros das ações. Os programas são executados por seus interpretadores/compiladores reais.

| Linguagem | Um movimento | Observar valores |
| --- | --- | --- |
| Python | `await robot.move("east")` | `print(valor)` |
| JavaScript | `await robot.move("east");` | `console.log(valor);` |
| Lua | `robot.move("east")` | `print(valor)` |
| Java | `Robot.move("east");` dentro de `Programa.main` | `System.out.println(valor);` |
| Go | `robot.Move("east")` dentro de `func main` | `fmt.Println(valor)` com `import "fmt"` |
| Swift | `try robot.move("east")` | `print(valor)` |

A tabela abaixo usa Python. O manual no jogo apresenta automaticamente a sintaxe da linguagem selecionada. `position` retorna `[coluna, linha]`; em Lua, os índices da tabela são 1 e 2, e nas demais linguagens são 0 e 1.

| Comando | Resultado / efeito |
| --- | --- |
| `await robot.move("east")` | Move uma posição, consumindo 4% de bateria. Direções: east, west, north, south. |
| `await robot.collect()` | Recolhe uma peça na posição atual, consumindo 2%. |
| `await robot.inspect()` | Retorna `"scrap"` ou `"empty"` sobre a posição atual. |
| `await robot.battery()` | Retorna a bateria atual. |
| `await robot.inventory()` | Retorna a quantidade de peças carregadas. |
| `await robot.position()` | Retorna `[coluna, linha]`. |
| `await robot.recharge()` | Recarrega na posição `[1, 4]`. |
| `await robot.deposit()` | Transfere o inventário ao depósito em `[3, 6]`. |
| `await robot.repair()` | Consome três peças e repara o gerador em `[7, 4]`. |

O eixo de colunas cresce para leste e o eixo de linhas cresce para sul. Ambos vão de 0 a 8. O ponto `[4, 4]` contém um obstáculo, exceto na segunda missão, em que contém a peça do tutorial.

Cada execução começa em um estado inicial determinístico. A tentativa reinicia sem apagar código e conquistas. O objetivo é validado ao fim do programa; uma tentativa que termina com erro não promove o jogador, mesmo que tenha passado pelo destino antes do erro.

## Arquitetura

- `public/js/engine.js`: regras e estados determinísticos, sem dependência de interface ou renderer.
- `public/js/world.js`: apresentação Three.js. Consome o estado do motor e interpola animações.
- `public/js/app.js`: interface, progresso local e protocolo de execução.
- `public/js/editor.js`: seleção de linhas, indentação, atalhos e histórico de edição.
- `public/js/code-display.js` e `public/css/editor.css`: destaque de sintaxe, sincronização da exibição com a digitação e layout do editor.
- `public/js/editor-document.js`: programa, arquivo e explicação de sintaxe da linguagem escolhida, preservando o rascunho correspondente.
- `public/js/diagnostics.js`: interpretação dos diagnósticos reais, explicações em português e apresentação segura do código no terminal.
- `public/python/python_format.py`: organização de indentação com o tokenizer e a árvore sintática do CPython.
- `public/js/python-worker.js`: carrega CPython, executa programas e troca mensagens com o motor.
- `public/python/python_diagnostics.py`: captura avisos de corrotinas sem `await` e sua linha de criação, restaurando a configuração de avisos ao fim de cada tentativa.
- `public/python/python_runtime.py`: API Python do robô e limite de linhas executadas.
- `public/js/javascript-runtime.js` e `javascript-worker.js`: execução JavaScript e protocolo de ações.
- `public/js/languages.js`: configuração de linguagens, exemplos, pistas, lições e migração de salvamento.
- `public/js/onboarding.js`: abertura, seleção das linguagens presentes, guia contextual e explicações de missões.
- `public/js/native-languages.js`: comandos, rascunhos, lições e pistas de Lua, Java, Go e Swift.
- `public/js/native-runtime.js`: transporte de eventos entre a interface e o executor local, compatível com o protocolo dos Workers.
- `server/index.js`: arquivos do jogo e API em loopback, com token de sessão, verificação de origem, limite de tentativas e cancelamento na desconexão.
- `server/native-runner.js` e `server/bridges/`: compilação, execução, chamadas do robô, diagnóstico de linhas, limites e encerramento dos processos.
- `server/runtime-config.js`: descoberta de ferramentas para desenvolvimento e modo que aceita somente runtimes incluídos no pacote.
- `server/go-format.js`: organização pelo gofmt, sem executar o código.
- `public/js/music.js`: composições e síntese musical original, sequenciador, mixagem e pausa.
- `tests/game.test.js`: testes das regras e execução das oito missões no mesmo CPython usado no jogo.

Essa separação permite reaproveitar o motor e os quatro adaptadores nativos no aplicativo desktop destinado à Steam.

## Verificação

Com Node.js moderno instalado:

```sh
npm test
```

Os **148 testes passaram no macOS arm64**, sem falhas nem pulos, na revalidação de 8 de setembro de 2026. Cobrem as oito missões nas seis linguagens, os rascunhos e as lições nativas, migração de salvamento, linhas do editor, console, pausa por ação, interrupção de laços infinitos, processos filhos, erros de compilação, limites e descarte de mensagens antigas. Há testes do transporte HTTP usado pelo jogo, da proteção de origem e do modo que aceita somente runtimes do pacote. As regressões de Python verificam chamadas sem `await` na última linha, consultas guardadas em variáveis, avisos repetidos e recuperação após erros, além de funções auxiliares e consultas aguardadas corretamente. Os organizadores de Python e Go são verificados sem executar o código durante a organização. As soluções de referência ficam apenas em `tests`, fora dos arquivos servidos ao jogador.

Em máquinas sem determinada ferramenta, os testes que dependem dela ficam marcados como pulados; isso não certifica suporte a essa linguagem. Antes de validar um pacote completo, rode `node scripts/check-runtimes.mjs --require-all` e exija também zero testes pulados.

## Ajustar a indentação

Escolha a linguagem no seletor **Linguagem do código**, no cabeçalho do editor. A troca é imediata e restaura o rascunho dessa linguagem. Os nomes `move`, `collect` e `inspect` representam a API comum de Nilo; os prefixos, maiúsculas, delimitadores e a estrutura do programa seguem cada linguagem.

Após um erro, o console abre um diagnóstico com a localização disponível. **Ir para a linha** seleciona o trecho; se você já alterou o código, o jogo pede uma nova execução para atualizar o diagnóstico. A linha deixa de ser marcada quando você edita. O texto digitado nunca é corrigido automaticamente pelo diagnóstico, e mensagens não reconhecidas continuam disponíveis em **Mensagem original**.

Selecione uma ou mais linhas e use **Indentar** ou **Recuar**. Os atalhos são `Tab` e `Shift + Tab`. Para sair do editor pelo teclado, pressione `Esc` e depois `Tab` (ou `Shift + Tab` para voltar).

Em Python, **Organizar código** padroniza a indentação ao clicar no botão. A alteração pode ser desfeita com **↶** ou `Ctrl/⌘ + Z`; **↷** ou `Ctrl/⌘ + Shift + Z` refaz. O histórico reinicia ao trocar de missão ou linguagem. A execução utiliza o código que está visível no editor.

Em Go, **Organizar código** usa `gofmt` e preserva suas convenções de tabs. Java, Lua e Swift oferecem Indentar, Recuar e histórico de edição; não têm organizador automático nesta versão.

Um bloco Python sem recuo pode ter mais de uma interpretação. Nesse caso, selecione as linhas que pertencem ao `for`, `if` ou `while` e use **Indentar**. O organizador não escolhe silenciosamente quais comandos devem se repetir.

## Distribuição Steam

O destino confirmado é a Steam, com a experiência de instalar, abrir e programar sem configurar ferramentas. As seis linguagens estão integradas à versão local. O [plano de distribuição desktop](docs/steam-languages.md) descreve os exemplos de jogos existentes, a arquitetura implementada e o trabalho de empacotamento necessário para incluir os runtimes no aplicativo.

## Limitações desta versão

- É um protótipo de navegador; não é um executável comercial nem uma submissão à Steam.
- As seis linguagens foram verificadas nesta máquina macOS arm64. A distribuição completa dos runtimes com o executável e os testes em máquinas limpas Windows/macOS/Linux ainda precisam ser feitos. A demo estática serve Python/JavaScript; as opções nativas precisam do executor local.
- O programa exportado depende da biblioteca do jogo; não é um programa independente de terminal.
- A pausa e o avanço atuam nas chamadas do robô, não em cada instrução arbitrária do CPython. Uma ação já iniciada termina antes da pausa.
- Em Python, o monitor de variáveis captura valores simples do escopo que chama uma ação, antes de seu resultado ser atribuído. Nas outras cinco linguagens, valores são observados com suas funções de impressão; não há captura automática dos escopos locais.
- Python tem limite de 15.000 eventos de linha; JavaScript e as linguagens nativas têm limite de 1.500 chamadas do robô. Há limite de 18 segundos de execução sem uma ação aguardando resposta e de 120 segundos para compilação nativa. O tempo de espera de uma ação pausada não é contado. Interromper descarta o Worker ou encerra o processo nativo.
- O executor nativo é uma ferramenta local de desenvolvimento. Java, Go e Swift executam código com permissões do usuário; processos separados e validação de origem não são um sandbox de arquivos e rede. O isolamento por sistema é parte do trabalho de distribuição desktop. Lua recebe uma biblioteca reduzida, sem `io`, `os`, `debug` ou `require`.
- O encerramento de grupos de processos foi testado no macOS. A implementação Windows usa `taskkill /T`; o ciclo de vida de processos filhos e o isolamento deverão ser validados e reforçados no pacote Windows.
- Dicas são específicas por missão e graduais, com convite após tentativas; não são respostas geradas por IA nem uma análise semântica universal do código.
- A progressão desbloqueia missões sequenciais; não há mundo persistente livre, múltiplos robôs, economia ou campanha completa.
- Estado local pode ser perdido ao limpar dados do navegador. Não há Steam Cloud.
- Validação desta implementação: 148 testes automatizados e checagens de sintaxe. O navegador de automação estava indisponível nesta sessão; as novas telas e os seis fluxos ainda precisam de conferência visual. O editor anterior havia sido inspecionado no Chrome em 1440, 1024 e 390 px.

## Próximos marcos para uma versão comercial

1. Testes assistidos com iniciantes: compreensão, abandono, uso das pistas e diversão.
2. Refinar interface, direção de arte e currículo a partir dos testes, inclusive navegação por teclado, acessibilidade e inglês.
3. Empacotar a interface e os executores já integrados em um aplicativo desktop; incluir as ferramentas de linguagem e validar isolamento, instalação e desempenho por sistema.
4. Sistemas persistentes de cidade, produção e energia; missões mais abertas e funções reutilizáveis.
5. Expandir o currículo das seis linguagens integradas e validar os pacotes de cada sistema operacional.
6. Demo comercial, materiais da loja, integração Steamworks, avaliação de licenças e QA de sistemas suportados.

Nenhum custo de publicação, cadastro, serviço de compilação ou contratação foi realizado nesta etapa.
