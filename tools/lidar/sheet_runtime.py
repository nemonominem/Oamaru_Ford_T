"""Load check_sheet.py definitions without executing its command-line interface."""
import ast
import sys


def load_check_sheet_renderer(repo):
    source_path = repo / 'tools/measure/check_sheet.py'
    if str(source_path.parent) not in sys.path:
        sys.path.insert(0, str(source_path.parent))
    tree = ast.parse(source_path.read_text(), filename=str(source_path))
    prefix_body = []
    for node in tree.body:
        is_cli = (isinstance(node, ast.Assign)
                  and any(isinstance(target, ast.Name) and target.id == 'ask' for target in node.targets)
                  and isinstance(node.value, ast.Call)
                  and isinstance(node.value.func, ast.Attribute)
                  and node.value.func.attr == 'ArgumentParser')
        if is_cli:
            break
        prefix_body.append(node)
    else:
        raise RuntimeError(f'check_sheet.py CLI boundary not found: {source_path}')
    module = ast.fix_missing_locations(ast.Module(body=prefix_body, type_ignores=[]))
    namespace = {'__name__': 'check_sheet_renderer'}
    exec(compile(module, str(source_path), 'exec'), namespace)
    return namespace
