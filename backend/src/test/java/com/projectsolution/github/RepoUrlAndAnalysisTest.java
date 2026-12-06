package com.projectsolution.github;

import static org.junit.jupiter.api.Assertions.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class RepoUrlAndAnalysisTest {
    @Test void acceptsTheUsualWaysStudentsPasteARepository() {
        for (String s : List.of("https://github.com/octocat/Hello-World", "http://github.com/octocat/Hello-World/", "github.com/octocat/Hello-World",
                "https://www.github.com/octocat/Hello-World.git", "https://github.com/octocat/Hello-World/tree/main/src", "  https://github.com/octocat/Hello-World?tab=readme  ",
                "https://github.com/octocat/Hello-World#readme")) {
            RepoUrl r = RepoUrl.parse(s);
            assertEquals("octocat", r.owner(), s);
            assertEquals("Hello-World", r.name(), s);
        }
        assertEquals("https://github.com/a-b/x.y_z", RepoUrl.parse("github.com/a-b/x.y_z").htmlUrl());
    }

    /** Anything that is not github.com/owner/repo is refused before any request is made (SSRF and typo cases). */
    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "https://github.com", "https://github.com/octocat", "https://gitlab.com/a/b", "https://github.com.evil.example/a/b",
        "https://evil.example/github.com/a/b", "https://github.com@127.0.0.1/a/b", "https://user:pass@github.com/a/b", "https://github.com:8443/a/b",
        "http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "ftp://github.com/a/b", "javascript:alert(1)", "git@github.com:a/b.git",
        "https://github.com/../../etc/passwd", "https://github.com/a/..", "https://github.com/-bad/repo", "https://github.com/a/b c",
        "https://127.0.0.1/a/b", "https://api.github.com/repos/a/b"})
    void refusesEverythingElse(String s) {
        assertThrows(RepoUrl.Invalid.class, () -> RepoUrl.parse(s), s);
    }

    @Test void refusesOverlongInput() { assertThrows(RepoUrl.Invalid.class, () -> RepoUrl.parse("https://github.com/a/" + "b".repeat(400))); }

    // ------------------------------------------------------------------ analysis

    static final String README = """
        # Smart Parking
        A system that shows free parking slots.
        ![screenshot](docs/shot.png)
        ## Features
        - Live slot status from **IR sensors**
        - [Web dashboard](https://example.com) for admins
        * SMS alert when the lot is full
        ## Installation
        - npm install
        """;

    @Test void readsFeaturesFromTheReadmeOnly() {
        assertEquals(List.of("Live slot status from IR sensors", "Web dashboard for admins", "SMS alert when the lot is full"), RepoAnalysis.readmeFeatures(README));
        assertEquals(List.of(), RepoAnalysis.readmeFeatures("# Title\n- not a feature list"));
        assertEquals(List.of(), RepoAnalysis.readmeFeatures(null));
        assertTrue(RepoAnalysis.readmeHeadings(README).containsAll(List.of("Smart Parking", "Features", "Installation")));
        String excerpt = RepoAnalysis.readmeExcerpt(README + "<script>alert(1)</script>", 2000);
        assertFalse(excerpt.contains("<script>") || excerpt.contains("!["), excerpt);
    }

    @Test void technologiesComeFromLanguagesFileNamesAndReadManifests() {
        Map<String, Long> langs = new LinkedHashMap<>(); langs.put("JavaScript", 9000L); langs.put("C++", 3000L); langs.put("Shell", 10L);
        List<String> files = List.of("package.json", "firmware/main.ino", "Dockerfile", ".github/workflows/ci.yml");
        List<String> techs = RepoAnalysis.technologies(langs, files, Map.of("package.json", "{\"dependencies\":{\"react\":\"19\",\"express\":\"5\",\"mysql2\":\"3\"}}"));
        assertTrue(techs.containsAll(List.of("JavaScript", "C++", "React", "Express", "MySQL", "Arduino sketch", "Docker", "GitHub Actions CI")), techs.toString());
        assertFalse(techs.contains("Shell"), "languages under 2% are noise");
        assertFalse(techs.contains("Django"), "nothing is claimed from files that were not read");
        assertEquals(List.of("package.json", "web/package.json"), RepoAnalysis.manifestPaths(List.of("web/package.json", "package.json", "node_modules/x/package.json", "a/b/c/pom.xml", "README.md"), 3));
    }

    @Test void suggestionsAreBasedOnWhatWasObserved() {
        List<String> files = List.of("README.md", "app.py", ".env", "keys/server.pem", "venv/lib/x.py", "config/.env.example");
        List<Map<String, String>> s = RepoAnalysis.suggestions(Map.of("archived", true, "pushed_at", "2020-01-01T00:00:00Z"), Set.of("Python"), files, List.of("venv", "venv/lib", "keys", "config"), "tiny", false);
        String all = s.toString();
        assertTrue(all.contains("Committed: .env, keys/server.pem."), all);
        assertFalse(all.contains(".env.example"), "example env files are fine");
        assertTrue(all.contains("requirements.txt"));
        assertTrue(all.contains("very short"));
        assertTrue(all.contains("archived"));
        assertTrue(all.contains("months ago"));
        assertTrue(all.contains("No test files"));
        assertTrue(all.contains("node_modules, venv"));
        for (Map<String, String> one : s) { assertFalse(one.get("text").isBlank()); assertFalse(one.get("basis").isBlank(), "every suggestion says what it is based on"); }

        List<Map<String, String>> hardware = RepoAnalysis.suggestions(Map.of(), Set.of("Arduino sketch"), List.of("main.ino", "LICENSE", ".gitignore"), List.of(), null, true);
        String hw = hardware.toString();
        assertTrue(hw.contains("circuit diagram") && hw.contains("No README") && hw.contains("truncated"), hw);
        assertFalse(hw.contains("automated tests"), "firmware-only projects are not told to add unit tests");
    }

    /** Regression (live check on octocat/Hello-World): a stale repository without dependency files is not told to update dependencies. */
    @Test void staleRepositoryAdviceMatchesWhatItContains() {
        Map<String, Object> old = Map.of("pushed_at", "2015-01-01T00:00:00Z");
        String bare = RepoAnalysis.suggestions(old, Set.of(), List.of("README"), List.of(), "Hello", false).toString();
        assertFalse(bare.contains("Update dependencies"), bare);
        assertTrue(bare.contains("still builds with current tools"), bare);
        String withManifest = RepoAnalysis.suggestions(old, Set.of(), List.of("README", "package.json"), List.of(), "Hello", false).toString();
        assertTrue(withManifest.contains("Update dependencies"), withManifest);
    }
}
