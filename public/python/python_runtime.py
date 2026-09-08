"""Python bridge for the browser prototype. No source translation or pretend interpreter."""
import json as _json
import sys as _sys
import cidade_bridge as _bridge

class Robot:
    async def _call(self, method, *args):
        frame = _sys._getframe(2)
        variables = {}
        for name, value in list(frame.f_locals.items())[:40]:
            if not name.startswith('_') and name != 'robot' and isinstance(value, (str, int, float, bool, list, tuple, dict, type(None))):
                variables[name] = repr(value)[:160]
        result = await _bridge.action(method, _json.dumps(args), frame.f_lineno, _json.dumps(variables))
        return _json.loads(result)

    async def move(self, direction):
        return await self._call('move', direction)

    async def collect(self):
        return await self._call('collect')

    async def inspect(self):
        return await self._call('inspect')

    async def battery(self):
        return await self._call('battery')

    async def inventory(self):
        return await self._call('inventory')

    async def position(self):
        return await self._call('position')

    async def recharge(self):
        return await self._call('recharge')

    async def deposit(self):
        return await self._call('deposit')

    async def repair(self):
        return await self._call('repair')

robot = Robot()
_line_budget = 0

def _trace(frame, event, arg):
    global _line_budget
    if frame.f_code.co_filename == 'programa.py' and event == 'line':
        _line_budget += 1
        if _line_budget > 15000:
            raise RuntimeError('Limite de 15.000 linhas executadas. Verifique se seu laço tem uma condição de parada.')
    return _trace

_sys.settrace(_trace)
