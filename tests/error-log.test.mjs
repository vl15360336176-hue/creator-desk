import test from 'node:test';
import assert from 'node:assert/strict';
import { operationalErrorEntry, logOperationalError } from '../lib/error-log.mjs';
import { operateScreening } from '../lib/screening/service.mjs';
import { handleMailRequest } from '../lib/mail-http.mjs';
import { handleIntegrationRequest } from '../lib/integrations/http.mjs';
import { TEST_MASTER_KEY } from './helpers/integrations.mjs';

test('credential writes log the operation without the request, upstream data or nested error details', async t => {
  const secret = 'demo-credential-log-sentinel';
  const req = new Request('https://desk.example/api/integrations/youtube', {
    method:'PUT', headers:{origin:'https://desk.example','content-type':'application/json',Cookie:secret},
    body:JSON.stringify({apiKey:secret,expectedVersion:0}),
  });
  const log = t.mock.method(console, 'error', () => {});
  const db = {prepare() {
    throw Object.assign(new Error('failure ' + secret, { cause: new Error(secret) }), {
      url:'https://example.test/?key=' + secret, headers:{Authorization:secret,'x-goog-api-key':secret}, body:secret
    });
  }};
  const res = await handleIntegrationRequest(req, {provider:'youtube',operation:'save'},
    {actor:{id:'owner',role:'member'},masterKey:TEST_MASTER_KEY,db});
  assert.equal(res.status,500);
  assert.ok(!(await res.text()).includes(secret));
  assert.deepEqual(log.mock.calls.map(c=>c.arguments), [
    ['Operational error',{scope:'integrations_http',operation:'save',status:500,errorName:'Error'}]
  ]);
});

test('operationalErrorEntry enforces strict enums and blocks API-key-shaped strings in every field', () => {
  const err = new TypeError('secret-token-xyz private email body with spaces');
  err.code = 'SQLITE_BUSY';
  const entry = operationalErrorEntry(
    {
      scope: 'screening',
      action: 'advance',
      stage: 'discover:search',
      requestId: '11111111-2222-4333-8444-555555555555',
      status: 500,
    },
    err,
  );
  assert.deepEqual(entry, {
    scope: 'screening',
    action: 'advance',
    stage: 'discover:search',
    requestId: '11111111-2222-4333-8444-555555555555',
    status: 500,
    errorName: 'TypeError',
    errorCode: 'SQLITE_BUSY',
  });

  // API-key-shaped strings (sk-...) or arbitrary tokens must NEVER pass into any field.
  const secretErr = new Error('sk-secret-body');
  secretErr.name = 'sk-error-name-leak';
  secretErr.code = 'sk-code-leak';
  const sanitized = operationalErrorEntry(
    {
      scope: 'sk-scope-leak',
      action: 'sk-action-leak',
      operation: 'sk-op-leak',
      stage: 'sk-stage-leak',
      requestId: 'sk-request-id-leak',
      errorCode: 'sk-explicit-code',
      status: 500,
    },
    secretErr,
  );
  assert.deepEqual(sanitized, { scope: 'unknown', status: 500, errorName: 'UnknownError' });
  assert.ok(!JSON.stringify(sanitized).includes('sk-'));
});

test('logOperationalError swallows logger failures without masking primary errors', () => {
  assert.doesNotThrow(() =>
    logOperationalError({ scope: 'crm_http' }, new Error('boom'), () => {
      throw new Error('logger broken');
    }),
  );
});

test('operateScreening logs controlled metadata when unexpected non-ScreeningError fails without leaking client request_id', async () => {
  const logged = [];
  const origError = console.error;
  console.error = (...args) => logged.push(args);
  try {
    const brokenDb = {
      prepare() {
        return {
          bind() {
            return {
              async first() {
                throw new RangeError('db-secret-credential raw sql text');
              },
            };
          },
        };
      },
    };
    await assert.rejects(
      () =>
        operateScreening({
          db: brokenDb,
          actor: { id: 'actor-1' },
          action: 'screening.create',
          input: { request_id: 'sk-client-supplied-secret' },
        }),
      err => err.code === 'SCREENING_FAILED' && err.status === 500,
    );
  } finally {
    console.error = origError;
  }
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], 'Operational error');
  assert.deepEqual(logged[0][1], {
    scope: 'screening',
    action: 'create',
    status: 500,
    errorName: 'RangeError',
    errorCode: 'SCREENING_FAILED',
  });
  assert.ok(!JSON.stringify(logged).includes('db-secret-credential'));
  assert.ok(!JSON.stringify(logged).includes('sk-client-supplied-secret'));
});

test('handleMailRequest logs controlled metadata using only trusted CF-Ray and rejects arbitrary x-request-id', async () => {
  const logged = [];
  const origError = console.error;
  console.error = (...args) => logged.push(args);
  try {
    const brokenDb = {
      prepare() {
        return {
          bind() {
            return {
              async first() {
                throw new Error('gmail-oauth-secret-leak');
              },
            };
          },
        };
      },
    };
    const req = new Request('https://desk.example/api/mail/status', {
      headers: { 'cf-ray': '8f1234567890abcd-LAX', 'x-request-id': 'sk-client-header' },
    });
    const res = await handleMailRequest(req, 'status', {
      db: brokenDb,
      actor: { id: 'm1', role: 'member' },
      config: { ready: true, missing: [], redirectUri: 'https://desk.example/api/mail/callback' },
    });
    assert.equal(res.status, 500);
  } finally {
    console.error = origError;
  }
  assert.equal(logged.length, 1);
  assert.deepEqual(logged[0][1], {
    scope: 'mail_http',
    operation: 'status',
    requestId: '8f1234567890abcd-LAX',
    status: 500,
    errorName: 'Error',
  });
  assert.ok(!JSON.stringify(logged).includes('gmail-oauth-secret-leak'));
  assert.ok(!JSON.stringify(logged).includes('sk-client-header'));
});
