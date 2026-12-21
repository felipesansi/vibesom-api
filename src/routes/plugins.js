import axios from 'axios';

const PROVEDORES = [
  { id: 'youtube', nome: 'YouTube', categoria: 'metadados', autor: 'VibeSom', status: 'ativo', descricao: 'Pesquisa e metadados; não fornece áudio direto ao player.' },
  { id: 'musicbrainz', nome: 'MusicBrainz', categoria: 'metadados', autor: 'MusicBrainz', status: 'ativo', descricao: 'Identificação de artistas e lançamentos.' },
  { id: 'saavn', nome: 'JioSaavn', categoria: 'audio', autor: 'VibeSom', status: 'ativo', descricao: 'Fonte de áudio usada pelo resolvedor, sujeita à disponibilidade dos espelhos.' },
  { id: 'soundcloud', nome: 'SoundCloud', categoria: 'audio', autor: 'SoundCloud', status: 'ativo', descricao: 'Pesquisa e streaming de faixas disponibilizadas pela plataforma.' },
  { id: 'audius', nome: 'Audius', categoria: 'audio', autor: 'Audius', status: 'ativo', descricao: 'Catálogo e streaming descentralizado.' },
  { id: 'jamendo', nome: 'Jamendo', categoria: 'audio', autor: 'Jamendo', status: 'ativo', descricao: 'Catálogo de música licenciada e streaming.' },
  { id: 'archive', nome: 'Internet Archive', categoria: 'audio', autor: 'Internet Archive', status: 'ativo', descricao: 'Catálogo de áudio de acesso público.' },
  { id: 'palcomp3', nome: 'Palco MP3', categoria: 'audio', autor: 'Palco MP3', status: 'ativo', descricao: 'Pesquisa e reprodução quando o catálogo disponibiliza o arquivo.' },
  { id: 'lrclib', nome: 'LRCLIB', categoria: 'letras', autor: 'LRCLIB', status: 'ativo', descricao: 'Letras simples e sincronizadas no formato LRC.' },
  { id: 'lastfm', nome: 'Last.fm', categoria: 'scrobble', autor: 'Last.fm', status: 'requer_configuracao', descricao: 'Scrobble e vinculação da conta ainda não implementados.' },
  { id: 'newpipe', nome: 'NewPipe Extractor', categoria: 'audio', autor: 'NewPipe', status: 'nao_integrado', descricao: 'Ainda não há um serviço extractor conectado à API.' },
  { id: 'spotify', nome: 'Spotify', categoria: 'metadados', autor: 'Spotify', status: 'requer_configuracao', descricao: 'A integração OAuth e de metadados Spotify ainda não foi implementada.' },
  { id: 'youtube-music', nome: 'YouTube Music', categoria: 'metadados', autor: 'YouTube Music', status: 'nao_integrado', descricao: 'Provedor separado ainda não implementado; a pesquisa atual usa YouTube.' }
];

export default async function rotasPlugins(servidor) {
  servidor.get('/plugins', {
    schema: {
      tags: ['Plugins'],
      summary: 'Lista os provedores disponíveis no VibeSom',
      response: {
        200: {
          type: 'object',
          properties: {
            versao: { type: 'string' },
            categorias: { type: 'array', items: { type: 'string' } },
            provedores: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' }, nome: { type: 'string' },
                  categoria: { type: 'string' }, autor: { type: 'string' },
                  status: { type: 'string' }, descricao: { type: 'string' }
                }
              }
            }
          }
        }
      }
    }
  }, async () => ({
    versao: '1.0.0',
    categorias: ['metadados', 'audio', 'letras', 'scrobble'],
    provedores: PROVEDORES
  }));

  servidor.get('/plugins/lyrics', {
    schema: {
      tags: ['Plugins'],
      summary: 'Busca letras simples e sincronizadas no LRCLIB',
      querystring: {
        type: 'object',
        required: ['artista', 'faixa'],
        properties: {
          artista: { type: 'string', minLength: 1, maxLength: 180 },
          faixa: { type: 'string', minLength: 1, maxLength: 240 },
          album: { type: 'string', maxLength: 240 },
          duracao: { type: 'integer', minimum: 0 }
        }
      }
    }
  }, async (requisicao, resposta) => {
    const artista = String(requisicao.query.artista || '').trim();
    const faixa = String(requisicao.query.faixa || '').trim();
    if (!artista || !faixa) return resposta.status(400).send({ erro: 'Informe artista e faixa.' });

    try {
      const { data } = await axios.get('https://lrclib.net/api/get', {
        params: {
          artist_name: artista,
          track_name: faixa,
          album_name: requisicao.query.album || undefined,
          duration: requisicao.query.duracao || undefined
        },
        headers: { 'User-Agent': 'VibeSom/1.0 (https://github.com/felipesansi/Vibesom)' },
        timeout: 8000
      });
      if (!data || (!data.plainLyrics && !data.syncedLyrics)) {
        return resposta.status(404).send({ erro: 'Letra não encontrada.', provedor: 'LRCLIB' });
      }
      return resposta.send({
        provedor: 'LRCLIB', id: data.id ?? null,
        titulo: data.trackName || faixa, artista: data.artistName || artista,
        album: data.albumName || null, duracao: data.duration ?? null,
        letra: data.plainLyrics || null, letraSincronizada: data.syncedLyrics || null,
        instrumental: data.instrumental === true
      });
    } catch (erro) {
      const status = erro?.response?.status === 404 ? 404 : 502;
      return resposta.status(status).send({
        erro: status === 404 ? 'Letra não encontrada.' : 'O LRCLIB está indisponível no momento.',
        provedor: 'LRCLIB'
      });
    }
  });
}
