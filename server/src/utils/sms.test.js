const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MSG91_WIDGET_SEND_ENDPOINT,
  MSG91_WIDGET_VERIFY_ENDPOINT,
  sendViaMsg91Widget,
  verifyViaMsg91Widget,
} = require('./sms');

function configureWidget(t) {
  const previous = {
    widgetId: process.env.MSG91_WIDGET_ID,
    tokenAuth: process.env.MSG91_TOKEN_AUTH,
    fetch: global.fetch,
  };
  process.env.MSG91_WIDGET_ID = 'test-widget';
  process.env.MSG91_TOKEN_AUTH = 'test-token-auth';
  t.after(() => {
    if (previous.widgetId === undefined) delete process.env.MSG91_WIDGET_ID;
    else process.env.MSG91_WIDGET_ID = previous.widgetId;
    if (previous.tokenAuth === undefined) delete process.env.MSG91_TOKEN_AUTH;
    else process.env.MSG91_TOKEN_AUTH = previous.tokenAuth;
    global.fetch = previous.fetch;
  });
}

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(data),
  };
}

test('Widget send uses the configured Widget and returns its request ID', async (t) => {
  configureWidget(t);
  global.fetch = async (url, options) => {
    assert.equal(url, MSG91_WIDGET_SEND_ENDPOINT);
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), {
      widgetId: 'test-widget',
      tokenAuth: 'test-token-auth',
      identifier: '919876543210',
    });
    return response({ type: 'success', message: 'request-id' });
  };

  assert.equal(await sendViaMsg91Widget('+919876543210'), 'request-id');
});

test('Widget send surfaces provider rejection instead of falling back to demo OTP', async (t) => {
  configureWidget(t);
  global.fetch = async () => response({ type: 'error', message: 'Widget not active' });

  await assert.rejects(sendViaMsg91Widget('+919876543210'), /Widget not active/);
});

test('Widget send rejects invisible verification instead of creating an unusable challenge', async (t) => {
  configureWidget(t);
  global.fetch = async () => response({ type: 'success', 'access-token': 'invisible-token' });

  await assert.rejects(sendViaMsg91Widget('+919876543210'), /Disable invisible OTP/);
});

test('Widget verification accepts provider success and rejects an incorrect code', async (t) => {
  configureWidget(t);
  const results = [
    response({ type: 'success', 'access-token': 'verified-token' }),
    response({ type: 'error', message: 'OTP does not match' }),
  ];
  const expectedCodes = ['123456', '000000'];
  global.fetch = async (url, options) => {
    assert.equal(url, MSG91_WIDGET_VERIFY_ENDPOINT);
    assert.deepEqual(JSON.parse(options.body), {
      widgetId: 'test-widget',
      tokenAuth: 'test-token-auth',
      reqId: 'request-id',
      otp: expectedCodes.shift(),
    });
    return results.shift();
  };

  assert.equal(await verifyViaMsg91Widget('request-id', '123456'), true);
  assert.equal(await verifyViaMsg91Widget('request-id', '000000'), false);
});
