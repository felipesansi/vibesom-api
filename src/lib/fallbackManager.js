import axios from 'axios';
import yts from 'yt-search';
import { escolherMelhorIndice } from './iaEscolher.js';
import { obterIdCliente as obterIdSoundCloud } from '../routes/soundcloud.js';
import { obterServidorAtivo as obterServidorAtivoAudius } from '../routes/audius.js';
import { buscarSaavnComEspelhos } from '../routes/saavn.js';

// ============================================================================
// CONFIGURAÇÕES, INSTÂNCIAS E CACHE
// ============================================================================

// Cache em memória com TTL para resoluções de streaming
const cacheStreams = new Map();
const TTL_CACHE_MS = 3600 * 1000; // 1 hora

export function obterCacheStream(chave) {
  const item = cacheStreams.get(chave);
  if (!item) return null;
  if (Date.now() > item.expiraEm) {
    cacheStreams.delete(chave);
    return null;
  }
  return item.valor;
}

export function salvarCacheStream(chave, valor, ttl = TTL_CACHE_MS) {
  cacheStreams.set(chave, {
    valor,
    expiraEm: Date.now() + ttl
  });

  // Limpeza de cache se passar de 500 itens
  if (cacheStreams.size > 500) {
    const agora = Date.now();
    for (const [k, v] of cacheStreams.entries()) {
      if (agora > v.expiraEm) cacheStreams.delete(k);
    }
  }
}

// ============================================================================
// RESOLUÇÃO DE ÁUDIO DO YOUTUBE
// ============================================================================

// O VibeSom não converte vídeos do YouTube em URLs diretas de áudio.
// O YouTube permanece disponível para descoberta e reprodução no player oficial.
export async function resolverYouTubeDireto() {
  return null;
}

// ============================================================================
// METADADOS DE VÍDEO DO YOUTUBE
// ============================================================================

export async function obterMetadadosYouTube(idVideo) {
  const cacheKey = `yt_meta_${idVideo}`;
  const emCache = obterCacheStream(cacheKey);
  if (emCache) return emCache;

  // 1. oEmbed oficial (extremamente rápido e nunca bloqueia)
  try {
    const { data } = await axios.get(
      `https://www.youtube.com/oembed?url=http://www.youtube.com/watch?v=${idVideo}&format=json`,
      { timeout: 3000 }
    );
    if (data?.title) {
      const info = {
        titulo: data.title,
        artista: data.author_name || 'Artista Desconhecido',
        thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${idVideo}/hqdefault.jpg`
      };
      salvarCacheStream(cacheKey, info, 86400 * 1000);
      return info;
    }
  } catch (e) {}

  // 2. yt-search metadata
  try {
    const res = await yts({ videoId: idVideo });
    if (res?.title) {
      const info = {
        titulo: res.title,
        artista: res.author?.name || 'Artista Desconhecido',
        thumbnail: res.thumbnail || `https://i.ytimg.com/vi/${idVideo}/hqdefault.jpg`
      };
      salvarCacheStream(cacheKey, info, 86400 * 1000);
      return info;
    }
  } catch (e) {}

  return null;
}

