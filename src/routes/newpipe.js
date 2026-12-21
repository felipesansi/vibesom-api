const URL_YOUTUBE = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.be)(\/|$)/i;
const URL_SOUNDCLOUD = /^(https?:\/\/)?(www\.)?soundcloud\.com(\/|$)/i;

export default async function rotasNewPipe(servidor) {
  servidor.get('/newpipe/health', async () => ({
    configurado: Boolean(process.env.NEWPIPE_EXTRACTOR_URL && process.env.NEWPIPE_SERVICE_TOKEN)
  }));

  servidor.get('/newpipe/resolve', {
    schema: {
      description: 'Resolve URL pública de áudio usando NewPipe Extractor. O serviço externo precisa estar configurado.',
      tags: ['Streaming'],
      querystring: {
        type: 'object',
        required: ['url'],
        properties: { url: { type: 'string', minLength: 12, maxLength: 2048 } }
      }
    }
  }, async (request, reply) => {
    const endpoint = process.env.NEWPIPE_EXTRACTOR_URL;
    const token = process.env.NEWPIPE_SERVICE_TOKEN;
    if (!endpoint || !token) {
      return reply.code(503).send({ erro: 'NewPipe Extractor ainda não foi configurado no servidor.' });
    }

    let url;
    try {
      url = new URL(request.query.url);
    } catch {
      return reply.code(400).send({ erro: 'URL inválida.' });
    }
    if (url.protocol !== 'https:' || !(URL_YOUTUBE.test(url.href) || URL_SOUNDCLOUD.test(url.href))) {
      return reply.code(400).send({ erro: 'Somente URLs HTTPS públicas do YouTube e SoundCloud são aceitas.' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: token },
        body: JSON.stringify({ url: url.href }),
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return reply.code(response.status === 404 ? 404 : 502).send({
          erro: typeof data.erro === 'string' ? data.erro : 'Falha ao resolver áudio com NewPipe.'
        });
      }
      if (typeof data.streamUrl !== 'string' || !data.streamUrl.startsWith('https://')) {
        return reply.code(502).send({ erro: 'O extrator retornou um endereço de áudio inválido.' });
      }
      return reply.send(data);
    } catch (error) {
      request.log.warn({ err: error }, 'NewPipe Extractor indisponível');
      return reply.code(504).send({ erro: 'O serviço NewPipe não respondeu a tempo.' });
    } finally {
      clearTimeout(timeout);
    }
  });
}
