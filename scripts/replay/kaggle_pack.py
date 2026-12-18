"""Build a self-contained Kaggle CPU job from an explicit allowlist of sources."""
import argparse
import base64
import io
import json
import re
import subprocess
import zipfile
from pathlib import Path

BASE=Path(__file__).resolve().parent

def build(folder, games, user, slug):
    if not games or not re.fullmatch("[a-z0-9-]+",slug):raise ValueError("Check queue and slug")
    folder.mkdir(parents=True,exist_ok=True)
    buf=io.BytesIO()
    parser=BASE.parents[1]/"src/lib/pba/scoreboard-parse.ts"
    js=subprocess.check_output(["node","-e","const m=require('node:module');if(typeof m.stripTypeScriptTypes!=='function'){console.error('kaggle_pack requires Node >=22.13.0 for stripTypeScriptTypes');process.exit(1)}process.stdout.write(m.stripTypeScriptTypes(require('fs').readFileSync(process.argv[1],'utf8')))",str(parser)])
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        for f in ['scan.py','views.py','run.py','overlay.py','retrieve.py','worker.py','export.py','analyze.py','tv0.png','tv1.png','multi0.png','multi1.png','viewer.html']:
            z.write(BASE/f,f)
        z.writestr('score.mjs',js)
        z.writestr('scorecard.mjs',(BASE/'scorecard.mjs').read_text().replace('../../src/lib/pba/scoreboard-parse.ts','./score.mjs'))
        z.writestr('queue.json',json.dumps(games))
    entry=(BASE/'kaggle_entry.py').read_text().replace('BUNDLE_DATA',base64.b64encode(buf.getvalue()).decode())
    (folder/'main.py').write_text(entry,encoding='utf8')
    title=' '.join(w.upper() if w in ['pbavn','cpu'] else w.title() for w in slug.split('-'))
    config={'id':user+'/'+slug,'title':title,'code_file':'main.py','language':'python','kernel_type':'script',
            'is_private':True,'enable_gpu':False,'enable_tpu':False,'enable_internet':True,
            'dataset_sources':[],'competition_sources':[],'kernel_sources':[],'model_sources':[]}
    (folder/'kernel-metadata.json').write_text(json.dumps(config))

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("queue",type=Path)
    cli.add_argument("target",type=Path)
    cli.add_argument("user")
    cli.add_argument("slug")
    cli.add_argument("codes",nargs="+")
    args=cli.parse_args()
    by_id={g["code"]:g for g in json.loads(args.queue.read_text(encoding="utf8")) if g["status"] in ("indexed","shootout")}
    build(args.target,[by_id[c] for c in args.codes],args.user,args.slug)
