import 'dotenv/config'
import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import rotasPesquisa from "./src/routes/pesquisa.js";
import rotasTransmissao from "./src/routes/transmissao.js";
import rotasAudius from './src/routes/audius.js';
import rotasSoundCloud from './src/routes/soundcloud.js';
import rotasJamendo from './src/routes/jamendo.js';
import rotasArchive from './src/routes/archive.js';
import rotasMixcloud from './src/routes/mixcloud.js';
import rotasHearThis from './src/routes/hearthis.js';
import rotasBandcamp from './src/routes/bandcamp.js';
import rotasDailymotion from './src/routes/dailymotion.js';
import rotasVideo from './src/routes/video.js';
import rotasSaavn from './src/routes/saavn.js';
import rotasPalco from './src/routes/palco.js';
import rotasYoutube from './src/routes/youtube.js';
import rotasMusicBrainz from './src/routes/MusicBrainz.js';
import rotasResolver from './src/routes/resolver.js';
import rotasArtists from './src/routes/artists.js';
import rotasPlugins from './src/routes/plugins.js';

const servidor = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers.x-soundcloud-access-token'
      ],
      censor: '[REDACTED]'
    }
  },
  trustProxy: true
})

servidor.setErrorHandler((erro, requisicao, resposta) => {
  const statusCode = Number.isInteger(erro.statusCode) && erro.statusCode >= 400 && erro.statusCode <= 599
    ? erro.statusCode
    : 500;

  if (statusCode >= 500) {
    requisicao.log.error({ err: erro }, 'Erro ao processar requisição');
  } else {
    requisicao.log.warn({ err: erro }, 'Requisição rejeitada');
  }

  return resposta.status(statusCode).send({
    erro: statusCode >= 500 ? 'Erro interno do servidor' : erro.message
  });
})

servidor.setNotFoundHandler((requisicao, resposta) => {
  return resposta.status(404).send({ erro: 'Rota não encontrada' });
})

// Configuração do Swagger
servidor.register(swagger, {
  openapi: {
    openapi: '3.0.3',
    info: {
      title: 'VibeSom API',
      description: 'API para busca, streaming de músicas de múltiplas plataformas, gerenciamento de artistas seguidos e novos lançamentos',
      version: '1.1.0'
    },
    servers: [
      {
        url: '/',
        description: 'Servidor atual'
      }
    ],
    tags: [
      { name: 'Geral', description: 'Rotas gerais da API' },
      { name: 'Busca', description: 'Rotas de busca de músicas' },
      { name: 'Artista', description: 'Perfis, discografias, seguir artistas e novos lançamentos' },
      { name: 'Streaming', description: 'Rotas de streaming de músicas' },
      { name: 'SoundCloud', description: 'Rotas específicas do SoundCloud' },
      { name: 'Audius', description: 'Rotas específicas do Audius' },
      { name: 'Jamendo', description: 'Rotas específicas do Jamendo' },
      { name: 'Archive', description: 'Rotas específicas do Internet Archive' },
      { name: 'Mixcloud', description: 'Rotas específicas do Mixcloud' },
      { name: 'HearThis', description: 'Rotas específicas do HearThis.at' },
      { name: 'Dailymotion', description: 'Rotas específicas do Dailymotion' },
      { name: 'Bandcamp', description: 'Rotas específicas do Bandcamp' },
      { name: 'Palco MP3', description: 'Rotas específicas do Palco MP3' },
      { name: 'Saavn', description: 'Rotas específicas do Saavn' },
      { name: 'YouTube', description: 'Busca e stream direto do YouTube com fallback' }
    ]
  }
})

// Habilita CORS completo para React Native e Web
servidor.register(cors, {
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Range", "x-user-id", "user-id", "x-user-email", "x-soundcloud-access-token", "Accept"],
  exposedHeaders: ["Content-Range", "Content-Length", "Accept-Ranges"]
})

// Rota raiz para teste
servidor.get('/', {
  schema: {
    description: 'Verifica o status da API',
    tags: ['Geral'],
    response: {
      200: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          versao: { type: 'string' }
        }
      }
    }
  }
}, async () => {
  return { status: "VibeSom API Online", versao: "1.2.0" }
})

servidor.register(rotasPesquisa)
servidor.register(rotasTransmissao)
servidor.register(rotasAudius)
servidor.register(rotasSoundCloud)
servidor.register(rotasJamendo)
servidor.register(rotasArchive)
servidor.register(rotasMixcloud)
servidor.register(rotasHearThis)
servidor.register(rotasBandcamp)
servidor.register(rotasDailymotion)
servidor.register(rotasMusicBrainz)
servidor.register(rotasVideo)
servidor.register(rotasSaavn)
servidor.register(rotasPalco)
servidor.register(rotasYoutube)
servidor.register(rotasResolver)
servidor.register(rotasArtists)
servidor.register(rotasPlugins)

/*
 * A documentação é registrada depois de todas as rotas para garantir
 * que o documento OpenAPI reflita a API efetivamente carregada.
 */
servidor.get('/openapi.json', async (requisicao, resposta) => {
  try {
    const documento = servidor.swagger();
    const json = JSON.stringify(documento);
    JSON.parse(json);

    return resposta
      .type('application/json; charset=utf-8')
      .send(json);
  } catch (erro) {
    requisicao.log.error({ err: erro }, 'Falha ao gerar a especificação OpenAPI');
    return resposta.status(500).send({
      erro: 'Não foi possível gerar a documentação OpenAPI.'
    });
  }
});

servidor.register(swaggerUi, {
  routePrefix: '/docs',
  uiConfig: {
    url: '/openapi.json',
    docExpansion: 'full',
    deepLinking: false
  },
  staticCSP: true,
  transformStaticCSP: (header) => header
});


// Para rodar localmente ou em serviços como Render/Railway
const porta = process.env.PORT || 3333;

if (process.env.VERCEL) {
  // Export para o Vercel (opcional, já que está usando serverless lá)
  servidor.log.info('Rodando em modo Vercel');
} else {
  servidor.listen({
    port: porta,
    host: '0.0.0.0'
  }).then((endereco) => {
    servidor.log.info(`Servidor rodando em: ${endereco}`);
  }).catch((erro) => {
    servidor.log.fatal({ err: erro }, 'Não foi possível iniciar o servidor');
    process.exitCode = 1;
  });
}

// Export para o Vercel
export default async (requisicao, resposta) => {
  await servidor.ready();
  servidor.server.emit('request', requisicao, resposta);
}
