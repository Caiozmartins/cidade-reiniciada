export const NATIVE_LANGUAGES = {
  lua: { name: 'Lua', extension: 'lua', comment: '--', native: true, description: 'Comandos curtos e blocos fáceis de ler.', print: 'print(nomeDaVariavel)' },
  java: { name: 'Java', extension: 'java', filename: 'Programa.java', comment: '//', native: true, description: 'Tipos, métodos e uma estrutura explícita.', print: 'System.out.println(nomeDaVariavel);' },
  go: { name: 'Go', extension: 'go', comment: '//', native: true, description: 'Tipos e laços com uma sintaxe direta.', print: 'fmt.Println(nomeDaVariavel)' },
  swift: { name: 'Swift', extension: 'swift', comment: '//', native: true, description: 'Leitura clara, tipos e tratamento de erros.', print: 'print(nomeDaVariavel)' }
};

export function commandFor(method, language, argument = method === 'move' ? '"east"' : '') {
  const receiver = language === 'java' ? 'Robot' : 'robot';
  const name = language === 'go' ? method[0].toUpperCase() + method.slice(1) : method;
  const prefix = ['python', 'javascript'].includes(language) ? 'await ' : language === 'swift' ? 'try ' : '';
  const suffix = ['javascript', 'java'].includes(language) ? ';' : '';
  return `${prefix}${receiver}.${name}(${argument})${suffix}`;
}

export function wrapNativeProgram(body, language, { functions = '', imports = '' } = {}) {
  const indent = (text, prefix) => text.split('\n').map(line => line ? prefix + line : '').join('\n');
  if (language === 'java') return `public class Programa {\n${functions ? indent(functions, '    ') + '\n\n' : ''}    public static void main(String[] args) throws Exception {\n${indent(body, '        ')}\n    }\n}\n`;
  if (language === 'go') return `package main\n${imports ? '\nimport ' + imports + '\n' : ''}\n${functions ? functions + '\n\n' : ''}func main() {\n${indent(body, '\t')}\n}\n`;
  return (functions ? functions + '\n\n' : '') + body + '\n';
}

export function nativeStarter(index, language) {
  const comment = NATIVE_LANGUAGES[language].comment;
  const notes = [
    ['Os motores de Nilo estão prontos.', 'Cada comando move uma posição.'],
    ['O sinal amarelo indica uma peça.', 'Mover e recolher são ações diferentes.'],
    ['Quais ações se repetem no caminho?', 'Você já pode usar um laço for.'],
    ['O sensor examina a posição atual.', 'Ele retorna "scrap" ou "empty".'],
    ['Consulte a bateria e planeje sua rota.'],
    ['Há um obstáculo na coluna 4, linha 4.', 'Planeje um caminho ao redor dele.'],
    ['Nilo já está sobre a pilha.', 'Como saber quando parar?'],
    ['Uma cidade inteira começa com uma rotina.', 'Combine os conceitos que você aprendeu.']
  ];
  let body = notes[index].map(line => comment + ' ' + line).join('\n') + '\n';
  if (index === 0) body += commandFor('move', language) + '\n\n' + comment + ' Continue o caminho até o sinal.\n';
  else if (index === 4) body += {
    lua: 'local energia = robot.battery()\nprint(energia)\n',
    java: 'int energia = Robot.battery();\nSystem.out.println(energia);\n',
    go: 'energia := robot.Battery()\nfmt.Println(energia)\n',
    swift: 'let energia = try robot.battery()\nprint(energia)\n'
  }[language];
  body += '\n';
  return wrapNativeProgram(body, language, { imports: index === 4 && language === 'go' ? '"fmt"' : '' });
}

export function nativeHints(index, language, original) {
  const hints = original.map(text => text.replace(/(?:await )?robot\.(\w+)\(\)/g, (_, method) => commandFor(method, language).replace(/;$/, '')));
  if (index === 0) hints[2] = `${NATIVE_LANGUAGES[language].name} executa as instruções na ordem em que você as escreve. Uma ação pode aparecer mais de uma vez.`;
  if (index === 2) {
    hints[2] = language === 'lua' ? 'Um laço for repete as ações entre do e end.' : 'Um laço for repete as ações entre as chaves { }.';
    hints[3] = language === 'lua' ? 'Um contador de 1 até 4 faz quatro repetições. Quais ações pertencem ao bloco?' : 'Um contador pode começar em 0 e aumentar enquanto for menor que 4. Quais ações pertencem ao bloco?';
  }
  if (index === 3 && language === 'java') hints[3] = 'Robot.inspect() retorna o conteúdo da posição. Use .equals("scrap") para comparar esse texto antes de coletar.';
  if (index === 6 && language === 'go') hints[2] = 'Em Go, for também repete enquanto uma condição for verdadeira. Consulte o sensor a cada repetição.';
  return hints;
}

