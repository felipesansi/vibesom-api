import {
  obterMetadadosYouTube,
  limparTituloMusica,
  resolverMelhorFonteAudio
} from '../lib/fallbackManager.js';

export default async function rotasTransmissao(servidor) {

  servidor.get('/stream/:idVideo', {
    schema: {
      description: 'Resolve metadados de um vídeo e procura uma faixa correspondente em provedores de áudio autorizados',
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
    const { idVideo } = requisicao.params;

    resposta.header('Access-Control-Allow-Origin', '*');
    resposta.header('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    resposta.header('Access-Control-Allow-Headers', 'Range, Content-Type, Accept, Authorization');

    try {
      console.log(`[STREAM] Resolvendo ID do YouTube: ${idVideo}`);

      // O YouTube fornece apenas os metadados para localizar uma faixa correspondente em um catálogo de áudio autorizado. Obter título do vídeo e buscar em fontes de alta taxa de sucesso
      const metadados = await obterMetadadosYouTube(idVideo);
      const tituloOriginal = metadados?.titulo;

      if (!tituloOriginal) {
        return resposta.status(404).send({
          erro: 'Não foi possível obter metadados deste vídeo do YouTube para fallback.'
        });
      }

      const tituloLimpo = limparTituloMusica(tituloOriginal);
      const artista = metadados.artista || '';
      console.log(`[STREAM] Iniciando fallback multi-provedor para: "${artista} - ${tituloLimpo}"`);

      const melhorFonte = await resolverMelhorFonteAudio(artista, tituloLimpo);

      if (melhorFonte && melhorFonte.streamUrl) {
        console.log(`[STREAM] ✅ Fallback redirecionado para: ${melhorFonte.source} — ${melhorFonte.titulo}`);
        return resposta.redirect(melhorFonte.streamUrl, 302);
      }

      return resposta.status(404).send({
        erro: 'Não foi possível encontrar áudio reproduzível para este vídeo.',
        titulo: tituloOriginal
      });

    } catch (erro) {
      console.error('[STREAM] Erro fatal no processamento:', erro.message);
      return resposta.status(500).send({
        erro: 'Erro ao processar stream',
        detalhes: erro.message
      });
    }
  });
}
