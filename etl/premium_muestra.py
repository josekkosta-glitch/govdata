"""Muestras premium cifradas (maquetas para vender el plan).

Uso: MUESTRA_CLAVE='...' python3 etl/premium_muestra.py Tena:25797 Villavicencio:50001

Cada muestra es el paquete de data/premium/<dane>.json comprimido (gzip) y cifrado con
AES-256-GCM. La llave sale de PBKDF2-SHA256 sobre "usuario|clave", así que sin el usuario
y la clave correctos el archivo no se puede leer. La clave nunca se guarda en el repositorio.
El nombre del archivo es un hash del usuario, para no listar qué alcaldías tienen muestra.
"""
import base64, gzip, hashlib, json, os, sys
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

IT = 600_000
RAIZ = Path(__file__).resolve().parent.parent
OUT = RAIZ / "site" / "premium-muestra"
b64 = lambda b: base64.b64encode(b).decode()

def nombre(usuario): return hashlib.sha256(("govdata-muestra|" + usuario).encode()).hexdigest()[:20]

def main():
    clave = os.environ.get("MUESTRA_CLAVE")
    if not clave: sys.exit("Falta la variable MUESTRA_CLAVE")
    OUT.mkdir(parents=True, exist_ok=True)
    for arg in sys.argv[1:]:
        usuario, dane = arg.split(":")
        P = json.loads((RAIZ / "data" / "premium" / f"{dane}.json").read_text(encoding="utf-8"))
        for c in P.get("contratos", []):
            if c.get("objeto") and len(c["objeto"]) > 220: c["objeto"] = c["objeto"][:217] + "..."
        P["muestra"] = True
        raw = gzip.compress(json.dumps(P, ensure_ascii=False, separators=(",", ":")).encode(), 9)
        sal, iv = os.urandom(16), os.urandom(12)
        llave = PBKDF2HMAC(hashes.SHA256(), 32, sal, IT).derive(f"{usuario}|{clave}".encode())
        ct = AESGCM(llave).encrypt(iv, raw, None)
        f = OUT / f"{nombre(usuario)}.json"
        f.write_text(json.dumps({"v": 1, "it": IT, "s": b64(sal), "iv": b64(iv), "d": b64(ct)}), encoding="utf-8")
        print(usuario, dane, f.name, f"{f.stat().st_size/1e6:.2f} MB")

if __name__ == "__main__": main()
