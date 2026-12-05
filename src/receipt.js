export const SCHEMA = 'xcapital.integrity/1';
export const GUARD_AUDIT_SCHEMA = 'xcapital.integrity/2';

// Receipts contain only JSON primitives; object key order must not affect integrity.
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
}

export async function receiptDigest(payload) {
  const data = new TextEncoder().encode(canonical(payload));
  const bytes = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
}

export async function verifyEnvelope(report) {
  if (!report || ![SCHEMA,GUARD_AUDIT_SCHEMA].includes(report.schema) || !report.market?.address || !Array.isArray(report.checks) || !/^[a-f0-9]{64}$/.test(report.digest)) return false;
  const {digest, ...payload} = report;
  return digest === await receiptDigest(payload);
}
