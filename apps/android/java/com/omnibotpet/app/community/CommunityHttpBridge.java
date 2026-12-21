package com.omnibotpet.app.community;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Strict domain-allowlisted HTTPS bridge with manual redirect verification
 * and per-account encrypted credential injection. Pure Java for desktop JDK testing.
 */
public final class CommunityHttpBridge {
    public static final int DEFAULT_TIMEOUT_MS = 15000;
    public static final int MAX_REDIRECT_HOPS = 3;
    private static final int MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
    private static final Set<Integer> REDIRECT_STATUSES = new HashSet<>(Arrays.asList(301, 302, 303, 307, 308));
    private static final Map<String, List<String>> DEFAULT_ADAPTER_HOSTS = createDefaultAdapterHosts();

    private static Map<String, List<String>> createDefaultAdapterHosts() {
        Map<String, List<String>> map = new LinkedHashMap<>();
        map.put("miyoushe", Collections.unmodifiableList(Arrays.asList(
            "api-takumi.mihoyo.com",
            "api-takumi-record.mihoyo.com",
            "bbs-api.miyoushe.com",
            "passport-api.mihoyo.com",
            "act.mihoyo.com",
            "www.miyoushe.com",
            "user.mihoyo.com",
            "account.mihoyo.com",
            "bbs.mihoyo.com"
        )));
        map.put("kurobbs", Collections.unmodifiableList(Arrays.asList(
            "api.kurobbs.com",
            "www.kurobbs.com"
        )));
        map.put("skland", Collections.unmodifiableList(Arrays.asList(
            "zonai.skland.com",
            "as.hypergryph.com",
            "www.skland.com"
        )));
        map.put("nte", Collections.unmodifiableList(Arrays.asList(
            "bbs-api.tajiduo.com",
            "www.tajiduo.com",
            "tajiduo.com",
            "yh.wanmei.com",
            "user.laohu.com"
        )));
        return Collections.unmodifiableMap(map);
    }

    public static Map<String, List<String>> getDefaultAdapterHosts() {
        return DEFAULT_ADAPTER_HOSTS;
    }

    public static List<String> getAllowedHosts(String adapterId) {
        if (adapterId == null) return Collections.emptyList();
        List<String> hosts = DEFAULT_ADAPTER_HOSTS.get(adapterId);
        return hosts != null ? hosts : Collections.emptyList();
    }

    public interface Transport {
        TransportResponse execute(TransportRequest request) throws IOException;
    }

    public static final class TransportRequest {
        public final String url;
        public final String method;
        public final Map<String, String> headers;
        public final String body;
        public final int timeoutMs;

        public TransportRequest(String url, String method, Map<String, String> headers, String body, int timeoutMs) {
            this.url = url;
            this.method = method;
            this.headers = headers != null
                ? Collections.unmodifiableMap(new LinkedHashMap<>(headers))
                : Collections.emptyMap();
            this.body = body;
            this.timeoutMs = timeoutMs;
        }
    }

    public static final class TransportResponse {
        public final int status;
        public final Map<String, String> headers;
        public final String text;
        public final String url;

        public TransportResponse(int status, Map<String, String> headers, String text, String url) {
            this.status = status;
            this.headers = headers != null
                ? Collections.unmodifiableMap(new LinkedHashMap<>(headers))
                : Collections.emptyMap();
            this.text = text != null ? text : "";
            this.url = url != null ? url : "";
        }
    }

    public static final class Response {
        public final boolean ok;
        public final int status;
        public final Map<String, String> headers;
        public final String text;
        public final String url;

        public Response(boolean ok, int status, Map<String, String> headers, String text, String url) {
            this.ok = ok;
            this.status = status;
            this.headers = headers != null
                ? Collections.unmodifiableMap(new LinkedHashMap<>(headers))
                : Collections.emptyMap();
            this.text = text != null ? text : "";
            this.url = url != null ? url : "";
        }

        public String toJson() {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", ok);
            out.put("status", status);
            out.put("headers", headers);
            out.put("text", text);
            out.put("url", url);
            return MiniJson.stringify(out);
        }
    }

