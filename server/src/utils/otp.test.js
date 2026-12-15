const test = require('node:test');
const assert = require('node:assert/strict');
const Otp = require('../models/Otp');
const { issueOtp } = require('./otp');

const ENV_KEYS = [
  'SMS_MODE',
  'SMS_DEFAULT_COUNTRY',
  'OTP_TTL_MINUTES',
  'MSG91_WIDGET_ID',
  'MSG91_TOKEN_AUTH',
  'MSG91_AUTHKEY',
  'MSG91_FLOW_ID',
  'MSG91_SENDER_ID',
  'MSG91_VAR_CODE',
];

function configure(t, mode) {
  const previousEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  const previousFetch = global.fetch;
  const previousMethods = {
    deleteMany: Otp.deleteMany,
    create: Otp.create,
    hashCode: Otp.hashCode,
  };
  const records = [];
  let deletedChallenges = 0;

  process.env.SMS_MODE = mode;
  process.env.SMS_DEFAULT_COUNTRY = '+91';
  process.env.OTP_TTL_MINUTES = '5';
  process.env.MSG91_WIDGET_ID = 'widget-id';
  process.env.MSG91_TOKEN_AUTH = 'widget-token';
  process.env.MSG91_AUTHKEY = 'flow-auth';
  process.env.MSG91_FLOW_ID = 'flow-id';
  process.env.MSG91_SENDER_ID = 'APOLLO';
  process.env.MSG91_VAR_CODE = 'VAR1';

  Otp.deleteMany = async () => { deletedChallenges += 1; };
  Otp.create = async (record) => {
    records.push(record);
    return { ...record, _id: { toString: () => 'challenge-id' } };
  };
  Otp.hashCode = async (code) => `hashed:${code}`;

  t.after(() => {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    global.fetch = previousFetch;
    Object.assign(Otp, previousMethods);
  });

  return {
    records,
    get deletedChallenges() { return deletedChallenges; },
  };
}

function providerResponse(data) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(data),
  };
}

test('Widget OTP response contains no code and stores a phone-only challenge', async (t) => {
  const state = configure(t, 'msg91-widget');
  global.fetch = async (url, options) => {
    assert.match(url, /sendOtpMobile$/);
    assert.equal(JSON.parse(options.body).identifier, '919876543210');
    return providerResponse({ type: 'success', message: 'request-id' });
  };

  const result = await issueOtp({ _id: 'user-id', phone: '+919876543210' }, 'registration');

  assert.deepEqual(result, {
    challengeId: 'challenge-id',
    expiresInMinutes: 5,
    delivery: 'sms',
    destination: '***3210',
    provider: 'msg91-widget',
  });
  assert.equal(state.records[0].phone, '+919876543210');
  assert.equal(state.records[0].reqId, 'request-id');
  assert.equal(state.deletedChallenges, 1);
});

test('MSG91 Flow OTP is sent by phone and only its hash is stored', async (t) => {
  const state = configure(t, 'msg91');
  let sentCode;
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.recipients[0].mobiles, '919876543210');
    sentCode = body.recipients[0].VAR1;
    return providerResponse({ type: 'success', message: 'accepted' });
  };

  const result = await issueOtp({ _id: 'user-id', phone: '+919876543210' }, 'login');

  assert.equal(result.delivery, 'sms');
  assert.equal(result.provider, 'msg91');
  assert.equal(Object.hasOwn(result, 'code'), false);
  assert.equal(state.records[0].codeHash, `hashed:${sentCode}`);
  assert.equal(state.records[0].phone, '+919876543210');
});

test('OTP issuance fails without a phone instead of falling back to email', async (t) => {
  const state = configure(t, 'msg91-widget');
  let requests = 0;
  global.fetch = async () => { requests += 1; };

  await assert.rejects(
    issueOtp({ _id: 'user-id', email: 'user@example.test' }),
    { code: 'PHONE_REQUIRED' }
  );
  assert.equal(requests, 0);
  assert.equal(state.deletedChallenges, 0);
});
