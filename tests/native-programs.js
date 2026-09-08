// Complete programs stay outside dist: mission solutions are never shipped to the player.
export const java = (body, functions = '') => `public class Programa {\n${functions}\n    public static void main(String[] args) throws Exception {\n${body}\n    }\n}\n`;
export const go = (body, functions = '', imports = '') => `package main\n${imports ? 'import ' + imports + '\n' : ''}${functions}\nfunc main() {\n${body}\n}\n`;
export const programs = {
  lua: [
    'robot.move("east")\nrobot.move("east")',
    'robot.move("east")\nrobot.collect()',
    'for passo = 1, 4 do\n robot.move("east")\n robot.collect()\nend',
    'for passo = 1, 5 do\n robot.move("east")\n if robot.inspect() == "scrap" then robot.collect() end\nend',
    'local energia = robot.battery()\nif energia < 20 then robot.move("west"); robot.recharge() end\nrobot.move("north")\nfor passo = 1, 5 do robot.move("east") end\nrobot.move("south")',
    'for passo = 1, 2 do robot.move("south") end\nfor passo = 1, 2 do robot.move("west") end\nrobot.deposit()',
    'while robot.inspect() == "scrap" do robot.collect() end',
    'local function coletar()\n for passo = 1, 5 do\n  robot.move("east")\n  if robot.inspect() == "scrap" then robot.collect() end\n end\nend\ncoletar()\nrobot.move("east")\nrobot.move("south")\nrobot.repair()'
  ],
  java: [
    java('Robot.move("east");\nRobot.move("east");'),
    java('Robot.move("east");\nRobot.collect();'),
    java('for (int passo = 0; passo < 4; passo++) {\n Robot.move("east");\n Robot.collect();\n}'),
    java('for (int passo = 0; passo < 5; passo++) {\n Robot.move("east");\n if (Robot.inspect().equals("scrap")) Robot.collect();\n}'),
    java('int energia = Robot.battery();\nif (energia < 20) { Robot.move("west"); Robot.recharge(); }\nRobot.move("north");\nfor (int passo = 0; passo < 5; passo++) Robot.move("east");\nRobot.move("south");'),
    java('for (int passo = 0; passo < 2; passo++) Robot.move("south");\nfor (int passo = 0; passo < 2; passo++) Robot.move("west");\nRobot.deposit();'),
    java('while (Robot.inspect().equals("scrap")) { Robot.collect(); }'),
    java('coletar();\nRobot.move("east");\nRobot.move("south");\nRobot.repair();', 'static void coletar() throws Exception {\n for (int passo = 0; passo < 5; passo++) {\n  Robot.move("east");\n  if (Robot.inspect().equals("scrap")) Robot.collect();\n }\n}')
  ],
  go: [
    go('robot.Move("east")\nrobot.Move("east")'),
    go('robot.Move("east")\nrobot.Collect()'),
    go('for passo := 0; passo < 4; passo++ {\n robot.Move("east")\n robot.Collect()\n}'),
    go('for passo := 0; passo < 5; passo++ {\n robot.Move("east")\n if robot.Inspect() == "scrap" { robot.Collect() }\n}'),
    go('energia := robot.Battery()\nif energia < 20 { robot.Move("west"); robot.Recharge() }\nrobot.Move("north")\nfor passo := 0; passo < 5; passo++ { robot.Move("east") }\nrobot.Move("south")'),
    go('for passo := 0; passo < 2; passo++ { robot.Move("south") }\nfor passo := 0; passo < 2; passo++ { robot.Move("west") }\nrobot.Deposit()'),
    go('for robot.Inspect() == "scrap" { robot.Collect() }'),
    go('coletar()\nrobot.Move("east")\nrobot.Move("south")\nrobot.Repair()', 'func coletar() {\n for passo := 0; passo < 5; passo++ {\n  robot.Move("east")\n  if robot.Inspect() == "scrap" { robot.Collect() }\n }\n}')
  ],
  swift: [
    'try robot.move("east")\ntry robot.move("east")',
    'try robot.move("east")\ntry robot.collect()',
    'for _ in 0..<4 {\n try robot.move("east")\n try robot.collect()\n}',
    'for _ in 0..<5 {\n try robot.move("east")\n if try robot.inspect() == "scrap" { try robot.collect() }\n}',
    'let energia = try robot.battery()\nif energia < 20 { try robot.move("west"); try robot.recharge() }\ntry robot.move("north")\nfor _ in 0..<5 { try robot.move("east") }\ntry robot.move("south")',
    'for _ in 0..<2 { try robot.move("south") }\nfor _ in 0..<2 { try robot.move("west") }\ntry robot.deposit()',
    'while try robot.inspect() == "scrap" { try robot.collect() }',
    'func coletar() throws {\n for _ in 0..<5 {\n  try robot.move("east")\n  if try robot.inspect() == "scrap" { try robot.collect() }\n }\n}\ntry coletar()\ntry robot.move("east")\ntry robot.move("south")\ntry robot.repair()'
  ]
};
export const invalid = { lua: 'robot.move("east")\nif then', java: java('Robot.move("east");\nint valor = ;'), go: go('robot.Move("east")\nvalor := '), swift: 'try robot.move("east")\nlet valor =' };
export const loops = { lua: 'while true do end', java: java('while (true) {}'), go: go('for {}'), swift: 'while true {}' };
export const queries = {
  lua: 'local pos = robot.position()\nprint(pos[1], pos[2])\nprint(robot.battery())\nprint(robot.inventory())',
  java: java('int[] pos = Robot.position();\nSystem.out.println(pos[0] + " " + pos[1]);\nSystem.out.println(Robot.battery());\nSystem.out.println(Robot.inventory());'),
  go: go('pos := robot.Position()\nfmt.Println(pos[0], pos[1])\nfmt.Println(robot.Battery())\nfmt.Println(robot.Inventory())', '', '"fmt"'),
  swift: 'let pos = try robot.position()\nprint(pos[0], pos[1])\nprint(try robot.battery())\nprint(try robot.inventory())'
};
