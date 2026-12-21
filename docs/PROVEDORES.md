# VibeSom provider registry

## Endpoints
- GET /plugins: catalog of providers grouped by metadata, audio, lyrics and scrobble.
- GET /plugins/lyrics?artista=...&faixa=...: returns plain and/or synchronized lyrics from LRCLIB. Optional: album and duracao.

## Integration status
The current audio resolver continues using existing provider implementations (JioSaavn, SoundCloud, Audius, Jamendo and other catalog routes). YouTube remains a metadata/discovery source and is not converted into a direct audio stream. NewPipe Extractor is not integrated until a real extractor service is connected and tested. Spotify and YouTube Music are not active integrations. Last.fm scrobbling and account linking are not implemented yet.

Keep provider credentials in the API deployment environment, never in the mobile app.
