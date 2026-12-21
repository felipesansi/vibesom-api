package br.com.vibesom.newpipe;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.StreamingService;
import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.StreamExtractor;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;

public final class Main {
    private static final Gson JSON = new Gson();
    private static final OkHttpClient HTTP = new OkHttpClient.Builder()
            .followRedirects(true).followSslRedirects(true)
            .callTimeout(java.time.Duration.ofSeconds(20)).build();

    public static void main(String[] args) throws Exception {
        String token = System.getenv("NEWPIPE_SERVICE_TOKEN");
        if (token == null || token.isBlank()) throw new IllegalStateException("NEWPIPE_SERVICE_TOKEN obrigatório");
        NewPipe.init(new Downloader() {
            @Override public org.schabi.newpipe.extractor.downloader.Response execute(org.schabi.newpipe.extractor.downloader.Request request)
                    throws IOException, ReCaptchaException {
                Request.Builder builder = new Request.Builder().url(request.url());
                request.headers().forEach((key, values) -> values.forEach(value -> builder.addHeader(key, value)));
                String method = request.httpMethod();
                byte[] body = request.dataToSend();
                Request okhttpRequest = builder.method(method,
                        method.equals("GET") || method.equals("HEAD") ? null
                                : okhttp3.RequestBody.create(body == null ? new byte[0] : body, null)).build();
                try (Response response = HTTP.newCall(okhttpRequest).execute()) {
                    Map<String, List<String>> headers = response.headers().toMultimap();
                    String text = response.body() == null ? "" : response.body().string();
                    return new org.schabi.newpipe.extractor.downloader.Response(response.code(), response.message(), headers, text,
                            response.request().url().toString());
                }
            }
        });

        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);
        server.setExecutor(Executors.newFixedThreadPool(8));
        server.createContext("/health", exchange -> send(exchange, 200, "{\"status\":\"ok\",\"extractor\":\"NewPipe v0.27.2\"}"));
        server.createContext("/resolve", exchange -> {
            if (!"POST".equals(exchange.getRequestMethod())) { send(exchange, 405, "{\"erro\":\"Método não permitido\"}"); return; }
            if (!token.equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
                send(exchange, 401, "{\"erro\":\"Não autorizado\"}"); return;
            }
            try {
                JsonObject input = JSON.fromJson(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8), JsonObject.class);
                String url = input == null || !input.has("url") ? "" : input.get("url").getAsString();
                URI parsed = URI.create(url);
                if (!"https".equalsIgnoreCase(parsed.getScheme()) || parsed.getHost() == null
                        || !(parsed.getHost().equalsIgnoreCase("youtube.com")
                        || parsed.getHost().endsWith(".youtube.com")
                        || parsed.getHost().equalsIgnoreCase("youtu.be")
                        || parsed.getHost().equalsIgnoreCase("soundcloud.com")
                        || parsed.getHost().endsWith(".soundcloud.com"))) {
                    send(exchange, 400, "{\"erro\":\"URL não suportada\"}"); return;
                }
                StreamingService service = NewPipe.getServiceByUrl(url);
                StreamExtractor extractor = service.getStreamExtractor(url);
                extractor.fetchPage();
                List<AudioStream> streams = extractor.getAudioStreams();
                if (streams == null || streams.isEmpty()) { send(exchange, 404, "{\"erro\":\"Nenhum stream de áudio disponível\"}"); return; }
                AudioStream selected = streams.stream().filter(AudioStream::isUrl)
                        .max(java.util.Comparator.comparingInt(AudioStream::getAverageBitrate))
                        .orElse(streams.stream().filter(AudioStream::isUrl).findFirst().orElse(null));
                if (selected == null) { send(exchange, 404, "{\"erro\":\"A fonte não forneceu URL direta de áudio\"}"); return; }
                JsonObject output = new JsonObject();
                output.addProperty("source", service.getServiceInfo().getName());
                output.addProperty("url", selected.getContent());
                output.addProperty("streamUrl", selected.getContent());
                output.addProperty("titulo", extractor.getName());
                output.addProperty("artista", extractor.getUploaderName());
                output.addProperty("bitrate", selected.getAverageBitrate());
                output.addProperty("format", selected.getFormat() == null ? "" : selected.getFormat().getName());
                output.addProperty("expiresAt", System.currentTimeMillis() + 5 * 60 * 1000L);
                send(exchange, 200, JSON.toJson(output));
            } catch (Exception error) {
                JsonObject output = new JsonObject();
                output.addProperty("erro", "Não foi possível extrair o stream");
                output.addProperty("detalhes", error.getMessage() == null ? "Falha de extração" : error.getMessage());
                send(exchange, 502, JSON.toJson(output));
            }
        });
        server.start();
    }

    private static void send(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (var output = exchange.getResponseBody()) { output.write(bytes); }
    }
}
