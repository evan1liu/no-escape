#!/usr/bin/env python3
"""
Pack a Chrome/Brave/Edge extension directory into a valid signed CRX3 (.crx) file
with deterministic RSA-2048 key + output the exact 32-char Chrome Extension ID.

CRX3 wire format (official Chromium spec):
  magic:   b"Cr24" (4 bytes)
  version: uint32_le(3) (4 bytes)
  hdr_len: uint32_le(len(CrxFileHeader protobuf)) (4 bytes)
  header:  CrxFileHeader protobuf bytes
  archive: ZIP bytes

Protobuf schemas:
  message CrxFileHeader {
    repeated AsymmetricKeyProof sha256_with_rsa = 2;
    optional bytes signed_header_data = 10000;
  }
  message AsymmetricKeyProof {
    optional bytes public_key = 1; // SubjectPublicKeyInfo DER
    optional bytes signature = 2;  // RSASSA-PKCS1-v1_5 SHA-256 signature
  }
  message SignedData {
    optional bytes crx_id = 1;     // first 16 bytes of SHA-256(public_key_der)
  }

Signature input:
  b"CRX3 SignedData\x00" + uint32_le(len(signed_header_data)) + signed_header_data + zip_bytes
"""
import argparse
import hashlib
import json
import os
import struct
import subprocess
import sys
import tempfile
import zipfile


def encode_varint(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            break
    return bytes(out)


def encode_pb_bytes(field_num: int, data: bytes) -> bytes:
    tag = (field_num << 3) | 2  # wire type 2 = length-delimited
    return encode_varint(tag) + encode_varint(len(data)) + data


def extension_id_from_crx_id(crx_id_16: bytes) -> str:
    # Chrome maps each hex nibble 0..15 to 'a'..'p'
    alphabet = "abcdefghijklmnop"
    chars = []
    for byte in crx_id_16:
        chars.append(alphabet[(byte >> 4) & 0xF])
        chars.append(alphabet[byte & 0xF])
    return "".join(chars)


def render_manifest(raw: bytes, host: str | None) -> bytes:
    if not host:
        return raw
    clean_host = host.strip().removeprefix("https://").removeprefix("http://").rstrip("/")
    manifest = json.loads(raw.decode("utf-8"))
    manifest["update_url"] = f"https://{clean_host}/ext/updates.xml"
    for cs in manifest.get("content_scripts", []):
        ex = cs.get("exclude_matches", [])
        updated = [
            f"https://{clean_host}/*"
            if isinstance(u, str) and u.startswith("https://") and not u.startswith(("https://localhost/", "https://127.0.0.1/"))
            else u
            for u in ex
        ]
        if f"https://{clean_host}/*" not in updated:
            updated.append(f"https://{clean_host}/*")
        cs["exclude_matches"] = updated
    return (json.dumps(manifest, indent=2) + "\n").encode("utf-8")


def main():
    parser = argparse.ArgumentParser(
        description="Pack an unpacked Chromium extension directory into a signed CRX3 binary."
    )
    parser.add_argument("ext_dir", help="Path to unpacked extension directory")
    parser.add_argument("key_pem", help="Path to RSA-2048 private key PEM (generated if missing)")
    parser.add_argument("out_crx", help="Output .crx file path")
    parser.add_argument(
        "--host",
        default=None,
        help="Your Focus Fortress public hostname (e.g. focus.yourdomain.com) injected into manifest.json in-memory",
    )
    args = parser.parse_args()

    ext_dir, key_pem, out_crx = args.ext_dir, args.key_pem, args.out_crx

    # Generate RSA-2048 key once if missing
    if not os.path.exists(key_pem):
        os.makedirs(os.path.dirname(os.path.abspath(key_pem)), exist_ok=True)
        subprocess.run(
            ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", key_pem],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        os.chmod(key_pem, 0o600)

    # Extract SubjectPublicKeyInfo DER
    pub_der = subprocess.check_output(
        ["openssl", "pkey", "-in", key_pem, "-pubout", "-outform", "DER"],
        stderr=subprocess.DEVNULL,
    )
    crx_id = hashlib.sha256(pub_der).digest()[:16]
    ext_id = extension_id_from_crx_id(crx_id)

    # Build deterministic ZIP archive of extension directory
    with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as ztmp:
        zip_path = ztmp.name
    try:
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for root, dirs, files in os.walk(ext_dir):
                dirs.sort()
                files.sort()
                for f in files:
                    full = os.path.join(root, f)
                    rel = os.path.relpath(full, ext_dir)
                    zi = zipfile.ZipInfo(rel, date_time=(2026, 12, 18, 0, 0, 0))
                    zi.compress_type = zipfile.ZIP_DEFLATED
                    with open(full, "rb") as fp:
                        data = fp.read()
                    if rel == "manifest.json":
                        data = render_manifest(data, args.host)
                    zf.writestr(zi, data)
        with open(zip_path, "rb") as fp:
            zip_bytes = fp.read()
    finally:
        os.unlink(zip_path)

    signed_header_data = encode_pb_bytes(1, crx_id)
    to_sign = b"CRX3 SignedData\x00" + struct.pack("<I", len(signed_header_data)) + signed_header_data + zip_bytes

    with tempfile.NamedTemporaryFile(delete=False) as dtmp:
        dtmp.write(to_sign)
        data_path = dtmp.name
    try:
        sig = subprocess.check_output(
            ["openssl", "dgst", "-sha256", "-sign", key_pem, data_path],
            stderr=subprocess.DEVNULL,
        )
    finally:
        os.unlink(data_path)

    proof = encode_pb_bytes(1, pub_der) + encode_pb_bytes(2, sig)
    header = encode_pb_bytes(2, proof) + encode_pb_bytes(10000, signed_header_data)

    os.makedirs(os.path.dirname(os.path.abspath(out_crx)), exist_ok=True)
    with open(out_crx, "wb") as fp:
        fp.write(b"Cr24")
        fp.write(struct.pack("<I", 3))
        fp.write(struct.pack("<I", len(header)))
        fp.write(header)
        fp.write(zip_bytes)

    print(f"EXT_ID={ext_id}")
    print(f"CRX_BYTES={os.path.getsize(out_crx)}")


if __name__ == "__main__":
    main()
