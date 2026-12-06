package com.projectsolution.github;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A public GitHub repository address, reduced to owner and name.
 *
 * The address a student types is never fetched. It is parsed, checked against github.com, and only the two validated
 * path segments are used to build requests to the fixed GitHub API base. That is what rules out server-side request
 * forgery: no host, port, path, query or credentials from the user ever reach an outgoing request.
 */
public record RepoUrl(String owner, String name) {
    private static final Pattern OWNER = Pattern.compile("[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})");
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9._-]{1,100}");

    public static final class Invalid extends RuntimeException {
        public Invalid(String message) { super(message); }
    }

    public String fullName() { return owner + "/" + name; }
    public String htmlUrl() { return "https://github.com/" + owner + "/" + name; }
    String cacheKey() { return fullName().toLowerCase(Locale.ROOT); }

    public static RepoUrl parse(String raw) {
        if (raw == null || raw.isBlank()) throw new Invalid("Enter your GitHub repository address.");
        String s = raw.trim();
        if (s.length() > 300) throw new Invalid("That address is too long to be a GitHub repository.");
        if (s.startsWith("git@") || s.startsWith("ssh://")) throw new Invalid("Use the web address of the repository, like https://github.com/owner/repository.");
        if (!s.contains("://")) s = "https://" + s;
        URI uri;
        try { uri = new URI(s); } catch (URISyntaxException e) { throw new Invalid("That is not a valid web address."); }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http")) throw new Invalid("Use an https://github.com/owner/repository address.");
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        // getRawUserInfo catches "https://github.com@evil.example/..." style tricks; a port is never part of a repository address.
        if (uri.getRawUserInfo() != null || uri.getPort() != -1 || !(host.equals("github.com") || host.equals("www.github.com")))
            throw new Invalid("Only github.com repository addresses are supported.");
        String path = uri.getPath() == null ? "" : uri.getPath();
        String[] parts = path.replaceAll("^/+", "").split("/");
        if (parts.length < 2 || parts[0].isEmpty() || parts[1].isEmpty())
            throw new Invalid("Include both the owner and the repository, like https://github.com/owner/repository.");
        String owner = parts[0], name = parts[1].endsWith(".git") ? parts[1].substring(0, parts[1].length() - 4) : parts[1];
        if (!OWNER.matcher(owner).matches()) throw new Invalid("The owner part of the address is not a valid GitHub username.");
        if (!NAME.matcher(name).matches() || name.equals(".") || name.equals("..")) throw new Invalid("The repository part of the address is not valid.");
        return new RepoUrl(owner, name);
    }
}
