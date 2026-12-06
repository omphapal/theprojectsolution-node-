package com.projectsolution.github;

import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Customize My Project: "check my repository". POST (CSRF-protected, rate-limited in RateLimitFilter) so it cannot be
 * triggered by another site or crawled. The result is advisory; submitting a request never depends on it.
 */
@RestController
public class GitHubController {
    private final GitHubInspector inspector;
    public GitHubController(GitHubInspector inspector) { this.inspector = inspector; }

    @PostMapping("/github/inspect")
    public ResponseEntity<Map<String, Object>> inspect(@RequestBody Map<String, Object> body) {
        Object url = body.get("url");
        RepoUrl repo = RepoUrl.parse(url == null ? null : String.valueOf(url));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(inspector.inspect(repo));
    }

    @ExceptionHandler(RepoUrl.Invalid.class)
    ResponseEntity<Map<String, Object>> invalid(RepoUrl.Invalid ex) {
        return ResponseEntity.badRequest().body(Map.of("status", 400, "error", "Bad Request", "message", ex.getMessage(),
            "fieldErrors", Map.of("githubUrl", ex.getMessage()), "inspection", Map.of("status", "INVALID_URL", "message", ex.getMessage())));
    }
}