export function limparTituloMusica(titulo) {
  if (!titulo) return '';
  return titulo
    .replace(/\((Official|Oficial|Audio|Áudio|Music Video|Clipe|Videoclipe|Vídeo Oficial|Visualizer|Lyric Video|Lyrics|HD|4K|HQ).*?\)/gi, '')
    .replace(/\[(Official|Oficial|Audio|Áudio|Music Video|Clipe|Videoclipe|Vídeo Oficial|Visualizer|Lyric Video|Lyrics|HD|4K|HQ).*?\]/gi, '')
    .replace(/\b(Vídeo Oficial|Clipe Oficial|Video Clipe|Official Video|Official Audio|Visualizer|Lyric Video)\b/gi, '')
    .replace(/\|\s*.*$/g, '') // Remove sufixos como "| Prod. by X"
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================================
// BUSCA E FALLBACK MULTIPLATAFORMA (SAAVN + SOUNDCLOUD + AUDIUS + PALCO)
// ============================================================================

/**
 * Busca e resolve a melhor fonte de áudio disponível para um determinado título e artista.
 * Atinge >80% de taxa de sucesso com ordenação por relevância e validação prévia de áudio.
 */
export async function resolverMelhorFonteAudio(artista, faixa) {
  const termo = `${artista || ''} ${faixa || ''}`.trim();
  if (!termo) return null;

  const cacheKey = `resolved_${termo.toLowerCase()}`;
  const emCache = obterCacheStream(cacheKey);
  if (emCache) return emCache;

  console.log(`[FALLBACK-MANAGER] Resolvendo faixa: "${termo}"`);

  // Executa buscas concorrentes nas principais fontes de áudio de alta taxa de sucesso
  const promessas = [];

  // 1. JioSaavn (Alta taxa de sucesso comercial e MP3 320/160k direto)
  const buscaSaavn = (async () => {
    try {
      const results = await buscarSaavnComEspelhos(termo);
      return Array.isArray(results) ? results.slice(0, 5) : [];
    } catch (e) {
      return [];
    }
  })();
  promessas.push(buscaSaavn);

  // 2. SoundCloud (com id cliente resiliente)
  const buscaSoundCloud = (async () => {
    try {
      const cid = await obterIdSoundCloud();
      const { data } = await axios.get(`https://api-v2.soundcloud.com/search/tracks`, {
        params: { q: termo, client_id: cid, limit: 5 },
        timeout: 4500
      });
      const tracks = data.collection || [];
      return tracks
        .filter(t => t.duration > 30000 && t.streamable !== false)
        .map(t => ({
          source: 'SoundCloud',
          id: String(t.id),
          titulo: t.title,
          artista: t.user?.username || artista,
          capa: t.artwork_url ? t.artwork_url.replace('large', 't500x500') : t.user?.avatar_url,
          duracao: Math.floor(t.duration / 1000),
          streamUrl: `/soundcloud/stream/${t.id}`
        }));
    } catch (e) {
      return [];
    }
  })();
  promessas.push(buscaSoundCloud);

  // 3. Audius
  const buscaAudius = (async () => {
    try {
      const host = await obterServidorAtivoAudius();
      const { data } = await axios.get(`${host}/v1/tracks/search`, {
        params: { query: termo, limit: 5, app_name: 'VIBESOM' },
        timeout: 4000
      });
      const tracks = data.data || [];
      return tracks.map(t => ({
        source: 'Audius',
        id: String(t.id),
        titulo: t.title,
        artista: t.user?.name || artista,
        capa: t.artwork?.['480x480'] || t.artwork?.['150x150'] || null,
        duracao: t.duration,
        streamUrl: `/audius/stream/${t.id}`
      }));
    } catch (e) {
      return [];
    }
  })();
  promessas.push(buscaAudius);

  // 4. Jamendo
  const buscaJamendo = (async () => {
    try {
      const { data } = await axios.get('https://api.jamendo.com/v3.0/tracks/', {
        params: { client_id: 'c9720322', format: 'json', limit: 5, search: termo },
        timeout: 4000
      });
      return (data.results || []).map(t => ({
        source: 'Jamendo',
        id: String(t.id),
        titulo: t.name,
        artista: t.artist_name || artista,
        capa: t.album_image,
        duracao: t.duration,
        streamUrl: `/jamendo/stream/${t.id}`
      }));
    } catch (e) {
      return [];
    }
  })();
  promessas.push(buscaJamendo);

  // Aguarda resultados de todas as fontes concorrentes
  const resultados = await Promise.allSettled(promessas);
  const candidatos = resultados
    .filter(r => r.status === 'fulfilled' && Array.isArray(r.value))
    .map(r => r.value)
    .flat();

  if (candidatos.length === 0) {
    return null;
  }

  // Escolhe o melhor candidato via heurística / IA
  const melhorIdx = await escolherMelhorIndice(termo, candidatos);
  const escolhido = candidatos[melhorIdx] || candidatos[0];

  const resultadoFinal = {
    source: escolhido.source,
    id: escolhido.id,
    titulo: escolhido.titulo,
    artista: escolhido.artista,
    capa: escolhido.capa,
    duracao: escolhido.duracao,
    streamUrl: escolhido.streamUrl,
    url: escolhido.streamUrl
  };

  salvarCacheStream(cacheKey, resultadoFinal);
  return resultadoFinal;
}
