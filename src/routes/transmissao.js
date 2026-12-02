
export default async function rotasTransmissao(servidor) {

  servidor.get('/stream/:idVideo', {
    schema: {
      description: 'Endpoint legado desativado; use o player oficial do YouTube',
      tags: ['Streaming'],
      params: {
        type: 'object',
        required: ['idVideo'],
        properties: {
          idVideo: {
            type: 'string',
            description: 'ID do vídeo do YouTube (ex: dQw4w9WgXcQ)'
          }
        }
      }
    }
  }, async (requisicao, resposta) => {
    return resposta.status(410).send({
      erro: 'Este endpoint de extração foi desativado. Use o player oficial do YouTube.'
    });
  });
}
