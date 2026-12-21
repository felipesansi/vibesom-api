# VibeSom NewPipe Extractor

Serviço Java independente para resolver streams públicos suportados pelo NewPipe Extractor. A API Node/Vercel chama este serviço; o aplicativo continua em Expo/React Native e usa o player existente.

## Executar localmente

```bash
export NEWPIPE_SERVICE_TOKEN='gere-um-token-longo'
gradle :app:run
```

- `GET /health`
- `POST /resolve` com `Authorization: <NEWPIPE_SERVICE_TOKEN>` e JSON `{"url":"https://www.youtube.com/watch?v=VIDEO_ID"}`

## Docker / deploy

```bash
docker build -t vibesom-newpipe .
docker run -p 8080:8080 -e PORT=8080 -e NEWPIPE_SERVICE_TOKEN='gere-um-token-longo' vibesom-newpipe
```

Configure na VibeSom API:
- `NEWPIPE_EXTRACTOR_URL=https://seu-servico/resolve`
- `NEWPIPE_SERVICE_TOKEN=<mesmo token do serviço>`

A extração depende da disponibilidade do serviço de origem e pode falhar quando o provedor altera seu protocolo. Não suporta conteúdo privado, pago, com restrição de acesso ou DRM. URLs de stream são temporárias; não devem ser persistidas como links permanentes.

**Licença:** NewPipe Extractor é GPL-3.0. A distribuição deste serviço deve cumprir as obrigações da licença e manter os avisos de terceiros.
