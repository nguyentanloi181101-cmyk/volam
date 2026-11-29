import rewards from '../../functions/rewards.js';

const encoder = new TextEncoder();
const oauthUrl = 'https://oauth2.googleapis.com/token';
let cachedToken;

class GiftError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function accessToken(env) {
  if (cachedToken?.email === env.FIRESTORE_CLIENT_EMAIL && cachedToken.expires > Date.now()) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: env.FIRESTORE_CLIENT_EMAIL,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: oauthUrl,
    iat: now,
    exp: now + 3600
  };
  const part = value => base64url(encoder.encode(JSON.stringify(value)));
  const unsigned = part({ alg: 'RS256', typ: 'JWT' }) + '.' + part(claims);
  const pem = env.FIRESTORE_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned));
  const response = await fetch(oauthUrl, { method: 'POST', body: new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: unsigned + '.' + base64url(new Uint8Array(signature))
  }) });
  if (!response.ok) throw new Error('Firestore service authentication failed');
  const token = await response.json();
  cachedToken = { email: env.FIRESTORE_CLIENT_EMAIL, value: token.access_token, expires: Date.now() + (token.expires_in - 60) * 1000 };
  return cachedToken.value;
}

async function authenticate(request, env) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([\w.-]{1,8192})$/)?.[1];
  if (!token) throw new GiftError(401, 'login_required');
  const url = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(env.FIREBASE_WEB_API_KEY);
  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token })
  });
  if (response.status === 400 || response.status === 401) throw new GiftError(401, 'login_required');
  if (!response.ok) throw new Error('Firebase account lookup failed');
  const user = (await response.json()).users?.[0];
  if (!user || user.disabled || !/^[\w-]{1,128}$/.test(user.localId)) throw new GiftError(401, 'login_required');
  // The lookup verifies the token; also require the exact project's audience and issuer.
  let claims;
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    claims = JSON.parse(atob(encoded));
  } catch {
    throw new GiftError(401, 'login_required');
  }
  if (claims.aud !== env.FIREBASE_PROJECT || claims.iss !== 'https://securetoken.google.com/' + env.FIREBASE_PROJECT || claims.sub !== user.localId ||
      (user.validSince && claims.auth_time < Number(user.validSince))) throw new GiftError(401, 'login_required');
  return user.localId;
}

function decodeValue(value) {
  if ('integerValue' in value) return Number(value.integerValue);
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields);
  return Object.values(value)[0];
}

function decodeFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
}

function encodeValue(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (Number.isSafeInteger(value)) return { integerValue: String(value) };
  if (typeof value === 'number' && Number.isFinite(value)) return { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (value && typeof value === 'object') return { mapValue: { fields: encodeFields(value) } };
  throw new Error('Unsupported Firestore value');
}

function encodeFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encodeValue(value)]));
}

export async function redeemGift(env, uid, { code, sid, expectedT }, token) {
  const db = 'projects/' + env.FIREBASE_PROJECT + '/databases/(default)/documents';
  const call = async (method, data) => {
    const response = await fetch('https://firestore.googleapis.com/v1/' + db + ':' + method, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
    const body = await response.json();
    if (!response.ok) {
      if (body.error?.status === 'ABORTED' || body.error?.status === 'ALREADY_EXISTS') throw new GiftError(409, 'save_changed');
      throw new Error('Firestore ' + method + ' failed');
    }
    return body;
  };
  const paths = {
    gift: 'gift_codes/' + code, receipt: 'gift_codes/' + code + '/redeemed/' + uid,
    starter: 'gift_starter/' + uid, save: 'saves/' + uid, session: 'sessions/' + uid,
    account: 'account_ctl/' + uid, config: 'game_config/main', operations: 'game_config/operations'
  };
  const full = key => db + '/' + paths[key];
  const { transaction } = await call('beginTransaction', {});
  let committed = false;
  try {
    const rows = await call('batchGet', { documents: Object.keys(paths).map(full), transaction });
    const found = new Map(rows.filter(row => row.found).map(({ found }) => [found.name, found]));
    const get = key => found.has(full(key)) ? decodeFields(found.get(full(key)).fields) : null;
    if (get('operations')?.maintenance === true) throw new GiftError(503, 'maintenance');
    const account = get('account');
    if (account?.locked === true || get('session')?.sid !== sid) throw new GiftError(403, 'session_unavailable');
    if (get('receipt')) return { already: true };
    const gift = get('gift');
    if (!gift) throw new GiftError(404, 'code_missing');
    if (gift.targetUid && gift.targetUid !== uid) throw new GiftError(403, 'wrong_account');
    const now = Date.now(), used = gift.used ?? 0, max = gift.max ?? 0;
    if (gift.enabled !== true || (gift.exp && gift.exp <= now) || !Number.isSafeInteger(used) || used < 0 ||
        used >= Number.MAX_SAFE_INTEGER || !Number.isSafeInteger(max) || max < 0 || (max > 0 && used >= max) ||
        (gift.kind === 'starter' && get('starter'))) throw new GiftError(409, 'code_unavailable');
    const save = get('save');
    if (!save || save.t !== expectedT || save.ep !== (account?.epoch ?? 0)) throw new GiftError(409, 'save_changed');
    let data;
    try {
      const config = get('config')?.json;
      data = rewards.applyRewards(save.data, gift.rewards, typeof config === 'string' ? JSON.parse(config) : {}, now);
    } catch {
      throw new GiftError(409, 'reward_invalid');
    }
    const t = Math.max(now, save.t + 1);
    const update = (key, fields, fieldPaths) => ({
      update: { name: full(key), fields: encodeFields(fields) }, updateMask: { fieldPaths }, currentDocument: { exists: true }
    });
    const receipt = key => ({
      update: { name: full(key), fields: key === 'starter' ? encodeFields({ code }) : {} },
      updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false }
    });
    const writes = [update('gift', { used: used + 1 }, ['used']), receipt('receipt'), update('save', { data, t }, ['data', 't'])];
    if (gift.kind === 'starter') writes.push(receipt('starter'));
    await call('commit', { writes, transaction });
    committed = true;
    return { already: false, save: { ...save, data, t } };
  } finally {
    if (!committed) await call('rollback', { transaction }).catch(() => {});
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = env.GAME_ORIGINS?.split(',').map(value => value.trim()).includes(origin);
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (allowed) headers['Access-Control-Allow-Origin'] = origin;
    const json = (data, status = 200) => Response.json(data, { status, headers });
    if (new URL(request.url).pathname !== '/redeem') return json({ code: 'not_found' }, 404);
    if (!allowed) return json({ code: 'origin_denied' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type'
    } });
    if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405);
    try {
      if (Number(request.headers.get('Content-Length')) > 4096) throw new GiftError(413, 'invalid_code');
      const body = await request.json().catch(() => null);
      if (typeof body?.code !== 'string' || !/^[A-Z0-9_-]{4,32}$/.test(body.code) ||
          typeof body.sid !== 'string' || !body.sid || body.sid.length > 100 ||
          !Number.isSafeInteger(body.expectedT)) throw new GiftError(400, 'invalid_code');
      const uid = await authenticate(request, env);
      const { success } = await env.GIFT_RATE.limit({ key: uid });
      if (!success) throw new GiftError(429, 'too_many_attempts');
      return json(await redeemGift(env, uid, body, await accessToken(env)));
    } catch (error) {
      if (error instanceof GiftError) return json({ code: error.message }, error.status);
      // Do not log credentials, code contents or player data.
      console.error('Gift redemption upstream failure');
      return json({ code: 'unavailable' }, 503);
    }
  }
};
