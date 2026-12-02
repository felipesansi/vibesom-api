export default async function rotasVideo(servidor) {
  // O endpoint legado é mantido apenas para informar que a extração foi desativada.
  servidor.get('/video/:id', {
    schema: {
      description: 'Endpoint legado desativado; use o player oficial do YouTube',
      tags: ['YouTube', 'Download'],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: {
            type: 'string',
            description: 'ID do vídeo do YouTube'
          }
        }
      },
      querystring: {
        type: 'object',
        properties: {
          qualidade: {
            type: 'string',
            enum: ['360p', '480p', '720p', '1080p'],
            default: '720p',
            description: 'Qualidade do vídeo desejada'
          }
        }
      },
      response: {
        200: {
          type: 'string',
          description: 'URL para download do vídeo MP4'
        },
        404: {
          type: 'object',
          properties: {
            erro: { type: 'string' }
          }
        }
      }
    }
  }, async (requisicao, resposta) => {
    return resposta.status(410).send({
      erro: 'Download e extração de vídeos do YouTube não são oferecidos. Abra o conteúdo no player oficial.'
    });
  });
}
