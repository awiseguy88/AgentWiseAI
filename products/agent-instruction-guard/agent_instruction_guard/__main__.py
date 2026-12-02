"""Console entry point shim for agent-instruction-guard.

Requires Node.js (>=20) at runtime. Delegates all arguments to
`node src/cli.js` (or /app/src/cli.js when running inside the Docker image).

The CLI is located by, in order:
  1. $AGENT_INSTRUCTION_GUARD_CLI (explicit path to cli.js)
  2. ./src/cli.js relative to the current working directory
  3. /app/src/cli.js (Docker image default)
  4. <repo-root>/src/cli.js where <repo-root> is the parent of this package
"""

import os
import shutil
import subprocess
import sys


def _find_cli():
    env = os.environ.get("AGENT_INSTRUCTION_GUARD_CLI")
    if env and os.path.isfile(env):
        return env
    candidates = [
        os.path.join(os.getcwd(), "src", "cli.js"),
        "/app/src/cli.js",
        os.path.join(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            "src",
            "cli.js",
        ),
    ]
    for candidate in candidates:
        if os.path.isfile(candidate):
            return candidate
    return None


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)

    node = shutil.which("node")
    if node is None:
        sys.stderr.write(
            "agent-instruction-guard: Node.js (>=20) is required at runtime "
            "but was not found on PATH. Install Node.js and retry.\n"
        )
        return 127

    cli = _find_cli()
    if cli is None:
        sys.stderr.write(
            "agent-instruction-guard: could not locate src/cli.js. Set "
            "AGENT_INSTRUCTION_GUARD_CLI to the path or run from the repo root.\n"
        )
        return 1

    return subprocess.call([node, cli, *argv])


if __name__ == "__main__":
    raise SystemExit(main())