import forge from 'node-forge';
import { base64ToU8 } from './plist.ts';

function strToU8(bin: string): Uint8Array {
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

function u8ToStr(u8: Uint8Array): string {
  let out = '';
  for (let i = 0; i < u8.length; i++) out += String.fromCharCode(u8[i]);
  return out;
}

/**
 * Verifies Apple's `Mdm-Signature` detached CMS/PKCS#7 header against our private MDM CA.
 * Uses node-forge for ASN.1/DER parsing and native WebCrypto (`crypto.subtle`) for RSA/SHA
 * verification so it completes in ~1-3ms well inside Cloudflare Workers Free CPU limits.
 */
export async function verifyMdmSignature(
  caCertPem: string | undefined,
  headers: Headers,
  rawBody: Uint8Array,
): Promise<void> {
  if (!caCertPem || !caCertPem.includes('BEGIN CERTIFICATE')) {
    return;
  }
  const sigB64 = headers.get('mdm-signature');
  if (!sigB64) {
    throw new Error('missing Mdm-Signature header');
  }
  const sigBytes = base64ToU8(sigB64.trim());
  const caCert = forge.pki.certificateFromPem(caCertPem);
  const caSpki = strToU8(forge.asn1.toDer(forge.pki.publicKeyToAsn1(caCert.publicKey)).getBytes());

  const asn1 = forge.asn1.fromDer(forge.util.createBuffer(u8ToStr(sigBytes)));
  const p7 = forge.pkcs7.messageFromAsn1(asn1) as unknown as {
    certificates?: forge.pki.Certificate[];
    rawCapture?: {
      digestAlgorithm?: string;
      authenticatedAttributes?: forge.asn1.Asn1[];
      signature?: string;
    };
  };

  if (!p7.certificates || p7.certificates.length === 0) {
    throw new Error('no signer certificates in Mdm-Signature');
  }

  const now = new Date();
  let verifiedCert: forge.pki.Certificate | null = null;
  for (const cert of p7.certificates) {
    if (now < cert.validity.notBefore || now > cert.validity.notAfter) continue;
    const certAsn1 = forge.pki.certificateToAsn1(cert);
    const seq = certAsn1.value as forge.asn1.Asn1[];
    const tbsDer = strToU8(forge.asn1.toDer(seq[0]).getBytes());
    const sigBits = seq[2].value as string;
    const sigRaw = strToU8(sigBits.slice(1)); // drop unused-bits prefix byte
    const algOid = cert.siginfo.algorithmOid;
    const certHash =
      algOid === forge.pki.oids.sha256WithRSAEncryption
        ? 'SHA-256'
        : algOid === forge.pki.oids.sha384WithRSAEncryption
          ? 'SHA-384'
          : algOid === forge.pki.oids.sha512WithRSAEncryption
            ? 'SHA-512'
            : algOid === forge.pki.oids.sha1WithRSAEncryption
              ? 'SHA-1'
              : 'SHA-256';
    const caKey = await crypto.subtle.importKey(
      'spki',
      caSpki,
      { name: 'RSASSA-PKCS1-v1_5', hash: certHash },
      false,
      ['verify'],
    );
    if (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', caKey, sigRaw, tbsDer)) {
      verifiedCert = cert;
      break;
    }
  }

  if (!verifiedCert) {
    throw new Error('signer certificate not signed by private MDM CA');
  }

  const raw = p7.rawCapture;
  if (!raw || !raw.digestAlgorithm || !raw.signature) {
    throw new Error('malformed CMS SignedData capture');
  }

  const mdAlgOid = forge.asn1.derToOid(raw.digestAlgorithm);
  const hashName =
    mdAlgOid === forge.pki.oids.sha256
      ? 'SHA-256'
      : mdAlgOid === forge.pki.oids.sha1
        ? 'SHA-1'
        : mdAlgOid === forge.pki.oids.sha384
          ? 'SHA-384'
          : mdAlgOid === forge.pki.oids.sha512
            ? 'SHA-512'
            : null;
  if (!hashName) {
    throw new Error(`unsupported CMS digest OID ${mdAlgOid}`);
  }

  const leafSpki = strToU8(forge.asn1.toDer(forge.pki.publicKeyToAsn1(verifiedCert.publicKey)).getBytes());
  const leafKey = await crypto.subtle.importKey(
    'spki',
    leafSpki,
    { name: 'RSASSA-PKCS1-v1_5', hash: hashName },
    false,
    ['verify'],
  );

  if (raw.authenticatedAttributes && raw.authenticatedAttributes.length > 0) {
    let attrDigest: Uint8Array | null = null;
    for (const attr of raw.authenticatedAttributes) {
      const vals = attr.value as forge.asn1.Asn1[];
      const oid = forge.asn1.derToOid(vals[0].value as string);
      if (oid === forge.pki.oids.messageDigest) {
        const setVals = vals[1].value as forge.asn1.Asn1[];
        attrDigest = strToU8(setVals[0].value as string);
      }
    }
    if (!attrDigest) {
      throw new Error('CMS missing messageDigest attribute');
    }
    const bodyHash = new Uint8Array(await crypto.subtle.digest(hashName, rawBody));
    if (bodyHash.length !== attrDigest.length || bodyHash.some((b, i) => b !== attrDigest![i])) {
      throw new Error('CMS body digest mismatch');
    }
    const attrsSet = forge.asn1.create(
      forge.asn1.Class.UNIVERSAL,
      forge.asn1.Type.SET,
      true,
      raw.authenticatedAttributes,
    );
    const attrsDer = strToU8(forge.asn1.toDer(attrsSet).getBytes());
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', leafKey, strToU8(raw.signature), attrsDer);
    if (!ok) {
      throw new Error('CMS authenticatedAttributes signature invalid');
    }
  } else {
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', leafKey, strToU8(raw.signature), rawBody);
    if (!ok) {
      throw new Error('CMS direct body signature invalid');
    }
  }
}

/**
 * Generates an ephemeral device PKCS#12 (.p12) identity signed by our private MDM CA
 * entirely inside the Cloudflare Worker (no openssl CLI needed).
 */
export async function generateDeviceP12(
  caCertPem: string,
  caKeyPem: string,
  deviceLabel: string,
  p12Password: string,
): Promise<Uint8Array> {
  // Use native WebCrypto to generate an RSA-2048 keypair in ~15ms instead of slow pure-JS prime generation!
  const kp = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;

  const pkcs8Buf = new Uint8Array((await crypto.subtle.exportKey('pkcs8', kp.privateKey)) as ArrayBuffer);
  const spkiBuf = new Uint8Array((await crypto.subtle.exportKey('spki', kp.publicKey)) as ArrayBuffer);

  const privAsn1 = forge.asn1.fromDer(forge.util.createBuffer(u8ToStr(pkcs8Buf)));
  const privKey = forge.pki.privateKeyFromAsn1(privAsn1);
  const pubAsn1 = forge.asn1.fromDer(forge.util.createBuffer(u8ToStr(spkiBuf)));
  const pubKey = forge.pki.publicKeyFromAsn1(pubAsn1);

  const caCert = forge.pki.certificateFromPem(caCertPem);
  const caKey = forge.pki.privateKeyFromPem(caKeyPem);

  const cert = forge.pki.createCertificate();
  cert.publicKey = pubKey;
  const serialBytes = new Uint8Array(12);
  crypto.getRandomValues(serialBytes);
  serialBytes[0] &= 0x7f;
  cert.serialNumber = Array.from(serialBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 3600_000);
  cert.validity.notAfter = new Date(now.getTime() + 10 * 365 * 86400_000);
  cert.setSubject([{ name: 'commonName', value: `Focus Fortress Device ${deviceLabel}` }]);
  cert.setIssuer(caCert.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
    { name: 'extKeyUsage', clientAuth: true },
  ]);
  cert.sign(caKey, forge.md.sha256.create());

  // Use legacy 3DES PBE so Apple iOS/macOS mobileconfig importer always accepts the .p12 cleanly
  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(privKey, [cert, caCert], p12Password, {
    algorithm: '3des',
    friendlyName: `Focus Fortress (${deviceLabel})`,
  });
  return strToU8(forge.asn1.toDer(p12Asn1).getBytes());
}

export async function sha256Hex(input: string, len = 16): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, len);
}
