package com.projectsolution.github;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads public information about a GitHub repository through the GitHub REST API, and nothing else.
 *
 * Safety:
 *  - Requests go only to {@code app.github.api-base} (https://api.github.com), built from a validated owner/name
 *    ({@link RepoUrl}); redirects are never followed automatically, and a redirect is honoured only when it stays on
 *    the same API base (GitHub uses one for renamed repositories).
 *  - Only metadata, the language breakdown, the file list, the README and up to three manifest files are read, each
 *    with a size cap and a timeout. Repository code is never downloaded as an archive, built or executed.
 *  - Private repositories are not inspected. The optional server token (GITHUB_TOKEN) only raises the rate limit; it
 *    is never sent to the browser, and a repository the token can see but that is private is still refused.
 *  - Results are cached per repository (15 minutes, failures 2 minutes) to stay inside GitHub's rate limit.
 * Every result lists the files that were actually read, so nothing is claimed about files that were not.
 */
@Service
public class GitHubInspector {
    public enum Status { PUBLIC_RETRIEVED, NOT_FOUND_OR_PRIVATE, PRIVATE_REQUIRES_AUTHORIZATION, RATE_LIMITED, UNAVAILABLE }

    private static final Logger log = LoggerFactory.getLogger(GitHubInspector.class);
    private static final int README_MAX = 300_000, MANIFEST_MAX = 200_000, JSON_MAX = 8_000_000, TREE_ENTRIES_MAX = 20_000;
    private static final Duration OK_TTL = Duration.ofMinutes(15), FAIL_TTL = Duration.ofMinutes(2);
    private static final int CACHE_MAX = 300;

    private final HttpClient http;
    private final JsonMapper json;
    private final String apiBase;
    private final String token;
    private final Duration timeout;
    private record Cached(Map<String, Object> result, Instant expires) {}
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public GitHubInspector(JsonMapper json, @Value("${app.github.api-base:https://api.github.com}") String apiBase,
                           @Value("${app.github.token:}") String token, @Value("${app.github.timeout-ms:6000}") long timeoutMs) {
        URI base = URI.create(apiBase.replaceAll("/+$", ""));
        boolean loopback = "localhost".equals(base.getHost()) || "127.0.0.1".equals(base.getHost());
        if (!"https".equals(base.getScheme()) && !("http".equals(base.getScheme()) && loopback))
            throw new IllegalStateException("app.github.api-base must be an https URL");
        this.json = json; this.apiBase = base.toString(); this.token = token == null ? "" : token.trim();
        this.timeout = Duration.ofMillis(Math.max(1000, timeoutMs));
        this.http = HttpClient.newBuilder().connectTimeout(this.timeout).followRedirects(HttpClient.Redirect.NEVER).build();
        if (this.token.isEmpty()) log.info("GitHub inspection without GITHUB_TOKEN: GitHub allows 60 requests per hour from this server.");
    }

    /** Inspection result for a validated repository address. Never throws for GitHub or network problems: the status says. */
    public Map<String, Object> inspect(RepoUrl repo) {
        String key = repo.cacheKey();
        Cached c = cache.get(key);
        if (c != null && c.expires().isAfter(Instant.now())) return c.result();
        Map<String, Object> result = fetch(repo);
        boolean ok = Status.PUBLIC_RETRIEVED.name().equals(result.get("status"));
        if (cache.size() >= CACHE_MAX) cache.entrySet().removeIf(e -> e.getValue().expires().isBefore(Instant.now()));
        if (cache.size() >= CACHE_MAX) cache.clear();
        cache.put(key, new Cached(result, Instant.now().plus(ok ? OK_TTL : FAIL_TTL)));
        return result;
    }

    /** Test hook. */
    public void clearCache() { cache.clear(); }

    // ------------------------------------------------------------------ HTTP

    private record Reply(int status, String body, Map<String, List<String>> headers) {
        String header(String name) { return headers.entrySet().stream().filter(e -> e.getKey().equalsIgnoreCase(name)).flatMap(e -> e.getValue().stream()).findFirst().orElse(null); }
    }
    private static final class Failure extends Exception {
        final Status status; final String message;
        Failure(Status status, String message) { super(message, null, false, false); this.status = status; this.message = message; }
    }

    private Reply get(String path, String accept, int maxBytes) throws Failure {
        String url = apiBase + path;
        for (int hop = 0; hop < 2; hop++) {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(timeout).header("Accept", accept)
                .header("User-Agent", "project-solution-repo-inspector").header("X-GitHub-Api-Version", "2022-11-28");
            if (!token.isEmpty()) b.header("Authorization", "Bearer " + token);
            HttpResponse<InputStream> r;
            try { r = http.send(b.GET().build(), HttpResponse.BodyHandlers.ofInputStream()); }
            catch (HttpTimeoutException e) { throw new Failure(Status.UNAVAILABLE, "GitHub did not answer in time. Please try again."); }
            catch (IOException e) { throw new Failure(Status.UNAVAILABLE, "GitHub could not be reached from our server. Please try again later."); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new Failure(Status.UNAVAILABLE, "The request was interrupted."); }
            int s = r.statusCode();
            if (s == 301 || s == 302 || s == 307) {
                close(r);
                String loc = r.headers().firstValue("Location").orElse("");
                if (!loc.startsWith(apiBase + "/")) throw new Failure(Status.NOT_FOUND_OR_PRIVATE, "The repository has moved to an address that cannot be inspected.");
                url = loc; continue;
            }
            String body;
            try (InputStream in = r.body()) {
                byte[] bytes = in.readNBytes(maxBytes + 1);
                body = new String(bytes, 0, Math.min(bytes.length, maxBytes), StandardCharsets.UTF_8);
            } catch (IOException e) { throw new Failure(Status.UNAVAILABLE, "The answer from GitHub was interrupted. Please try again."); }
            return new Reply(s, body, r.headers().map());
        }
        throw new Failure(Status.UNAVAILABLE, "GitHub redirected too many times.");
    }

    private static void close(HttpResponse<InputStream> r) { try { r.body().close(); } catch (IOException ignored) { } }

    /** Maps GitHub's error statuses; returns normally only for 2xx. */
    private static void check(Reply r, boolean repoLevel) throws Failure {
        int s = r.status();
        if (s >= 200 && s < 300) return;
        boolean limited = s == 429 || (s == 403 && "0".equals(r.header("x-ratelimit-remaining")));
        if (limited) {
            String reset = r.header("x-ratelimit-reset");
            String when = "";
            try { if (reset != null) when = " Try again in about " + Math.max(1, (Long.parseLong(reset) - Instant.now().getEpochSecond() + 59) / 60) + " minutes."; } catch (NumberFormatException ignored) { }
            throw new Failure(Status.RATE_LIMITED, "GitHub's request limit for our server has been reached." + when + " You can still submit the address; we will review it ourselves.");
        }
        if (repoLevel && (s == 404 || s == 403 || s == 401))
            throw new Failure(Status.NOT_FOUND_OR_PRIVATE, "This repository was not found. It may be private, deleted or misspelled. Private repositories cannot be read; you can still submit the address.");
        if (s == 451) throw new Failure(Status.UNAVAILABLE, "GitHub has blocked access to this repository.");
        throw new Failure(Status.UNAVAILABLE, "GitHub answered with an error (" + s + "). Please try again later.");
    }

    // ------------------------------------------------------------------ inspection

    @SuppressWarnings("unchecked")
    private Map<String, Object> fetch(RepoUrl repo) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("repository", Map.of("owner", repo.owner(), "name", repo.name(), "fullName", repo.fullName(), "url", repo.htmlUrl()));
        out.put("inspectedAt", Instant.now().toString());
        String base = "/repos/" + enc(repo.owner()) + "/" + enc(repo.name());
        Map<String, Object> meta;
        try {
            Reply r = get(base, "application/vnd.github+json", JSON_MAX);
            check(r, true);
            meta = json.readValue(r.body(), Map.class);
        } catch (Failure f) {
            return fail(out, f.status, f.message);
        } catch (RuntimeException e) {
            return fail(out, Status.UNAVAILABLE, "GitHub's answer could not be read. Please try again later.");
        }
        if (Boolean.TRUE.equals(meta.get("private")))
            return fail(out, Status.PRIVATE_REQUIRES_AUTHORIZATION, "This repository is private. We only read public repositories; share access with us directly on WhatsApp if you want it reviewed.");

        String branch = meta.get("default_branch") instanceof String s && !s.isBlank() ? s : "main";
        Map<String, Object> repository = new LinkedHashMap<>();
        repository.put("owner", repo.owner()); repository.put("name", str(meta.get("name"), repo.name(), 100));
        repository.put("fullName", str(meta.get("full_name"), repo.fullName(), 200)); repository.put("url", repo.htmlUrl());
        repository.put("description", str(meta.get("description"), null, 400)); repository.put("defaultBranch", RepoAnalysis.cap(branch, 100));
        repository.put("stars", meta.get("stargazers_count") instanceof Number n ? n.longValue() : 0L);
        repository.put("archived", Boolean.TRUE.equals(meta.get("archived"))); repository.put("fork", Boolean.TRUE.equals(meta.get("fork")));
        repository.put("sizeKb", meta.get("size") instanceof Number n ? n.longValue() : 0L);
        repository.put("pushedAt", str(meta.get("pushed_at"), null, 40));
        if (meta.get("license") instanceof Map<?, ?> lic) repository.put("license", str(lic.get("spdx_id"), null, 40));
        if (meta.get("topics") instanceof List<?> topics) repository.put("topics", topics.stream().limit(15).map(t -> RepoAnalysis.cap(String.valueOf(t), 40)).toList());
        out.put("repository", repository);

        List<String> notes = new ArrayList<>(), inspected = new ArrayList<>();
        inspected.add("Repository details");
        Map<String, Long> languages = new LinkedHashMap<>();
        try {
            Reply r = get(base + "/languages", "application/vnd.github+json", 200_000); check(r, false);
            ((Map<String, Object>) json.readValue(r.body(), Map.class)).forEach((k, v) -> { if (v instanceof Number n) languages.put(k, n.longValue()); });
            inspected.add("Language breakdown");
        } catch (Failure | RuntimeException e) { notes.add("The language breakdown could not be read."); if (e instanceof Failure f && f.status == Status.RATE_LIMITED) return partial(out, notes, inspected, f); }

        List<String> files = new ArrayList<>(), dirs = new ArrayList<>();
        boolean truncated = false;
        try {
            Reply r = get(base + "/git/trees/" + enc(branch) + "?recursive=1", "application/vnd.github+json", JSON_MAX); check(r, false);
            Map<String, Object> tree = json.readValue(r.body(), Map.class);
            truncated = Boolean.TRUE.equals(tree.get("truncated"));
            if (tree.get("tree") instanceof List<?> entries) {
                for (Object o : entries) {
                    if (files.size() + dirs.size() >= TREE_ENTRIES_MAX) { truncated = true; break; }
                    if (!(o instanceof Map<?, ?> e) || !(e.get("path") instanceof String p) || p.length() > 400) continue;
                    if ("tree".equals(e.get("type"))) dirs.add(p); else if ("blob".equals(e.get("type"))) files.add(p);
                }
            }
            inspected.add("File and folder list" + (truncated ? " (partial: very large repository)" : ""));
        } catch (Failure | RuntimeException e) {
            notes.add(files.isEmpty() && e instanceof Failure f && f.status == Status.UNAVAILABLE && f.message.contains("(409)") ? "The repository is empty." : "The file list could not be read.");
            if (e instanceof Failure f && f.status == Status.RATE_LIMITED) return partial(out, notes, inspected, f);
        }

        String readme = null;
        try {
            Reply r = get(base + "/readme", "application/vnd.github.raw+json", README_MAX);
            if (r.status() == 404) notes.add("The repository has no README.");
            else { check(r, false); readme = r.body(); inspected.add("README"); }
        } catch (Failure | RuntimeException e) { notes.add("The README could not be read."); }

        Map<String, String> manifests = new LinkedHashMap<>();
        for (String path : RepoAnalysis.manifestPaths(files, 3)) {
            try {
                Reply r = get(base + "/contents/" + encPath(path) + "?ref=" + enc(branch), "application/vnd.github.raw+json", MANIFEST_MAX);
                check(r, false); manifests.put(path, r.body()); inspected.add(path);
            } catch (Failure | RuntimeException e) { notes.add(path + " could not be read."); }
        }

        List<String> techs = RepoAnalysis.technologies(languages, files, manifests);
        out.put("status", Status.PUBLIC_RETRIEVED.name());
        out.put("message", notes.isEmpty() ? "Public repository details retrieved." : "Public repository details retrieved, with some parts unavailable.");
        out.put("languages", RepoAnalysis.languageShare(languages));
        out.put("technologies", techs);
        out.put("structure", RepoAnalysis.structure(files, dirs, truncated));
        out.put("readme", readme == null ? null : Map.of("excerpt", RepoAnalysis.readmeExcerpt(readme, 1500), "headings", RepoAnalysis.readmeHeadings(readme)));
        out.put("features", RepoAnalysis.readmeFeatures(readme));
        out.put("suggestions", RepoAnalysis.suggestions(meta, new LinkedHashSet<>(techs), files, dirs, readme, truncated));
        out.put("inspected", inspected);
        out.put("notes", notes);
        return out;
    }

    private static Map<String, Object> fail(Map<String, Object> out, Status status, String message) {
        out.put("status", status.name()); out.put("message", message); out.put("inspected", List.of()); return out;
    }
    private static Map<String, Object> partial(Map<String, Object> out, List<String> notes, List<String> inspected, Failure f) {
        out.put("status", f.status.name()); out.put("message", f.message); out.put("inspected", inspected); out.put("notes", notes); return out;
    }
    private static String str(Object o, String fallback, int max) { return o instanceof String s && !s.isBlank() ? RepoAnalysis.cap(RepoAnalysis.plain(s), max) : fallback; }
    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20"); }
    private static String encPath(String path) { return String.join("/", java.util.Arrays.stream(path.split("/")).map(GitHubInspector::enc).toList()); }
}
