const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./ts-loader.cjs');
const { parseAddress, isPrivateIp, request, probe, discover, waitForApproval, DISCOVERY_CONCURRENCY, ApiError } = loadTs('../src/lib/network.ts');

test('only canonical RFC1918 IPv4 hosts can receive a session token', () => {
  for (const host of ['192.168.0.8', '10.25.0.1', '172.16.0.1', '172.31.255.254']) assert.equal(isPrivateIp(host), true, host);
  for (const host of ['8.8.8.8', '127.0.0.1', '172.32.1.1', '192.168.1.256', '010.0.0.1', '10..0.1', '0xA.0.0.1', '10.0.0.1.evil.test', '::1']) assert.equal(isPrivateIp(host), false, host);
  assert.deepEqual(parseAddress('http://192.168.1.8:38471/'), { host: '192.168.1.8', port: 38471 });
  assert.deepEqual(parseAddress('10.0.0.8'), { host: '10.0.0.8', port: 38471 });
  for (const input of ['https://192.168.1.8', '192.168.1.8:80', '192.168.1.8:65536', '192.168.1.8@evil.test', '010.0.0.1']) assert.throws(() => parseAddress(input), ApiError);
});
test('rejects unauthenticated responses and carries bearer credentials in headers', async () => {
  const old = global.fetch;
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, 'http://192.168.1.8:38471/state'); assert.equal(options.headers.Authorization, 'Bearer test-secret');
      assert.equal(options.body, undefined); return { ok: false, status: 401, json: async () => ({ error: '需要配对' }) };
    };
    await assert.rejects(request({ host: '192.168.1.8', port: 38471 }, '/state', { token: 'test-secret' }), e => e.status === 401 && e.message === '需要配对');
    await assert.rejects(request({ host: '8.8.8.8', port: 38471 }, '/state', { token: 'test-secret' }), /局域网/);
  } finally { global.fetch = old; }
});
test('probe refuses unrelated servers and incompatible protocol versions', async () => {
  const old = global.fetch;
  try {
    global.fetch = async () => ({ ok: true, json: async () => ({ service: 'other', protocol: 1 }) });
    await assert.rejects(probe('192.168.1.8'), /不是兼容/);
    global.fetch = async () => ({ ok: true, json: async () => ({ service: 'stickerbaby-lan', protocol: 2 }) });
    await assert.rejects(probe('192.168.1.8'), /不是兼容/);
    global.fetch = async () => ({ ok: true, json: async () => ({ service: 'stickerbaby-lan', protocol: 1, id: 'desktop', name: '测试电脑' }) });
    assert.equal((await probe('192.168.1.8')).name, '测试电脑');
  } finally { global.fetch = old; }
});
test('discovery stays within the phone subnet and limits concurrent probes', async () => {
  const old = global.fetch; let active = 0, max = 0, count = 0; const found = []; let done = 0;
  try {
    global.fetch = async url => {
      assert.match(url, /^http:\/\/192\.168\.7\.\d+:38471\/health$/);
      count++; active++; max = Math.max(max, active);
      await new Promise(resolve => setTimeout(resolve, 1)); active--;
      if (url.includes('.42:')) return { ok: true, json: async () => ({ service: 'stickerbaby-lan', protocol: 1, id: 'pc', name: 'PC' }) };
      throw new Error('closed');
    };
    await discover('192.168.7.3', new AbortController().signal, d => found.push(d), p => { done = p; });
    assert.equal(count, 254); assert.equal(done, 254); assert.ok(max <= DISCOVERY_CONCURRENCY); assert.deepEqual(found.map(d => d.host), ['192.168.7.42']);
    const ctl = new AbortController(); ctl.abort(); count = 0;
    await discover('192.168.7.3', ctl.signal, () => {}, () => {}); assert.equal(count, 0);
  } finally { global.fetch = old; }
});
test('server errors without JSON still produce a useful message', async () => {
  const old = global.fetch;
  try {
    global.fetch = async () => ({ ok: false, status: 502, json: async () => { throw new Error('html'); } });
    await assert.rejects(request({ host: '192.168.1.8', port: 38471 }, '/state'), e => e.status === 502 && /502/.test(e.message));
  } finally { global.fetch = old; }
});
test('pairing survives one dropped poll and returns the approved token', async () => {
  const old = global.fetch; let calls = 0;
  try {
    global.fetch = async () => {
      calls++;
      if (calls === 1) throw new Error('wifi hiccup');
      return { ok: true, status: 200, json: async () => calls === 2 ? { status: 'pending' } : { status: 'approved', token: 'secret' } };
    };
    const token = await waitForApproval({ host: '192.168.1.8', port: 38471 }, { id: 'p1', pollToken: 'poll' }, new AbortController().signal, { interval: 1 });
    assert.equal(token, 'secret'); assert.equal(calls, 3);
  } finally { global.fetch = old; }
});
test('pairing stops on rejection and gives up after repeated network failures', async () => {
  const old = global.fetch;
  try {
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ status: 'rejected' }) });
    await assert.rejects(waitForApproval({ host: '192.168.1.8', port: 38471 }, { id: 'p1', pollToken: 'poll' }, new AbortController().signal, { interval: 1 }), /拒绝/);
    let calls = 0;
    global.fetch = async () => { calls++; throw new Error('down'); };
    await assert.rejects(waitForApproval({ host: '192.168.1.8', port: 38471 }, { id: 'p1', pollToken: 'poll' }, new AbortController().signal, { interval: 1, maxFailures: 3 }), /中断/);
    assert.equal(calls, 3);
  } finally { global.fetch = old; }
});
test('pairing stops immediately when the request has expired or the session is invalid', async () => {
  const old = global.fetch; let calls = 0;
  try {
    global.fetch = async () => { calls++; return { ok: false, status: 404, json: async () => ({ error: '配对已过期，请重新发起' }) }; };
    await assert.rejects(waitForApproval({ host: '192.168.1.8', port: 38471 }, { id: 'p1', pollToken: 'poll' }, new AbortController().signal, { interval: 1 }), /配对已过期/);
    assert.equal(calls, 1);
    calls = 0;
    global.fetch = async () => { calls++; return { ok: true, status: 200, json: async () => ({ status: 'approved' }) }; };
    await assert.rejects(waitForApproval({ host: '192.168.1.8', port: 38471 }, { id: 'p1', pollToken: 'poll' }, new AbortController().signal, { interval: 1 }), /会话无效/);
    assert.equal(calls, 1);
  } finally { global.fetch = old; }
});
