"""Batch read-only Serena symbol lookups. Run through nav.py."""
import argparse
import os
import asyncio
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

def source(root, path):
    file=(root/path).resolve(strict=True)
    if not file.is_relative_to(root) or not file.is_file():
        raise ValueError("Location is outside the selected project")
    return file.read_text(encoding="utf-8-sig").splitlines()

def choices(names):
    return "Ambiguous symbol. Select an exact name path:\n" + "\n".join(dict.fromkeys(names))

def body(root, result, path):
    if isinstance(result, list) and len(result) > 1:
        raise ValueError(choices(item["name_path"] for item in result))
    if not isinstance(result, list) or len(result)!=1 or 'body' not in result[0]:
        raise ValueError("Missing or ambiguous symbol. Narrow the name path or use find_symbol directly.")
    item=result[0]
    if (root/item["relative_path"]).resolve()!=(root/path).resolve():
        raise ValueError("Unexpected source path")
    a,b=(item['body_location'][k] for k in ('start_line','end_line'))
    text=item['body'].replace('\r\n','\n')
    if text.strip() not in '\n'.join(source(root,path)[a:b+1]):
        raise ValueError("Source and language server disagree. Refresh the project.")
    return f"{path}:{a+1}-{b+1}\n{text}"

def references(root, result):
    if not isinstance(result,dict):
        raise ValueError("Unexpected reference result. Use find_referencing_symbols directly.")
    hits={}
    for path,groups in result.items():
        lines=source(root,path)
        for items in groups.values():
            for item in items:
                snippets=re.findall(r"^[ \t]*>[ \t]*(\d+):(.*)$",item['content_around_reference'],re.M)
                if not snippets:
                    raise ValueError("Unknown snippet format. Inspect the raw result.")
                for pos,text in snippets:
                    i=int(pos)
                    if lines[i].strip()!=text.strip():
                        raise ValueError("Snippet differs from source. Inspect the raw result.")
                    hits[path.replace('\\','/'),i+1]=lines[i].strip()
    return '\n'.join(f"{p}:{n}:{line}" for (p,n),line in sorted(hits.items())) or "(no references returned)"

async def main(a):
    root=a.root.resolve(strict=True)
    if not (root/'.serena/project.yml').is_file():
        raise ValueError("Select an existing Serena project containing .serena/project.yml")
    server=Path(sys.executable).with_name('serena.exe' if os.name=='nt' else 'serena')
    if not server.is_file():
        raise ValueError("Use Serena's isolated interpreter")
    if a.batch:
        if a.file or a.symbol:
            raise ValueError("Use a batch OR a single file and symbol")
        queries=json.loads(a.batch.read_text(encoding='utf-8-sig'))
    else:
        if not a.file or not a.symbol: raise ValueError("Provide file and symbol")
        queries=[[a.file,a.symbol]]
    if not isinstance(queries, list) or not queries or any(
        not isinstance(pair, list) or len(pair) != 2 or
        not all(isinstance(s, str) and s.strip() for s in pair) for pair in queries
    ):
        raise ValueError("Expected a nonempty JSON array of [file, symbol] pairs")
    if a.also:
        queries.extend(a.also)
    for path,name in queries:
        if Path(path).anchor or '..' in Path(path).parts or not name.strip():
            raise ValueError("Use project-relative paths and nonempty names")
        source(root,path)
    settings=(root/'.serena/project.yml').read_text(encoding='utf-8')
    if any(Path(f).suffix in {'.py','.pyi'} for f,_ in queries) and re.search(
        r'(?m)^\s*-\s*["\x27]?python["\x27]?\s*(?:#.*)?$',settings
    ) and 'ls_path:' not in settings and 'pyright_version:' not in settings:
        uvx=os.environ.get("UVX") or shutil.which("uvx")
        if uvx:
            # Match Serena 2.1's provider before the language server handshake.
            subprocess.run([uvx,'-p','3.13','--from','pyright==1.1.403','pyright','--version'],
                           cwd=Path(os.environ['SERENA_HOME']).parent, stdout=subprocess.DEVNULL,
                           check=True,timeout=150)
    p=StdioServerParameters(command=str(server),cwd=str(root),args=[
        "start-mcp-server","--context","codex","--mode","no-memories","--agent-interface","tools",
        "--enable-web-dashboard","false","--open-web-dashboard","false","--enable-gui-log-window","false",
        "--tool-timeout","120","--log-level","ERROR"],
        env={k:os.environ[k] for k in ("PATH","HOME","SERENA_HOME","PYTHONUTF8","UV_CACHE_DIR","UVX",
            "XDG_CACHE_HOME","UV_NATIVE_TLS","UV_SYSTEM_CERTS","SSL_CERT_FILE","SSL_CERT_DIR",
            "HTTPS_PROXY","HTTP_PROXY","NO_PROXY","http_proxy","https_proxy","no_proxy")
            if k in os.environ} | {"DOTNET_CLI_TELEMETRY_OPTOUT":"1"})
    failed=False
    async with stdio_client(p) as (rx,tx), ClientSession(rx,tx) as session:
        await session.initialize()
        async def call(tool,**kwargs):
            res=await session.call_tool(tool,kwargs,read_timeout_seconds=150)
            text='\n'.join(x.text for x in res.content)
            if res.is_error or text.startswith("Error executing tool"):
                paths = re.findall(r'"name_path"\s*:\s*"([^"]+)"', text)
                if len(paths) > 1:
                    raise ValueError(choices(paths))
                raise RuntimeError(text[:300])
            return text
        instructions=await call('initial_instructions')
        sid=re.search(r"Your Serena session id is `([^`]+)`",instructions)
        if not sid:raise ValueError("Unable to initialize this version of Serena")
        await call('activate_project',project=str(root),session=sid.group(1))
        for path,name in queries:
            try:
                heading = f"{path} · {name}" if len(queries) > 1 else name
                parts=[]
                if a.mode in ('body','both'):
                    text=await call('find_symbol',relative_path=path,name_path_pattern=name,include_body=True)
                    parts.append(body(root,json.loads(text),path))
                if a.mode in ('refs','both'):
                    text=await call('find_referencing_symbols',relative_path=path,name_path=name)
                    parts.append(references(root,json.loads(text)))
                print('## '+heading+'\n'+'\n'.join(parts),flush=True)
            except (ValueError,KeyError,TypeError,IndexError,RuntimeError,OSError) as e:
                failed=True
                print(f"## {heading}\nERROR: {e}",flush=True)
    return int(failed)

if __name__=='__main__':
    for stream in (sys.stdout,sys.stderr):
        stream.reconfigure(encoding="utf-8",errors="replace")
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('mode',choices=['body','refs','both'])
    parser.add_argument('file',nargs='?')
    parser.add_argument('symbol',nargs='?')
    parser.add_argument('--also', nargs=2, action='append', metavar=('FILE', 'SYMBOL'))
    parser.add_argument('--batch',type=Path,help='JSON array of [relative_path, name_path] pairs')
    try: sys.exit(asyncio.run(main(parser.parse_args())))
    except (ValueError, OSError, subprocess.SubprocessError) as e:sys.exit(str(e))
