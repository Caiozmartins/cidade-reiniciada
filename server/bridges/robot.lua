local source, nonce = arg[1], arg[2]
local sequence = 0
local activeLine = 1
io.stdout:setvbuf('no')
-- Remember the source line even when a tail call removes the player's frame.
debug.sethook(function()
    local info = debug.getinfo(2, 'Sl')
    if info.source == '@' .. source then activeLine = info.currentline end
end, 'l')
local function fail(message)
    error(source .. ':' .. activeLine .. ': ' .. message, 0)
end
local function call(method, direction)
    local line = activeLine
    if method == 'move' and direction ~= 'east' and direction ~= 'west' and direction ~= 'north' and direction ~= 'south' then
        fail('Direção desconhecida. Use east, west, north ou south.')
    end
    sequence = sequence + 1
    io.stderr:write('\n' .. nonce .. '|' .. sequence .. '|' .. line .. '|' .. method .. '|' .. (direction or '') .. '\n')
    io.stderr:flush()
    local reply = io.stdin:read('*l')
    if not reply then fail('Execução interrompida.') end
    if reply:sub(1, 4) == 'ERR\t' then fail(reply:sub(5)) end
    return reply:sub(4)
end
local robot = {}
local function arguments(method, expected, ...)
    local count = select('#', ...)
    if count ~= expected then
        fail('Argumentos inválidos: robot.' .. method .. ' espera ' .. expected .. ' argumento(s); recebeu ' .. count .. '.')
    end
end
robot.move = function(...)
    arguments('move', 1, ...)
    call('move', ...)
end
for _, method in ipairs({'collect','recharge','deposit','repair'}) do
    robot[method] = function(...) arguments(method, 0, ...); call(method) end
end
robot.inspect = function(...) arguments('inspect', 0, ...); return call('inspect') end
robot.battery = function(...) arguments('battery', 0, ...); return tonumber(call('battery')) end
robot.inventory = function(...) arguments('inventory', 0, ...); return tonumber(call('inventory')) end
robot.position = function(...)
    arguments('position', 0, ...)
    local value = call('position')
    local x, z = value:match('^(%d+),(%d+)$')
    return {tonumber(x), tonumber(z)}
end
local environment = {
    robot=robot, print=print, pairs=pairs, ipairs=ipairs, next=next, type=type,
    tostring=tostring, tonumber=tonumber, assert=assert, error=error, pcall=pcall,
    select=select, math=math, string=string, table=table, utf8=utf8,
}
local program, diagnostic = loadfile(source, 't', environment)
if not program then io.stderr:write(diagnostic .. '\n'); os.exit(1) end
program()