    /** Default HttpURLConnection transport with redirects disabled and 15s timeouts. */
    public static final class HttpUrlConnectionTransport implements Transport {
        @Override
        public TransportResponse execute(TransportRequest req) throws IOException {
            HttpURLConnection conn = (HttpURLConnection) new URL(req.url).openConnection();
            try {
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(req.timeoutMs);
                conn.setReadTimeout(req.timeoutMs);
                conn.setUseCaches(false);
                conn.setRequestMethod(req.method);
                for (Map.Entry<String, String> entry : req.headers.entrySet()) {
                    conn.setRequestProperty(entry.getKey(), entry.getValue());
                }
                if (req.body != null && !"GET".equals(req.method) && !"HEAD".equals(req.method)) {
                    byte[] payload = req.body.getBytes(StandardCharsets.UTF_8);
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(payload.length);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                        os.flush();
                    }
                }
                int status = conn.getResponseCode();
                InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                String body = readCappedUtf8(stream, MAX_RESPONSE_BYTES);
                Map<String, String> respHeaders = new LinkedHashMap<>();
                for (Map.Entry<String, List<String>> entry : conn.getHeaderFields().entrySet()) {
                    if (entry.getKey() == null || entry.getValue() == null || entry.getValue().isEmpty()) {
                        continue;
                    }
                    StringBuilder joined = new StringBuilder();
                    for (int i = 0; i < entry.getValue().size(); i++) {
                        if (i > 0) joined.append(", ");
                        joined.append(entry.getValue().get(i));
                    }
                    respHeaders.put(entry.getKey(), joined.toString());
                }
                return new TransportResponse(status, respHeaders, body, conn.getURL().toString());
            } finally {
                conn.disconnect();
            }
        }
    }

    private final CredentialVault vault;
    private final Transport transport;
    private final Map<String, List<String>> adapterHosts;
    private final int timeoutMs;

    public CommunityHttpBridge(CredentialVault vault) {
        this(vault, new HttpUrlConnectionTransport(), DEFAULT_ADAPTER_HOSTS, DEFAULT_TIMEOUT_MS);
    }

    public CommunityHttpBridge(CredentialVault vault, Transport transport) {
        this(vault, transport, DEFAULT_ADAPTER_HOSTS, DEFAULT_TIMEOUT_MS);
    }

    public CommunityHttpBridge(
        CredentialVault vault,
        Transport transport,
        Map<String, List<String>> adapterHosts,
        int timeoutMs
    ) {
        this.vault = vault;
        this.transport = transport != null ? transport : new HttpUrlConnectionTransport();
        this.adapterHosts = adapterHosts != null ? adapterHosts : DEFAULT_ADAPTER_HOSTS;
        this.timeoutMs = timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
    }

    public static boolean isAllowedUrl(List<String> allowedHosts, String rawUrl) {
        if (allowedHosts == null || allowedHosts.isEmpty() || rawUrl == null) {
            return false;
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || hasControlChars(trimmed) || trimmed.indexOf('\\') >= 0) {
            return false;
        }
        URI uri;
        try {
            uri = new URI(trimmed);
        } catch (Exception e) {
            return false;
        }
        String scheme = uri.getScheme();
        if (scheme == null || !"https".equalsIgnoreCase(scheme)) {
            return false;
        }
        if (uri.getRawUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) {
            return false;
        }
        String host = uri.getHost();
        if (host == null || host.isEmpty()) {
            return false;
        }
        String normalizedHost = host.toLowerCase(Locale.ROOT);
        for (String candidate : allowedHosts) {
            if (candidate != null && normalizedHost.equals(candidate.trim().toLowerCase(Locale.ROOT))) {
                return true;
            }
        }
        return false;
    }

    public static String resolveAndValidateRedirect(
        List<String> allowedHosts,
        String currentUrl,
        String locationHeader
    ) {
        if (locationHeader == null) {
            throw new SecurityException("Empty redirect Location header");
        }
        String loc = locationHeader.trim();
        if (loc.isEmpty() || hasControlChars(loc) || loc.indexOf('\\') >= 0) {
            throw new SecurityException("Invalid redirect Location header");
        }
        if (!isAllowedUrl(allowedHosts, currentUrl)) {
            throw new SecurityException("Current URL is not allowed for adapter");
        }
        URI resolved;
        try {
            URI base = new URI(currentUrl.trim());
            resolved = base.resolve(loc);
        } catch (Exception e) {
            throw new SecurityException("Malformed redirect URL");
        }
        String target = resolved.toString();
        if (!isAllowedUrl(allowedHosts, target)) {
            throw new SecurityException("Blocked redirect to disallowed or non-HTTPS host");
        }
        return target;
    }

    public Response request(
        String adapterId,
        String url,
        String method,
        Map<String, String> headers,
        String body,
        String accountId
    ) throws IOException {
        List<String> allowed = adapterHosts.get(adapterId);
        if (allowed == null || allowed.isEmpty()) {
            throw new SecurityException("Adapter is not registered: " + String.valueOf(adapterId));
        }
        if (!isAllowedUrl(allowed, url)) {
            throw new SecurityException("Host not allowed for adapter \"" + adapterId + "\"");
        }
        String currentUrl = url.trim();
        String currentHost = extractHost(currentUrl);
        String currentMethod = sanitizeMethod(method);
        Map<String, String> currentHeaders = sanitizeHeaders(headers);
        String currentBody = body;

        Map<String, Object> accountSecret = loadAccountSecret(adapterId, accountId);
        injectAccountHeaders(currentHeaders, currentUrl, accountSecret);

        for (int hop = 0; ; hop++) {
            TransportRequest req = new TransportRequest(
                currentUrl,
                currentMethod,
                currentHeaders,
                ("GET".equals(currentMethod) || "HEAD".equals(currentMethod)) ? null : currentBody,
                timeoutMs
            );
            TransportResponse res = transport.execute(req);
            int status = res.status;
            String location = REDIRECT_STATUSES.contains(status)
                ? getHeaderCaseInsensitive(res.headers, "location")
                : null;
            if (location != null && !location.trim().isEmpty()) {
                // Validate redirect target BEFORE advancing or sending any credentials.
                String safeNext = resolveAndValidateRedirect(allowed, currentUrl, location);
                if (hop >= MAX_REDIRECT_HOPS) {
                    throw new IOException("Too many redirects (max " + MAX_REDIRECT_HOPS + ")");
                }
                if ((status == 303 && !"HEAD".equals(currentMethod))
                    || ((status == 301 || status == 302) && "POST".equals(currentMethod))) {
                    currentMethod = "GET";
                    currentBody = null;
                    removeHeaderCaseInsensitive(currentHeaders, "content-type");
                    removeHeaderCaseInsensitive(currentHeaders, "content-length");
                }
                String nextHost = extractHost(safeNext);
                if (!nextHost.equals(currentHost)) {
                    // Never forward Authorization or prior host cookies across distinct domains.
                    removeHeaderCaseInsensitive(currentHeaders, "authorization");
                    removeHeaderCaseInsensitive(currentHeaders, "cookie");
                    injectScopedCookieOnly(currentHeaders, safeNext, accountSecret);
                    currentHost = nextHost;
                }
                currentUrl = safeNext;
                continue;
            }
            boolean ok = status >= 200 && status < 300;
            String finalUrl = (res.url != null && !res.url.isEmpty()) ? res.url : currentUrl;
            return new Response(ok, status, res.headers, res.text, finalUrl);
        }
    }

    public String requestJson(String reqJson) {
        try {
            Object parsed = MiniJson.parse(reqJson);
            if (!(parsed instanceof Map)) {
                throw new IllegalArgumentException("Request payload must be a JSON object");
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> obj = (Map<String, Object>) parsed;
            String adapterId = asString(obj.get("adapterId"));
            String url = asString(obj.get("url"));
            String method = asString(obj.get("method"));
            String body = obj.containsKey("body") && obj.get("body") != null ? String.valueOf(obj.get("body")) : null;
            String accountId = asString(obj.get("accountId"));
            Map<String, String> headers = new LinkedHashMap<>();
            Object rawHeaders = obj.get("headers");
            if (rawHeaders instanceof Map) {
                for (Map.Entry<?, ?> entry : ((Map<?, ?>) rawHeaders).entrySet()) {
                    if (entry.getKey() != null && entry.getValue() != null) {
                        headers.put(String.valueOf(entry.getKey()), String.valueOf(entry.getValue()));
                    }
                }
            }
            return request(adapterId, url, method, headers, body, accountId).toJson();
        } catch (SecurityException e) {
            return errorJson("HOST_NOT_ALLOWED", e.getMessage());
        } catch (IOException e) {
            String msg = e.getMessage() != null ? e.getMessage() : "IO error";
            String code = msg.startsWith("Too many redirects") ? "TOO_MANY_REDIRECTS" : "NETWORK_ERROR";
            return errorJson(code, msg);
        } catch (Exception e) {
            return errorJson("REQUEST_ERROR", e.getMessage() != null ? e.getMessage() : "Request failed");
        }
    }

    private Map<String, Object> loadAccountSecret(String adapterId, String accountId) throws IOException {
        if (vault == null || accountId == null || accountId.isEmpty()) {
            return null;
        }
        try {
            String raw = vault.get(adapterId, accountId);
            if (raw == null || raw.trim().isEmpty()) {
                return null;
            }
            Object parsed = MiniJson.parse(raw);
            if (parsed instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> map = (Map<String, Object>) parsed;
                return map;
            }
            return null;
        } catch (IllegalArgumentException e) {
            throw new SecurityException(e.getMessage(), e);
        } catch (Exception e) {
            throw new IOException("Unable to read encrypted credentials from vault", e);
        }
    }

    private static void injectAccountHeaders(
        Map<String, String> headers,
        String url,
        Map<String, Object> secret
    ) {
        if (secret == null) return;
        if (!hasHeaderCaseInsensitive(headers, "cookie")) {
            String cookieHeader = pickCookieForUrl(secret, url);
            if (cookieHeader != null && !cookieHeader.isEmpty() && !hasControlChars(cookieHeader)) {
                headers.put("Cookie", cookieHeader);
            }
        }
        if (!hasHeaderCaseInsensitive(headers, "authorization")) {
            String auth = asString(secret.get("authorization"));
            if (auth != null && !auth.isEmpty() && !hasControlChars(auth)) {
                headers.put("Authorization", auth);
            }
        }
    }

    private static void injectScopedCookieOnly(
        Map<String, String> headers,
        String url,
        Map<String, Object> secret
    ) {
        if (secret == null || !(secret.get("cookiesByHost") instanceof Map)) {
            return;
        }
        String cookieHeader = pickCookieForUrl(secret, url);
        if (cookieHeader != null && !cookieHeader.isEmpty() && !hasControlChars(cookieHeader)) {
            headers.put("Cookie", cookieHeader);
        }
    }

    private static String extractHost(String url) {
        try {
            String host = new URI(url).getHost();
            return host != null ? host.toLowerCase(Locale.ROOT) : "";
        } catch (Exception e) {
            return "";
        }
    }

    private static String pickCookieForUrl(Map<String, Object> secret, String url) {
        if (secret.containsKey("cookiesByHost")) {
            Object byHost = secret.get("cookiesByHost");
            if (!(byHost instanceof Map)) {
                return null;
            }
            String lower = extractHost(url);
            if (lower.isEmpty()) {
                return null;
            }
            Object exact = ((Map<?, ?>) byHost).get(lower);
            if (exact != null && !String.valueOf(exact).trim().isEmpty()) {
                return String.valueOf(exact).trim();
            }
            // Never fall back to a merged cross-host cookie when cookiesByHost is present.
            return null;
        }
        // Legacy fallback solely for vault entries that predate cookiesByHost.
        String cookie = asString(secret.get("cookie"));
        if (cookie != null && !cookie.trim().isEmpty()) {
            return cookie.trim();
        }
        String cookieHeader = asString(secret.get("cookieHeader"));
        if (cookieHeader != null && !cookieHeader.trim().isEmpty()) {
            return cookieHeader.trim();
        }
        return null;
    }

    private static String errorJson(String code, String message) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", false);
        out.put("status", 0);
        out.put("code", code);
        out.put("error", message != null ? message : code);
        out.put("headers", Collections.emptyMap());
        out.put("text", "");
        out.put("url", "");
        return MiniJson.stringify(out);
    }

    private static String sanitizeMethod(String method) {
        if (method == null || method.trim().isEmpty()) return "GET";
        String upper = method.trim().toUpperCase(Locale.ROOT);
        if (hasControlChars(upper) || !upper.matches("^[A-Z]+$")) {
            throw new IllegalArgumentException("Invalid HTTP method");
        }
        return upper;
    }

    private static Map<String, String> sanitizeHeaders(Map<String, String> input) {
        Map<String, String> out = new LinkedHashMap<>();
        if (input == null) return out;
        for (Map.Entry<String, String> entry : input.entrySet()) {
            String k = entry.getKey();
            String v = entry.getValue();
            if (k == null || v == null) continue;
            if (hasControlChars(k) || hasControlChars(v)) {
                throw new IllegalArgumentException("Header contains illegal control characters");
            }
            out.put(k, v);
        }
        return out;
    }

    private static boolean hasHeaderCaseInsensitive(Map<String, String> headers, String target) {
        for (String key : headers.keySet()) {
            if (key != null && key.equalsIgnoreCase(target)) return true;
        }
        return false;
    }

    private static String getHeaderCaseInsensitive(Map<String, String> headers, String target) {
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(target)) {
                return entry.getValue();
            }
        }
        return null;
    }

    private static void removeHeaderCaseInsensitive(Map<String, String> headers, String target) {
        List<String> toRemove = new ArrayList<>();
        for (String key : headers.keySet()) {
            if (key != null && key.equalsIgnoreCase(target)) {
                toRemove.add(key);
            }
        }
        for (String key : toRemove) {
            headers.remove(key);
        }
    }

    private static boolean hasControlChars(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c < 0x20 || c == 0x7f) return true;
        }
        return false;
    }

    private static String asString(Object v) {
        return v instanceof String ? (String) v : null;
    }

    private static String readCappedUtf8(InputStream is, int maxBytes) throws IOException {
        if (is == null) return "";
        try (InputStream in = is; ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int read;
            while ((read = in.read(buf)) != -1) {
                if (bos.size() + read > maxBytes) {
                    throw new IOException("Response body exceeded " + maxBytes + " bytes");
                }
                bos.write(buf, 0, read);
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** Minimal zero-dependency RFC 8259 JSON parser/serializer for pure-JVM bridge code. */
    static final class MiniJson {
        private final String src;
        private int pos;

        private MiniJson(String src) {
            this.src = src;
        }

        static Object parse(String raw) {
            if (raw == null) throw new IllegalArgumentException("JSON input is null");
            MiniJson p = new MiniJson(raw);
            p.skipWs();
            Object val = p.readValue();
            p.skipWs();
            if (p.pos != p.src.length()) {
                throw new IllegalArgumentException("Unexpected trailing JSON content");
            }
            return val;
        }

        static String stringify(Object value) {
            StringBuilder sb = new StringBuilder();
            writeValue(sb, value);
            return sb.toString();
        }

        private static void writeValue(StringBuilder sb, Object value) {
            if (value == null) {
                sb.append("null");
            } else if (value instanceof Boolean || value instanceof Number) {
                sb.append(value.toString());
            } else if (value instanceof String) {
                writeString(sb, (String) value);
            } else if (value instanceof Map) {
                sb.append('{');
                boolean first = true;
                for (Map.Entry<?, ?> entry : ((Map<?, ?>) value).entrySet()) {
                    if (!first) sb.append(',');
                    first = false;
                    writeString(sb, String.valueOf(entry.getKey()));
                    sb.append(':');
                    writeValue(sb, entry.getValue());
                }
                sb.append('}');
            } else if (value instanceof List) {
                sb.append('[');
                boolean first = true;
                for (Object item : (List<?>) value) {
                    if (!first) sb.append(',');
                    first = false;
                    writeValue(sb, item);
                }
                sb.append(']');
            } else {
                writeString(sb, String.valueOf(value));
            }
        }

        private static void writeString(StringBuilder sb, String s) {
            sb.append('"');
            for (int i = 0; i < s.length(); i++) {
                char c = s.charAt(i);
                switch (c) {
                    case '"': sb.append("\\\""); break;
                    case '\\': sb.append("\\\\"); break;
                    case '\b': sb.append("\\b"); break;
                    case '\f': sb.append("\\f"); break;
                    case '\n': sb.append("\\n"); break;
                    case '\r': sb.append("\\r"); break;
                    case '\t': sb.append("\\t"); break;
                    default:
                        if (c < 0x20 || c == '\u2028' || c == '\u2029') {
                            sb.append(String.format("\\u%04x", (int) c));
                        } else {
                            sb.append(c);
                        }
                }
            }
            sb.append('"');
        }

        private void skipWs() {
            while (pos < src.length()) {
                char c = src.charAt(pos);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') pos++;
                else break;
            }
        }

        private Object readValue() {
            skipWs();
            if (pos >= src.length()) throw new IllegalArgumentException("Unexpected end of JSON");
            char c = src.charAt(pos);
            if (c == '{') return readObject();
            if (c == '[') return readArray();
            if (c == '"') return readString();
            if (c == 't' && src.startsWith("true", pos)) { pos += 4; return Boolean.TRUE; }
            if (c == 'f' && src.startsWith("false", pos)) { pos += 5; return Boolean.FALSE; }
            if (c == 'n' && src.startsWith("null", pos)) { pos += 4; return null; }
            if (c == '-' || (c >= '0' && c <= '9')) return readNumber();
            throw new IllegalArgumentException("Unexpected JSON token at " + pos);
        }

        private Map<String, Object> readObject() {
            pos++; // '{'
            Map<String, Object> map = new LinkedHashMap<>();
            skipWs();
            if (pos < src.length() && src.charAt(pos) == '}') {
                pos++;
                return map;
            }
            while (true) {
                skipWs();
                if (pos >= src.length() || src.charAt(pos) != '"') {
                    throw new IllegalArgumentException("Expected JSON object key string");
                }
                String key = readString();
                skipWs();
                if (pos >= src.length() || src.charAt(pos) != ':') {
                    throw new IllegalArgumentException("Expected ':' after JSON key");
                }
                pos++;
                Object val = readValue();
                map.put(key, val);
                skipWs();
                if (pos >= src.length()) throw new IllegalArgumentException("Unterminated JSON object");
                char sep = src.charAt(pos++);
                if (sep == '}') return map;
                if (sep != ',') throw new IllegalArgumentException("Expected ',' or '}' in JSON object");
            }
        }

        private List<Object> readArray() {
            pos++; // '['
            List<Object> list = new ArrayList<>();
            skipWs();
            if (pos < src.length() && src.charAt(pos) == ']') {
                pos++;
                return list;
            }
            while (true) {
                list.add(readValue());
                skipWs();
                if (pos >= src.length()) throw new IllegalArgumentException("Unterminated JSON array");
                char sep = src.charAt(pos++);
                if (sep == ']') return list;
                if (sep != ',') throw new IllegalArgumentException("Expected ',' or ']' in JSON array");
            }
        }

        private String readString() {
            pos++; // '"'
            StringBuilder sb = new StringBuilder();
            while (pos < src.length()) {
                char c = src.charAt(pos++);
                if (c == '"') return sb.toString();
                if (c == '\\') {
                    if (pos >= src.length()) throw new IllegalArgumentException("Unterminated escape sequence");
                    char esc = src.charAt(pos++);
                    switch (esc) {
                        case '"': sb.append('"'); break;
                        case '\\': sb.append('\\'); break;
                        case '/': sb.append('/'); break;
                        case 'b': sb.append('\b'); break;
                        case 'f': sb.append('\f'); break;
                        case 'n': sb.append('\n'); break;
                        case 'r': sb.append('\r'); break;
                        case 't': sb.append('\t'); break;
                        case 'u':
                            if (pos + 4 > src.length()) throw new IllegalArgumentException("Invalid unicode escape");
                            sb.append((char) Integer.parseInt(src.substring(pos, pos + 4), 16));
                            pos += 4;
                            break;
                        default:
                            throw new IllegalArgumentException("Invalid escape character");
                    }
                } else {
                    sb.append(c);
                }
            }
            throw new IllegalArgumentException("Unterminated JSON string");
        }

        private Number readNumber() {
            int start = pos;
            if (src.charAt(pos) == '-') pos++;
            while (pos < src.length() && Character.isDigit(src.charAt(pos))) pos++;
            boolean isFloat = false;
            if (pos < src.length() && src.charAt(pos) == '.') {
                isFloat = true;
                pos++;
                while (pos < src.length() && Character.isDigit(src.charAt(pos))) pos++;
            }
            if (pos < src.length() && (src.charAt(pos) == 'e' || src.charAt(pos) == 'E')) {
                isFloat = true;
                pos++;
                if (pos < src.length() && (src.charAt(pos) == '+' || src.charAt(pos) == '-')) pos++;
                while (pos < src.length() && Character.isDigit(src.charAt(pos))) pos++;
            }
            String token = src.substring(start, pos);
            return isFloat ? Double.valueOf(token) : Long.valueOf(token);
        }
    }
}
