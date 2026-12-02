export default async function rotasVideo(servidor) {

  // Instâncias Cobalt (Alta taxa de sucesso para downloads)
  const INSTANCIAS_COBALT = [
      'https://api.cobalt.tools',
      'https://co.wuk.sh',
      'https://cobalt.res.yafs.net'
  ];

  // Instâncias Piped para rotação
  const INSTANCIAS_PIPED = [
      'https://api.piped.private.coffee',
      'https://pipedapi.kavin.rocks',
      'https://pipedapi.adminforge.de',
      'https://api.piped.yt',
      'https://pipedapi.nosebs.ru'
  ];

  servidor.get('/video/:id', {
    schema: {
      description: 'Download de vídeo do YouTube em formato MP4',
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
  });;
}
