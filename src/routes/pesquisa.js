import axios from 'axios';
import yts from 'yt-search';
import { ordenarPorRelevancia } from '../lib/iaEscolher.js';

import { obterServidorAtivo as obterServidorAtivoAudius } from './audius.js';
import { obterIdCliente as obterIdClienteSoundCloud } from './soundcloud.js';
import { buscarSaavnComEspelhos } from './saavn.js';

export default async function rotasPesquisa(servidor) {
  servidor.get('/pesquisa', {
    schema: {
      description: 'Busca músicas em fontes de áudio e no catálogo do YouTube',
      tags: ['Busca'],
      querystring: {
        type: 'object',
        required: ['termo'],
        properties: {
          termo: { type: 'string', description: 'Nome da música, artista ou álbum' }
        }
      },
      response: {
        200: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              source: { type: 'string' },
              id: { type: 'string' },
              titulo: { type: 'string' },
              artista: { type: 'string' },
              capa: { type: 'string' },
              duracao: { type: 'number' },
              streamUrl: { type: 'string', description: 'URL de áudio do provedor ou link do vídeo no YouTube' },
              playerUrl: { type: 'string', description: 'URL do player oficial do YouTube' },
              permalinkUrl: { type: 'string', description: 'URL pública da faixa para o widget oficial do SoundCloud' }
            }
          }
        },
        400: { type: 'object', properties: { erro: { type: 'string' } } },
        404: { type: 'object', properties: { erro: { type: 'string' } } },
        502: { type: 'object', properties: { erro: { type: 'string' } } }
      }
    }
  }, async (requisicao, resposta) => {
    const termo = String(requisicao.query.termo || '').trim();
    if (!termo) return resposta.status(400).send({ erro: 'Termo vazio' });

    const termoCodificado = encodeURIComponent(termo);
    const promessas = [];
    const falhasProvedores = new Set();
    const registrarFalhaProvedor = (provedor, erro) => {
      falhasProvedores.add(provedor);
      requisicao.log.warn({ err: erro, provedor }, 'Falha ao consultar provedor de busca');
    };

    // O YouTube é usado para descoberta e abre exclusivamente no player oficial.
    // A busca ocorre em paralelo com provedores que oferecem streams de áudio.
    promessas.push((async () => {
      try {
        const ytResult = await yts({ query: termo, pages: 1 });
        return (ytResult.videos || [])
          .filter(video => /^[A-Za-z0-9_-]{11}$/.test(String(video.videoId || '')))
          .slice(0, 15)
          .map(video => ({
            source: 'YouTube',
            id: video.videoId,
            titulo: video.title,
            artista: video.author?.name || 'Desconhecido',
            capa: video.thumbnail || null,
            duracao: video.seconds || 0,
            streamUrl: `https://www.youtube.com/watch?v=${video.videoId}`,
            playerUrl: `https://www.youtube.com/embed/${video.videoId}`
          }));
      } catch (erro) {
        registrarFalhaProvedor('YouTube', erro);
        return [];
      }
    })());

    // SoundCloud: somente faixas marcadas como streamable pelo provedor.
    promessas.push((async () => {
      try {
        const cid = await obterIdClienteSoundCloud();
        const { data } = await axios.get('https://api-v2.soundcloud.com/search/tracks', {
          params: { q: termo, client_id: cid, limit: 15 },
          timeout: 6000
        });
        return (data.collection || [])
          .filter(track => track.streamable !== false && track.id)
          .map(track => ({
            source: 'SoundCloud',
            id: String(track.id),
            titulo: track.title,
            artista: track.user?.username || 'Artista desconhecido',
            capa: track.artwork_url ? track.artwork_url.replace('large', 't500x500') : track.user?.avatar_url || null,
            duracao: Math.floor((track.duration || 0) / 1000),
            streamUrl: `/soundcloud/stream/${track.id}`,
            permalinkUrl: typeof track.permalink_url === 'string' ? track.permalink_url : undefined
          }));
      } catch (erro) {
        registrarFalhaProvedor('SoundCloud', erro);
        return [];
      }
    })());

    // Audius.
    promessas.push((async () => {
      try {
        const host = await obterServidorAtivoAudius();
        const { data } = await axios.get(`${host}/v1/tracks/search`, {
          params: { query: termo, app_name: 'VIBESOM' },
          timeout: 5000
        });
        return (data.data || []).slice(0, 10).map(track => ({
          source: 'Audius',
          id: String(track.id),
          titulo: track.title,
          artista: track.user?.name || 'Artista desconhecido',
          capa: track.artwork?.['480x480'] || null,
          duracao: track.duration || 0,
          streamUrl: `/audius/stream/${track.id}`
        }));
      } catch (erro) {
        registrarFalhaProvedor('Audius', erro);
        return [];
      }
    })());

    // Jamendo.
    promessas.push((async () => {
      try {
        const { data } = await axios.get('https://api.jamendo.com/v3.0/tracks/', {
          params: {
            client_id: process.env.JAMENDO_CLIENT_ID || 'c9720322',
            format: 'json',
            limit: 10,
            search: termo,
            include: 'musicinfo'
          },
          timeout: 5000
        });
        return (data.results || []).map(track => ({
          source: 'Jamendo',
          id: String(track.id),
          titulo: track.name,
          artista: track.artist_name,
          capa: track.album_image || null,
          duracao: track.duration || 0,
          streamUrl: `/jamendo/stream/${track.id}`
        }));
      } catch (erro) {
        registrarFalhaProvedor('Jamendo', erro);
        return [];
      }
    })());

    // Internet Archive: catálogo de áudio com metadados públicos.
    promessas.push((async () => {
      try {
        const { data } = await axios.get('https://archive.org/advancedsearch.php', {
          params: {
            q: `${termo} AND mediatype:(audio)`,
            fl: ['identifier', 'title', 'creator'],
            rows: 10,
            output: 'json'
          },
          timeout: 5000
        });
        return (data.response?.docs || []).map(item => ({
          source: 'Archive',
          id: String(item.identifier),
          titulo: item.title || 'Sem título',
          artista: item.creator || 'Artista desconhecido',
          capa: `https://archive.org/services/img/${item.identifier}`,
          duracao: 0,
          streamUrl: `/archive/stream/${encodeURIComponent(item.identifier)}`
        }));
      } catch (erro) {
        registrarFalhaProvedor('Archive', erro);
        return [];
      }
    })());

    // Saavn.
    promessas.push((async () => {
      try {
        return await buscarSaavnComEspelhos(termo);
      } catch (erro) {
        registrarFalhaProvedor('Saavn', erro);
        return [];
      }
    })());

    // Palco MP3.
    promessas.push((async () => {
      try {
        const { data: html } = await axios.get(`https://www.palcomp3.com.br/busca.htm?q=${termoCodificado}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          timeout: 6000
        });
        const correspondencia = html.match(/window\\.__APOLLO_STATE__\\s*=\\s*"(.+?)";/s);
        if (!correspondencia) return [];
        const estado = JSON.parse(correspondencia[1].replace(/\\\\"/g, '"').replace(/\\\\\\\\/g, '\\\\'));
        const musicas = [];
        for (const chave of Object.keys(estado)) {
          if (!chave.startsWith('Music:')) continue;
          const musica = estado[chave];
          if (!musica?.mp3File || !musica?.title) continue;
          let artista = 'Artista desconhecido';
          let capa = null;
          const referenciaArtista = musica.artist?.id;
          const dadosArtista = referenciaArtista ? estado[referenciaArtista] : null;
          if (dadosArtista) {
            artista = dadosArtista.name || artista;
            const miniatura = dadosArtista.thumbnail?.id ? estado[dadosArtista.thumbnail.id] : null;
            capa = miniatura?.url || null;
          }
          musicas.push({
            source: 'PalcoMP3',
            id: String(musica.musicID || musica.id),
            titulo: musica.title,
            artista,
            capa,
            duracao: Number(musica.duration || 0),
            streamUrl: `/palco/stream?url=${encodeURIComponent(musica.mp3File)}`
          });
        }
        return musicas.slice(0, 10);
      } catch (erro) {
        registrarFalhaProvedor('Palco MP3', erro);
        return [];
      }
    })());

    try {
      const resultados = await Promise.allSettled(promessas);
      const unificados = resultados
        .filter(resultado => resultado.status === 'fulfilled')
        .flatMap(resultado => resultado.value);

      if (unificados.length === 0) {
        if (falhasProvedores.size > 0) {
          return resposta.status(502).send({ erro: 'Não foi possível consultar os provedores de busca.' });
        }
        return resposta.status(404).send({ erro: 'Nada encontrado.' });
      }

      const ordenados = await ordenarPorRelevancia(termo, unificados);
      // Primeiro aparecem fontes de áudio direto; o YouTube permanece disponível
      // como opção de descoberta e é reproduzido no player oficial.
      ordenados.sort((a, b) => {
        const aDireto = a.source?.toLowerCase() !== 'youtube' && Boolean(a.streamUrl);
        const bDireto = b.source?.toLowerCase() !== 'youtube' && Boolean(b.streamUrl);
        return Number(bDireto) - Number(aDireto);
      });
      return resposta.send(ordenados);
    } catch (erro) {
      requisicao.log.error({ err: erro }, 'Erro ao consolidar resultados da busca');
      return resposta.status(500).send({ erro: 'Erro fatal na busca' });
    }
  });
}
