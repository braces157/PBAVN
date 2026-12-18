"""Kaggle entry point. Only compact replay exports and a report persist."""
import base64
import io
import json
import multiprocessing
import os
import subprocess
import sys
import tempfile
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["OMP_NUM_THREADS"]="1"
subprocess.run([sys.executable,"-m","pip","install","-q","av","yt-dlp","--retries","2"],timeout=150,check=True)
out=Path("/kaggle/working")
start=time.monotonic()
with tempfile.TemporaryDirectory() as scratch:
    code=Path(scratch)
    with zipfile.ZipFile(io.BytesIO(base64.b64decode("BUNDLE_DATA"))) as files:
        files.extractall(code)
    sys.path.insert(0,str(code))
    from export import export
    from run import process, write
    queue=json.loads((code/"queue.json").read_text())
    report={g["code"]:{"state":"pending"} for g in queue}
    with ProcessPoolExecutor(4, mp_context=multiprocessing.get_context("fork")) as pool:
        for game in queue:
            if time.monotonic()-start>10.8*3600:break
            match=game['code']
            timer=time.monotonic()
            print("Starting",match,flush=True)
            try:
                with tempfile.TemporaryDirectory(dir=code) as tmp:
                    result=process(game,Path(tmp),pool,True)
                    metrics=export(result,out)
                    report[match]={"state":"done" if metrics["complete"] else "review","seconds":round(time.monotonic()-timer),**metrics}
            except Exception as err:  # noqa: BLE001 - preserve per-match failures in the report
                print("Failed",match,type(err).__name__,str(err).split("https://")[0][:160],flush=True)
                report[match]={"state":"error","error":type(err).__name__}
            print(match, report[match],flush=True)
            write(out/"report.json",json.dumps(report,indent=2))
