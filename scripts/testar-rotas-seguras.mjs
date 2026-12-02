import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { after, before, test } from 'node:test';
import rotasTransmissao from '../src/routes/transmissao.js';
import rotasVideo from '../src/routes/video.js';
import rotasYoutube from '../src/routes/youtube.js';
import rotasPalco from '../src/routes/palco.js';
import rotasSaavn from '../src/routes/saavn.js';

const app = Fastify({ logger: false });

before(async () => {
  await app.register(rotasTransmissao);
  await app.register(rotasVideo);
  await app.register(rotasYoutube);
  await app.register(rotasPalco);
  await app.register(rotasSaavn);
  await app.ready();
});

after(async () => {
  await app.close();
});

test('endpoints legados de extração do YouTube estão desativados', async () => {
  const rotas = [
    '/stream/dQw4w9WgXcQ',
    '/youtube/stream/dQw4w9WgXcQ',
    '/video/dQw4w9WgXcQ'
  ];

  for (const url of rotas) {
    const resposta = await app.inject({ method: 'GET', url });
    assert.equal(resposta.statusCode, 410, url);
    assert.match(resposta.json().erro, /player oficial/i);
  }
});

test('proxy Palco MP3 rejeita destinos externos e HTTP', async () => {
  const externo = await app.inject({
    method: 'GET',
    url: `/palco/stream?url=${encodeURIComponent('https://evil.example/audio.mp3')}`
  });
  const local = await app.inject({
    method: 'GET',
    url: `/palco/stream?url=${encodeURIComponent('http://127.0.0.1/private')}`
  });

  assert.equal(externo.statusCode, 400);
  assert.equal(local.statusCode, 400);
});

test('proxy Saavn rejeita destinos externos e HTTP', async () => {
  const externo = await app.inject({
    method: 'GET',
    url: `/saavn/stream?url=${encodeURIComponent('https://evil.example/audio.mp3')}`
  });
  const local = await app.inject({
    method: 'GET',
    url: `/saavn/stream?url=${encodeURIComponent('http://127.0.0.1/private')}`
  });

  assert.equal(externo.statusCode, 400);
  assert.equal(local.statusCode, 400);
});
