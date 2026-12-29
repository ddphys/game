"""On-demand local code navigation. Usage: python3 .agents/nav.py -h"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

PACKAGES = {
    "serena": ["serena-agent==2.1.0"],
    "graphify": ["graphifyy==0.9.137"],
    "uv": ["uv==0.9.18"],
}
ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache").resolve() / "repo-navigation"
WIN = os.name == "nt"


def run(*args, **kw):
    return subprocess.run(args, check=True, **kw)


def installed(tool):
    package, version = PACKAGES[tool][0].split("==")
    candidates = []
    if WIN and os.environ.get("LOCALAPPDATA"):
        base = Path(os.environ["LOCALAPPDATA"]) / "CodexTools"
        candidates.append(base / tool.title() / "Scripts" / (tool + ".exe"))
    path = shutil.which(tool)
    if path:
        candidates.append(Path(path).absolute())
    for command in candidates:
        if not command.is_file() or command.resolve().is_relative_to(ROOT):
            continue
        py = command.resolve().with_name("python.exe" if WIN else "python")
        if not py.is_file():
            continue
        try:
            check = subprocess.run([py, "-I", "-c",
                "from importlib.metadata import version; print(version(" + repr(package) + "))"],
                capture_output=True, text=True, timeout=15)
            if check.returncode == 0 and check.stdout.strip() == version:
                return py, command.resolve()
        except (OSError, subprocess.TimeoutExpired):
            continue


def environment(tool):
    """Separate incompatible dependencies. Never run a partial install."""
    CACHE.mkdir(mode=0o700, parents=True, exist_ok=True)
    existing = installed(tool)
    if existing:
        print("Reusing", existing[1], file=sys.stderr)
        return existing
    packages = PACKAGES[tool]
    version = hashlib.sha256(str((sys.version_info[:2], packages)).encode()).hexdigest()[:12]
    dest = CACHE / (tool + "-" + version)
    bin_dir = dest / ("Scripts" if WIN else "bin")
    python = bin_dir / ("python.exe" if WIN else "python")
    command = bin_dir / (tool + (".exe" if WIN else ""))
    ready = dest / ".ready"
    lock = dest.with_suffix(".lock")
    for _ in range(480):
        if ready.is_file() and command.is_file() and python.is_file():
            return python, command
        try:
            lock.mkdir()
        except FileExistsError:
            time.sleep(1)
            continue
        try:
            if ready.is_file() and command.is_file() and python.is_file():
                return python, command
            print("Installing " + packages[0], file=sys.stderr, flush=True)
            uv = shutil.which("uv")
            if uv and not Path(uv).resolve().is_relative_to(ROOT):
                run(uv, "venv", "--allow-existing", "--python", sys.executable, dest, cwd=CACHE, timeout=90)
                install = [uv, "pip", "install", "--python", python]
            else:
                run(sys.executable, "-I", "-m", "venv", dest, timeout=90)
                install = [python, "-I", "-m", "pip", "--disable-pip-version-check",
                           "install", "--retries", "2", "--timeout", "30"]
            run(*install, "--quiet", *packages, cwd=CACHE, timeout=360)
            run(command, "--help", cwd=CACHE, stdout=subprocess.DEVNULL, timeout=90)
            ready.touch()
            return python, command
        finally:
            lock.rmdir()
    raise RuntimeError("Installation busy. Use direct source checks.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="tool", required=True)
    actions.add_parser("status", help="Show cached tools without installing anything")
    graph = actions.add_parser("graphify", help="Extract a fresh local graph from a source folder")
    graph.add_argument("folder", type=Path)
    symbol = actions.add_parser("serena", help="Read symbol definitions and references")
    symbol.add_argument("folder", type=Path, help="Trusted source root")
    symbol.add_argument("file", help="File relative to source root")
    symbol.add_argument("symbol", help="Qualified name, e.g. Type/method")
    symbol.add_argument("--mode", choices=["body", "refs", "both"], default="both")
    symbol.add_argument("--language", help="Language for an unconfigured project")
    symbol.add_argument("--also", nargs=2, action="append", default=[], metavar=("FILE", "SYMBOL"),
                        help="Look up another symbol in this session")
    args = parser.parse_args()
    if args.tool == "status":
        for name in ("serena", "graphify"):
            found = installed(name)
            print(name, [str(found[1])] if found else [str(f.parent) for f in CACHE.glob(name + "-*/.ready")])
        return
    if not (3, 11, 5) <= sys.version_info[:3] < (3, 15):
        raise RuntimeError("Use Python 3.11.5 through 3.14, preferably 3.12.")
    folder = args.folder.resolve(strict=True)
    if not folder.is_dir() or not folder.is_relative_to(ROOT) or CACHE.is_relative_to(ROOT):
        raise ValueError("Select a source folder in this checkout and a cache outside it.")
    if args.tool == "serena":
        sources = set()
        for file, name in [(args.file, args.symbol), *args.also]:
            source = (folder / file).resolve(strict=True)
            if (Path(file).anchor or ".." in Path(file).parts or not name.strip()
                    or not source.is_file() or not source.is_relative_to(folder)):
                raise ValueError("Use a file relative to the source folder and a nonempty name.")
            sources.add(source)
    python, command = environment(args.tool)
    env = dict(os.environ, PYTHONUTF8="1", PATH=str(command.parent) + os.pathsep + os.environ["PATH"])
    if args.tool == "graphify":
        out = Path(tempfile.mkdtemp(prefix="graph-", dir=CACHE))
        run(command, "extract", folder, "--code-only", "--max-workers", "3",
            "--out", out, cwd=out, env=env, timeout=240)
        graph_path = out / "graphify-out" / "graph.json"
        if not graph_path.is_file():
            raise RuntimeError("Graph missing. Verify directly from source.")
        print(graph_path)
        print(command)
        return
    env["SERENA_HOME"] = str(CACHE / "serena-home")
    needs_python = args.language == "python" or any(f.suffix in {".py", ".pyi"} for f in sources)
    if needs_python and not (env.get("UVX") or shutil.which("uvx", path=env["PATH"])):
        _, uv = environment("uv")
        env["PATH"] = str(uv.parent) + os.pathsep + env["PATH"]
    with tempfile.TemporaryDirectory(prefix="symbols-", dir=CACHE) as scratch:
        project = folder
        if not (folder / ".serena/project.yml").is_file():
            # Confine generated project metadata to a bounded source snapshot.
            project = Path(scratch)
            snapshot(folder, project, sources)
            lang = ["--language", args.language] if args.language else []
            run(command, "project", "create", *lang, project, cwd=project, env=env, timeout=90)
        run(python, "-I", Path(__file__).with_name("lookup.py").resolve(), project, args.mode,
            args.file, args.symbol, *(s for pair in args.also for s in ("--also", *pair)),
            env=env, timeout=360)


def snapshot(folder, dest, sources):
    skip = {".git", ".agents", ".serena", ".venv", "node_modules", "Library", "Temp",
            "vendor", "build", "dist", "obj", "bin", "target", "__pycache__"}
    suffixes = set(".py .pyi .ts .tsx .js .jsx .mjs .cs .csproj .sln .slnx .rs .go "
                   ".java .cpp .hpp .h .c .rb .php .swift .kt .vue .fs".split())
    budget = 64 * 1024 * 1024
    for base, dirs, files in os.walk(folder):
        root = Path(base)
        dirs[:] = [d for d in dirs if d not in skip and not (root / d).is_symlink()
                   and (root / d).resolve().is_relative_to(folder)]
        for name in files:
            f = root / name
            if f.is_symlink() or not f.is_file():
                continue
            if f not in sources and f.suffix not in suffixes and name not in {"tsconfig.json", "go.mod", "Cargo.toml"}:
                continue
            budget -= f.stat().st_size
            if budget < 0:
                raise ValueError("Choose a narrower source folder (64 MiB limit).")
            target = dest / f.relative_to(folder)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(f, target)
    if any(not (dest / source.relative_to(folder)).is_file() for source in sources):
        raise ValueError("Requested source excluded from snapshot.")
    print("Source snapshot only. Verify omitted dependencies and dynamic references.", flush=True)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as exc:
        sys.exit(f"{exc}\nUse source search, compiler checks or tests. Report the gap.")