export function nativeLesson(index, language, base) {
  const examples = {
    lua: [commandFor('move', language), commandFor('collect', language), 'for vez = 1, 3 do\n    print("Olá!")\nend', 'local temperatura = 31\nif temperatura > 30 then\n    print("Está quente")\nend', 'local distancia = 12\nprint(distancia)', commandFor('deposit', language), 'local tentativas = 0\nwhile tentativas < 3 do\n    tentativas = tentativas + 1\nend', 'local function anunciar()\n    print("Pronto!")\nend\nanunciar()'],
    java: [commandFor('move', language), commandFor('collect', language), 'for (int vez = 0; vez < 3; vez++) {\n    System.out.println("Olá!");\n}', 'int temperatura = 31;\nif (temperatura > 30) {\n    System.out.println("Está quente");\n}', 'int distancia = 12;\nSystem.out.println(distancia);', commandFor('deposit', language), 'int tentativas = 0;\nwhile (tentativas < 3) {\n    tentativas++;\n}', 'anunciar();'],
    go: [commandFor('move', language), commandFor('collect', language), 'for vez := 0; vez < 3; vez++ {\n\tfmt.Println("Olá!")\n}', 'temperatura := 31\nif temperatura > 30 {\n\tfmt.Println("Está quente")\n}', 'distancia := 12\nfmt.Println(distancia)', commandFor('deposit', language), 'tentativas := 0\nfor tentativas < 3 {\n\ttentativas++\n}', 'anunciar()'],
    swift: [commandFor('move', language), commandFor('collect', language), 'for _ in 0..<3 {\n    print("Olá!")\n}', 'let temperatura = 31\nif temperatura > 30 {\n    print("Está quente")\n}', 'let distancia = 12\nprint(distancia)', commandFor('deposit', language), 'var tentativas = 0\nwhile tentativas < 3 {\n    tentativas += 1\n}', 'func anunciar() {\n    print("Pronto!")\n}\nanunciar()']
  };
  const explanations = {
    lua: ['robot é Nilo; move manda mover e "east" significa leste. Cada chamada aguarda a ação terminar.', 'collect significa coletar. Nilo precisa estar sobre uma peça.', 'O contador passa por 1, 2 e 3. do abre o bloco e end o encerra.', 'if significa “se”; then inicia as ações da condição e end fecha o bloco. Use == para comparar igualdade.', 'local cria uma variável. = atribui o valor e print o mostra no console.', 'deposit entrega todas as peças quando Nilo está sobre o depósito.', 'while verifica a condição de novo a cada repetição. Algo precisa mudar para o laço terminar.', 'local function dá nome à rotina; end a encerra. Chamadas de Nilo podem ser usadas dentro dela.'],
    java: ['Escreva as ações dentro de main. Robot é Nilo e move("east") avança uma posição. throws Exception permite que o jogo explique erros das ações.', 'Robot.collect() recolhe uma peça na posição atual. Use ponto e vírgula após o comando.', 'int declara um contador inteiro. vez++ aumenta o valor e as chaves delimitam o bloco.', 'if executa o bloco quando a comparação é verdadeira. Para comparar textos, use .equals(...), como Robot.inspect().equals("scrap").', 'int indica um número inteiro. System.out.println mostra o valor no console.', 'Robot.deposit() transfere as peças no depósito. Coloque o comando dentro de main.', 'A condição do while é verificada a cada repetição. tentativas++ faz o contador avançar.', 'Declare métodos static dentro de Programa, fora de main. Métodos que chamam Robot devem declarar throws Exception.'],
    go: ['Escreva as ações dentro de func main. Os métodos começam com maiúscula: robot.Move("east"). A chamada espera a ação terminar.', 'robot.Collect() recolhe uma peça na posição atual.', ':= cria o contador; vez++ o aumenta. As chaves delimitam o bloco. fmt.Println requer import "fmt".', 'if executa o bloco quando a comparação é verdadeira. Use == para comparar textos e números.', ':= cria uma variável e deduz seu tipo. fmt.Println mostra o valor; import "fmt" disponibiliza essa função.', 'robot.Deposit() transfere as peças no depósito. Escreva a ação dentro de main.', 'Go usa for também para “enquanto”. A condição é verificada novamente até ficar falsa.', 'Declare funções fora de main e chame-as pelo nome. As ações de Nilo também podem ficar dentro dessas funções.'],
    swift: ['try permite que uma ação explique o erro se não puder ser feita. robot é Nilo e move("east") avança uma posição.', 'try robot.collect() recolhe uma peça na posição atual.', '0..<3 passa por 0, 1 e 2. O sublinhado ignora o contador quando seu valor não é necessário.', 'if executa o bloco quando a comparação é verdadeira. Use == para comparar textos e números.', 'let cria um valor fixo. Use var quando precisar alterá-lo depois. print mostra o valor no console.', 'try robot.deposit() transfere as peças quando Nilo está sobre o depósito.', 'var permite alterar o contador. += 1 o aumenta para que a condição deixe de ser verdadeira.', 'func dá nome à rotina. Se ela chamar ações com try, declare throws: func rotina() throws { ... }, e chame com try rotina().']
  };
  const functions = index === 7 ? { java: 'static void anunciar() {\n    System.out.println("Pronto!");\n}', go: 'func anunciar() {\n\tfmt.Println("Pronto!")\n}' }[language] || '' : '';
  const example = wrapNativeProgram(examples[language][index], language, { functions, imports: language === 'go' && [2, 3, 4, 7].includes(index) ? '"fmt"' : '' }).trimEnd();
  return { ...base, ...(index === 6 && language === 'go' ? { title: 'Repita enquanto fizer sentido', body: 'Em Go, o laço for também repete um bloco enquanto uma condição continuar verdadeira. Algo precisa mudar para que ele termine.' } : {}), example, explain: explanations[language][index] };
}
