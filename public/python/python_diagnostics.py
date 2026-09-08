"""Capture CPython's unawaited-coroutine warnings without retaining the coroutine."""
import sys as _sys
import warnings as _warnings
import cidade_bridge as _bridge

_context = None
_previous_warning = None
_previous_depth = 0


def _show_warning(warning):
    if (issubclass(warning.category, RuntimeWarning)
            and "was never awaited" in str(warning.message)
            and getattr(warning.source, "cr_origin", None)):
        line = next((line for filename, line, _ in warning.source.cr_origin
                     if filename == "programa.py"), 0)
        if not line and warning.filename == "programa.py":
            line = warning.lineno
        message = _warnings.formatwarning(warning.message, warning.category,
                                          warning.filename, warning.lineno, warning.line)
        _bridge.unawaited(message.rstrip(), line)
    else:
        _previous_warning(warning)


def start_diagnostics():
    global _context, _previous_warning, _previous_depth
    _previous_depth = _sys.get_coroutine_origin_tracking_depth()
    _context = _warnings.catch_warnings()
    _context.__enter__()
    _warnings.filterwarnings("always", r"coroutine .* was never awaited", RuntimeWarning)
    # CPython's structured hook retains the native creation location in source.
    # catch_warnings restores this hook and the filter when the attempt ends.
    _previous_warning = _warnings._showwarnmsg_impl
    _warnings._showwarnmsg_impl = _show_warning
    _sys.set_coroutine_origin_tracking_depth(1)


def stop_diagnostics():
    global _context, _previous_warning
    try:
        if _context is not None:
            _context.__exit__(None, None, None)
    finally:
        _sys.set_coroutine_origin_tracking_depth(_previous_depth)
        _context = None
        _previous_warning = None
