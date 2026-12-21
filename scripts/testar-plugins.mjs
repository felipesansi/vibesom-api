import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import rotasPlugins from '../src/routes/plugins.js';

test('GET /plugins lista categorias e provedores', async () => {
  const app = Fastify();
  app.register(rotasPlugins);
  await app.ready();

  const response = await app.inject({ method: 'GET', url: '/plugins' });
  assert.equal(response.statusCode, 200);

  const body = response.json();
  assert.deepEqual(body.categorias, ['metadados', 'audio', 'letras', 'scrobble']);
  assert.ok(body.provedores.some(item => item.id === 'soundcloud' && item.status === 'ativo'));
  assert.ok(body.provedores.some(item => item.id === 'lrclib' && item.status === 'ativo'));
  assert.ok(body.provedores.some(item => item.id === 'newpipe' && item.status === 'nao_integrado'));

  await app.close();
});

test('GET /plugins/lyrics exige artista e faixa', async () => {
  const app = Fastify();
  app.register(rotasPlugins);
  await app.ready();

  const response = await app.inject({ method: 'GET', url: '/plugins/lyrics' });
  assert.equal(response.statusCode, 400);

  await app.close();
});
