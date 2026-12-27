"""pack.py film.mp4 out.kmov payload [--index]: the film's bytes, then a box of KROMA's own."""
import os, struct, sys
film, out, payload = sys.argv[1:4]
index = "--index" in sys.argv
KIND = bytes.fromhex("6b726f6d612d66696c6d2d626f782d31")
import subprocess
subprocess.run(["cp", "-c", film, out], check=True)
size = os.path.getsize(film)
tail = b""
with open(film, "rb") as f:
    f.seek(size - 16)
    length, name, _, mfra = struct.unpack(">I4sII", f.read(16))
    if name == b"mfro":
        f.seek(size - mfra)
        tail = f.read(mfra)
print("mfra", len(tail))
data = open(payload, "rb").read()
with open(out, "ab") as f:
    f.write(struct.pack(">I4s", 24 + len(data), b"uuid") + KIND + data)
    if index:
        f.write(tail)
