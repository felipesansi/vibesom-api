import axios from 'axios';
import yts from 'yt-search';
import { ordenarPorRelevancia } from '../lib/iaEscolher.js';

import { obterServidorAtivo as obterServidorAtivoAudius } from './audius.js';
import { obterIdCliente as obterIdClienteSoundCloud } from './soundcloud.js';
import { buscarSaavnComEspelhos } from './saavn.js';
// ============================================================================
// CONFIGURAÇÕES E HELPERS
// ============================================================================

// Instâncias Piped (YouTube)
const INSTANCIAS_PIPED = [
  'https://api.piped.private.coffee',
  'https://pipedapi.adminforge.de',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.kavin.rocks',
  'https://api.piped.yt'
];

export default async function rotasPesquisa(servidor) {
  
  servidor.get('/pesquisa', {
    schema: {
      description: 'Busca geral de músicas em todas as plataformas suportadas',
      tags: ['Busca'],
      querystring: {
        type: 'object',
        required: ['termo'],
        properties: {
          termo: {
            type: 'string',
            description: 'Termo de busca para músicas, artistas ou álbuns'
          }
        }
      },
      response: {
        200: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              source: { type: 'string', description: 'Plataforma de origem' },
              id: { type: 'string', description: 'ID único da música' },
              titulo: { type: 'string', description: 'Título da música' },
              artista: { type: 'string', description: 'Nome do artista' },
              capa: { type: 'string', description: 'URL da capa do álbum' },
              duracao: { type: 'number', description: 'Duração em segundos' },
              streamUrl: { type: 'string', description: 'URL oficial do vídeo no YouTube ou URL do provedor de áudio' },
              playerUrl: { type: 'string', description: 'URL para incorporação no player oficial do YouTube' }
            }
          }
        },
        400: {
          type: 'object',
          properties: {
            erro: { type: 'string' }
          }
        },
        404: {
          type: 'object',
          properties: {
            erro: { type: 'string' }
          }
        },
        502: {
          type: 'object',
          properties: {
            erro: { type: 'string' }
          }
        }
      }
    }
  }, async (requisicao, resposta) => {
    const { termo } = requisicao.query;
    if (!termo) return resposta.status(400).send({ erro: 'Termo vazio' });

    const termoCodificado = encodeURIComponent(termo);
    const promessas = [];
    const falhasProvedores = new Set();
    const registrarFalhaProvedor = (provedor, erro) => {
      falhasProvedores.add(provedor);
      requisicao.log.warn({ err: erro, provedor }, 'Falha ao consultar provedor de busca');
    };

    // YouTube é a fonte primária de descoberta. A reprodução acontece no
    // player oficial; a API não extrai nem retransmite áudio do YouTube.
    try {
        const ytResult = await yts({ query: termo.trim(), pages: 1 });
        const videos = (ytResult.videos || []).slice(0, 20);
        if (videos.length > 0) {
            return resposta.send(videos.map(v => ({
                source: 'YouTube',
                id: v.videoId,
                titulo: v.title,
                artista: v.author?.name || 'Desconhecido',
                capa: v.thumbnail,
                duracao: v.seconds || 0,
                streamUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
                playerUrl: `https://www.youtube.com/embed/${v.videoId}`
            })));
        }
    } catch (erro) {
        registrarFalhaProvedor('YouTube', erro);
    }

    // Se o YouTube não responder ou não encontrar resultados, usa os demais
    // provedores públicos como fallback.


    // SoundCloud
    const buscaSoundCloud = (async () => {
        try {
            const cid = await obterIdClienteSoundCloud();
            
            const { data } = await axios.get(`https://api-v2.soundcloud.com/search/tracks`, {
                params: { q: termo, client_id: cid, limit: 15 },
                timeout: 4500
            });
            return data.collection.filter(t => t.streamable !== false).map(t => ({
                source: 'SoundCloud',
                id: String(t.id),
                titulo: t.title,
                artista: t.user?.username,
                capa: t.artwork_url ? t.artwork_url.replace('large', 't500x500') : t.user?.avatar_url,
                duracao: Math.floor(t.duration / 1000),
                streamUrl: `/soundcloud/stream/${t.id}`
            }));
        } catch (erro) {
            registrarFalhaProvedor('SoundCloud', erro);
            return [];
        }
    })();

    promessas.push(buscaSoundCloud);

    // AUDIUS
    promessas.push((async () => {
        try {
            const host = await obterServidorAtivoAudius();
            const { data } = await axios.get(`${host}/v1/tracks/search`, {
                params: { query: termo, app_name: 'VIBESOM' },
                timeout: 4000
            });
            return data.data.slice(0, 10).map(t => ({
                source: 'Audius',
                id: t.id,
                titulo: t.title,
                artista: t.user.name,
                capa: t.artwork ? t.artwork['480x480'] : null,
                duracao: t.duration,
                streamUrl: `/audius/stream/${t.id}`
            }));
        } catch (erro) {
            registrarFalhaProvedor('Audius', erro);
            return [];
        }
    })());

    // JAMENDO
    promessas.push((async () => {
        try {
            const { data } = await axios.get('https://api.jamendo.com/v3.0/tracks/', {
                params: { client_id: 'c9720322', format: 'json', limit: 10, search: termo, include: 'musicinfo' },
                timeout: 4000
            });
            return data.results.map(t => ({
                source: 'Jamendo',
                id: t.id,
                titulo: t.name,
                artista: t.artist_name,
                capa: t.album_image,
                duracao: t.duration,
                streamUrl: `/jamendo/stream/${t.id}`
            }));
        } catch (erro) {
            registrarFalhaProvedor('Jamendo', erro);
            return [];
        }
    })());

    // ARCHIVE.ORG
    promessas.push((async () => {
        try {
            const { data } = await axios.get('https://archive.org/advancedsearch.php', {
                params: { q: `${termo} AND mediatype:(audio)`, fl: ['identifier', 'title', 'creator'], rows: 10, output: 'json' },
                timeout: 4000
            });
            return data.response.docs.map(t => ({
                source: 'Archive',
                id: t.identifier,
                titulo: t.title,
                artista: t.creator,
                capa: `https://archive.org/services/img/${t.identifier}`,
                streamUrl: `/archive/stream/${t.identifier}`
            }));
        } catch (erro) {
            registrarFalhaProvedor('Archive', erro);
            return [];
        }
    })());

    // BANDCAMP
    promessas.push((async () => {
        return [];
    })());

    // SAAVN
    promessas.push((async () => {
        try {
            return await buscarSaavnComEspelhos(termo);
        } catch (erro) {
            registrarFalhaProvedor('Saavn', erro);
            return [];
        }
    })());

    // YOUTUBE (Piped com fallback yt-search)
    promessas.push((async () => {
        for (const instancia of INSTANCIAS_PIPED.slice(0, 3)) {
            try {
                const { data } = await axios.get(`${instancia}/search`, {
                    params: { q: termo, filter: 'music_videos' },
                    timeout: 2500,
                    headers: { 'User-Agent': 'Mozilla/5.0' }
                });
                const itens = data.items || data.streams;
                if (itens && itens.length > 0) {
                    return itens.filter(i => i.type === 'stream').map(i => ({
                        source: 'YouTube',
                        id: i.url ? i.url.split('v=')[1] : i.id,
                        titulo: i.title,
                        artista: i.uploaderName,
                        capa: i.thumbnail,
                        duracao: i.duration,
                        streamUrl: `/stream/${i.url ? i.url.split('v=')[1] : i.id}`
                    }));
                }
            } catch (e) { continue; }
        }

        // Fallback robusto via yt-search
        try {
            const ytResult = await yts({ query: `${termo} music`, pages: 1 });
            if (ytResult.videos && ytResult.videos.length > 0) {
                return ytResult.videos.slice(0, 10).map(v => ({
                    source: 'YouTube',
                    id: v.videoId,
                    titulo: v.title,
                    artista: v.author?.name || 'Desconhecido',
                    capa: v.thumbnail,
                    duracao: v.seconds || 0,
                    streamUrl: `/stream/${v.videoId}`
                }));
            }
        } catch (erro) {
            registrarFalhaProvedor('YouTube', erro);
        }

        return [];
    })());

    // PALCO MP3
    promessas.push((async () => {
        try {
            const { data: html } = await axios.get(`https://www.palcomp3.com.br/busca.htm?q=${termoCodificado}`, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
                timeout: 5000
            });
            const correspondencia = html.match(/window\.__APOLLO_STATE__\s*=\s*"(.*?)";/);
            if (!correspondencia) return [];
            const stringEstado = correspondencia[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
            const estado = JSON.parse(stringEstado);
            const musicas = [];
            Object.keys(estado).forEach(chave => {
                if (chave.startsWith('Music:')) {
                    const musica = estado[chave];
                    if (musica.mp3File && musica.title) {
                        let nomeArtista = 'Artista Desconhecido';
                        let capa = null;
                        if (musica.artist && musica.artist.id && estado[musica.artist.id]) {
                            nomeArtista = estado[musica.artist.id].name || nomeArtista;
                            const dadosArtista = estado[musica.artist.id];
                            if (dadosArtista.thumbnail && estado[dadosArtista.thumbnail.id]) {
                                capa = estado[dadosArtista.thumbnail.id].url || null;
                            }
                        }
                        musicas.push({
                            source: 'PalcoMP3',
                            id: String(musica.musicID || musica.id),
                            titulo: musica.title,
                            artista: nomeArtista,
                            capa: capa,
                            duracao: musica.duration || 0,
                            streamUrl: `/palco/stream?url=${encodeURIComponent(musica.mp3File)}`
                        });
                    }
                }
            });
            return musicas.slice(0, 10);
        } catch (erro) {
            registrarFalhaProvedor('Palco MP3', erro);
            return [];
        }
    })());

    // EXECUÇÃO EM PARALELO
    try {
        const resultados = await Promise.allSettled(promessas);
        const unificados = resultados.filter(r => r.status === 'fulfilled').map(r => r.value).flat();

        if (unificados.length === 0) {
            if (falhasProvedores.size > 0) {
                return resposta.status(502).send({
                    erro: 'Não foi possível consultar os provedores de busca.'
                });
            }
            return resposta.status(404).send({ erro: 'Nada encontrado.' });
        }

        const ordenados = await ordenarPorRelevancia(termo, unificados);
        return resposta.send(ordenados);

    } catch (erro) {
        requisicao.log.error({ err: erro }, 'Erro ao consolidar resultados da busca');
        return resposta.status(500).send({ erro: 'Erro fatal na busca' });
    }
  });
}
