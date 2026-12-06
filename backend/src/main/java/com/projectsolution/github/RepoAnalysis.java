package com.projectsolution.github;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic reading of a repository: what it is built with, what its README says it does, and concrete gaps.
 * Pure functions over data already fetched (no network), so every rule is unit-tested. Nothing here is guessed from
 * file contents that were not read: technologies come from languages GitHub reports, file names in the tree and the
 * manifest files that were actually downloaded.
 */
public final class RepoAnalysis {
    private RepoAnalysis() {}

    /** Dependency name (lower case, substring of the manifest) -> technology label. Order is display order. */
    private static final Map<String, String> DEPENDENCIES = new LinkedHashMap<>();
    static {
        String[][] d = {
            {"\"next\"", "Next.js"}, {"\"react\"", "React"}, {"\"vue\"", "Vue"}, {"@angular/core", "Angular"}, {"\"express\"", "Express"},
            {"\"mongoose\"", "MongoDB (Mongoose)"}, {"\"mongodb\"", "MongoDB"}, {"\"mysql", "MySQL"}, {"\"pg\"", "PostgreSQL"}, {"\"firebase", "Firebase"},
            {"\"socket.io", "Socket.IO"}, {"\"tailwindcss\"", "Tailwind CSS"}, {"\"bootstrap\"", "Bootstrap"}, {"\"jsonwebtoken\"", "JWT authentication"},
            {"\"passport", "Passport authentication"}, {"\"web3\"", "Web3.js"}, {"\"ethers\"", "ethers.js"}, {"\"hardhat\"", "Hardhat"}, {"\"truffle\"", "Truffle"},
            {"\"jest\"", "Jest (tests)"}, {"\"vitest\"", "Vitest (tests)"}, {"\"typescript\"", "TypeScript"},
            {"django", "Django"}, {"flask", "Flask"}, {"fastapi", "FastAPI"}, {"tensorflow", "TensorFlow"}, {"keras", "Keras"}, {"torch", "PyTorch"},
            {"scikit-learn", "scikit-learn"}, {"sklearn", "scikit-learn"}, {"opencv", "OpenCV"}, {"pandas", "pandas"}, {"numpy", "NumPy"},
            {"matplotlib", "Matplotlib"}, {"streamlit", "Streamlit"}, {"nltk", "NLTK"}, {"transformers", "Hugging Face Transformers"},
            {"pyserial", "PySerial"}, {"rpi.gpio", "Raspberry Pi GPIO"}, {"pytest", "pytest (tests)"},
            {"spring-boot-starter-web", "Spring Boot"}, {"spring-boot-starter-security", "Spring Security"}, {"spring-boot-starter-data-jpa", "Spring Data JPA"},
            {"mysql-connector", "MySQL"}, {"postgresql", "PostgreSQL"}, {"hibernate", "Hibernate"}, {"junit", "JUnit (tests)"},
            {"com.android.application", "Android"}, {"androidx", "AndroidX"}, {"com.google.firebase", "Firebase"}, {"retrofit", "Retrofit"}, {"room-runtime", "Room database"},
            {"flutter:", "Flutter"}, {"laravel/framework", "Laravel"},
            {"espressif32", "ESP32"}, {"espressif8266", "ESP8266"}, {"atmelavr", "Arduino (AVR)"}, {"framework = arduino", "Arduino framework"},
        };
        for (String[] p : d) DEPENDENCIES.put(p[0], p[1]);
    }

    /** File-name evidence -> technology label. */
    private static final Map<Pattern, String> FILES = new LinkedHashMap<>();
    static {
        FILES.put(Pattern.compile("(^|/)[^/]+\\.ino$"), "Arduino sketch");
        FILES.put(Pattern.compile("(^|/)platformio\\.ini$"), "PlatformIO");
        FILES.put(Pattern.compile("(^|/)AndroidManifest\\.xml$"), "Android");
        FILES.put(Pattern.compile("(^|/)pubspec\\.yaml$"), "Flutter / Dart");
        FILES.put(Pattern.compile("\\.sol$"), "Solidity smart contracts");
        FILES.put(Pattern.compile("(^|/)Dockerfile$|(^|/)(docker-)?compose\\.ya?ml$"), "Docker");
        FILES.put(Pattern.compile("^\\.github/workflows/"), "GitHub Actions CI");
        FILES.put(Pattern.compile("\\.ipynb$"), "Jupyter notebooks");
        FILES.put(Pattern.compile("(^|/)manage\\.py$"), "Django");
        FILES.put(Pattern.compile("(^|/)firebase\\.json$|(^|/)google-services\\.json$"), "Firebase");
        FILES.put(Pattern.compile("\\.(h5|keras|pt|pth|pkl|onnx|tflite)$"), "Trained model files");
        FILES.put(Pattern.compile("\\.php$"), "PHP");
        FILES.put(Pattern.compile("\\.sql$"), "SQL scripts");
    }

    static final Set<String> MANIFESTS = Set.of("package.json", "requirements.txt", "pyproject.toml", "pipfile", "pom.xml", "build.gradle", "build.gradle.kts",
        "platformio.ini", "pubspec.yaml", "composer.json");

    /** Manifests worth reading, shallowest first, at most {@code max}. Only paths that exist in the tree are returned. */
    public static List<String> manifestPaths(List<String> paths, int max) {
        return paths.stream()
            .filter(p -> MANIFESTS.contains(baseName(p).toLowerCase(Locale.ROOT)) && depth(p) <= 2 && !p.contains("node_modules/"))
            .sorted((a, b) -> depth(a) != depth(b) ? Integer.compare(depth(a), depth(b)) : a.compareTo(b))
            .limit(max).toList();
    }

    public static List<String> technologies(Map<String, Long> languages, List<String> paths, Map<String, String> manifests) {
        Set<String> out = new LinkedHashSet<>();
        long total = languages.values().stream().mapToLong(Long::longValue).sum();
        languages.entrySet().stream().sorted((a, b) -> Long.compare(b.getValue(), a.getValue()))
            .filter(e -> total == 0 || e.getValue() * 100 / total >= 2).limit(6).forEach(e -> out.add(e.getKey()));
        for (String content : manifests.values()) {
            String lower = content.toLowerCase(Locale.ROOT);
            DEPENDENCIES.forEach((needle, label) -> { if (lower.contains(needle)) out.add(label); });
        }
        for (var e : FILES.entrySet()) if (paths.stream().anyMatch(p -> e.getKey().matcher(p).find())) out.add(e.getValue());
        return out.stream().limit(30).toList();
    }

    /** Language bytes -> [{name, percent}], largest first. */
    public static List<Map<String, Object>> languageShare(Map<String, Long> languages) {
        long total = languages.values().stream().mapToLong(Long::longValue).sum();
        List<Map<String, Object>> out = new ArrayList<>();
        languages.entrySet().stream().sorted((a, b) -> Long.compare(b.getValue(), a.getValue())).limit(8).forEach(e ->
            out.add(Map.of("name", cap(e.getKey(), 40), "percent", total == 0 ? 0 : Math.round(e.getValue() * 1000.0 / total) / 10.0)));
        return out;
    }

    /** Top-level folders and files (folders first), file and folder counts. */
    public static Map<String, Object> structure(List<String> files, List<String> dirs, boolean truncated) {
        Set<String> top = new TreeSet<>(String.CASE_INSENSITIVE_ORDER), topFiles = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        for (String d : dirs) top.add(d.split("/")[0] + "/");
        for (String f : files) if (!f.contains("/")) topFiles.add(f); else top.add(f.split("/")[0] + "/");
        List<String> entries = new ArrayList<>(top); entries.addAll(topFiles);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("topLevel", entries.stream().limit(40).map(s -> cap(s, 120)).toList());
        m.put("fileCount", files.size()); m.put("folderCount", dirs.size()); m.put("truncated", truncated);
        return m;
    }

    private static final Pattern HEADING = Pattern.compile("^#{1,3}\\s+(.+?)\\s*#*\\s*$");
    private static final Pattern BULLET = Pattern.compile("^\\s*(?:[-*+]|\\d+[.)])\\s+(.+)$");

    /** Bullet points under a README heading that names features ("Features", "Key features", "Functionality"...). */
    public static List<String> readmeFeatures(String readme) {
        if (readme == null) return List.of();
        List<String> out = new ArrayList<>();
        boolean inFeatures = false;
        for (String line : readme.split("\\R")) {
            Matcher h = HEADING.matcher(line);
            if (h.matches()) { inFeatures = h.group(1).toLowerCase(Locale.ROOT).matches(".*(feature|functionalit|what it does|capabilit|modules).*"); continue; }
            if (!inFeatures) continue;
            Matcher b = BULLET.matcher(line);
            if (b.matches()) {
                String text = plain(b.group(1));
                if (text.length() >= 3) out.add(cap(text, 160));
                if (out.size() >= 15) break;
            }
        }
        return out;
    }

    public static List<String> readmeHeadings(String readme) {
        if (readme == null) return List.of();
        List<String> out = new ArrayList<>();
        for (String line : readme.split("\\R")) { Matcher h = HEADING.matcher(line); if (h.matches()) out.add(cap(plain(h.group(1)), 80)); if (out.size() >= 20) break; }
        return out;
    }

    /** README as plain text (images, links, HTML and code fences removed), first {@code max} characters. */
    public static String readmeExcerpt(String readme, int max) {
        if (readme == null) return null;
        String text = readme.replaceAll("(?s)```.*?```", " ").replaceAll("(?s)<!--.*?-->", " ");
        StringBuilder sb = new StringBuilder();
        for (String line : text.split("\\R")) {
            String p = plain(line.replaceAll("^#+\\s*", "")).strip();
            if (p.isEmpty()) continue;
            if (sb.length() > 0) sb.append('\n');
            sb.append(p);
            if (sb.length() >= max) break;
        }
        return cap(sb.toString(), max);
    }

    /**
     * Concrete, checkable improvements. Each is derived from something observed in the repository (a missing file,
     * a committed secret file, an old last push...) and says what it is based on.
     */
    public static List<Map<String, String>> suggestions(Map<String, Object> repo, Set<String> techs, List<String> files, List<String> dirs, String readme, boolean truncated) {
        List<Map<String, String>> out = new ArrayList<>();
        List<String> lower = files.stream().map(f -> f.toLowerCase(Locale.ROOT)).toList();
        boolean hardware = techs.stream().anyMatch(t -> t.startsWith("Arduino") || t.equals("PlatformIO") || t.startsWith("ESP") || t.contains("Raspberry"));
        boolean python = techs.contains("Python") || lower.stream().anyMatch(f -> f.endsWith(".py"));
        boolean node = lower.stream().anyMatch(f -> f.equals("package.json") || f.endsWith("/package.json"));

        if (readme == null) add(out, "documentation", "Add a README with the project overview, setup steps and screenshots.", "No README file was found.");
        else if (readme.strip().length() < 400) add(out, "documentation", "Expand the README: setup steps, how to run it, screenshots and the architecture.", "The README is very short (" + readme.strip().length() + " characters).");
        if (readme != null && !readme.matches("(?s).*(!\\[|<img).*")) add(out, "documentation", "Add screenshots or photos of the working project to the README (useful for the report and the viva).", "The README contains no images.");

        boolean tests = lower.stream().anyMatch(f -> f.matches("(^|.*/)(tests?|__tests__|spec)/.*") || f.matches(".*(_test|\\.test|\\.spec|test_)[^/]*\\.(py|js|ts|tsx|java|kt|dart)$") || f.matches(".*/src/test/.*"));
        if (!tests && !hardware) add(out, "quality", "Add automated tests for the main features.", "No test files or test folders were found.");
        if (lower.stream().noneMatch(f -> f.matches("(license|licence)(\\.[a-z]+)?|copying"))) add(out, "repository", "Add a LICENSE file so others know how the code may be used.", "No LICENSE file at the repository root.");
        if (!lower.contains(".gitignore")) add(out, "repository", "Add a .gitignore so build output and local settings stay out of the repository.", "No .gitignore at the repository root.");

        List<String> secrets = files.stream().filter(f -> f.matches("(?i)(^|.*/)(\\.env(\\.[a-z]+)?|credentials\\.json|service-account[^/]*\\.json|id_rsa|[^/]+\\.pem|[^/]+\\.p12|[^/]+\\.keystore|[^/]+\\.jks)$")
            && !f.matches("(?i).*\\.env\\.(example|sample|template)$")).limit(5).toList();
        if (!secrets.isEmpty()) add(out, "security", "Remove committed secret files from the repository and its history, then change those passwords and keys.", "Committed: " + String.join(", ", secrets) + ".");
        if (dirs.stream().anyMatch(d -> d.equals("node_modules") || d.startsWith("node_modules/") || d.matches("(venv|\\.venv|env)(/.*)?") || d.equals("__pycache__")))
            add(out, "repository", "Remove dependency and cache folders (node_modules, venv, __pycache__) from git and list them in .gitignore.", "Dependency or cache folders are committed.");
        if (python && lower.stream().noneMatch(f -> f.endsWith("requirements.txt") || f.endsWith("pyproject.toml") || f.endsWith("pipfile")))
            add(out, "setup", "Add requirements.txt (or pyproject.toml) with the exact library versions.", "Python code without a dependency list.");
        if (node && lower.stream().noneMatch(f -> f.endsWith("package-lock.json") || f.endsWith("yarn.lock") || f.endsWith("pnpm-lock.yaml")))
            add(out, "setup", "Commit a lock file (package-lock.json) so the project installs the same way everywhere.", "package.json without a lock file.");
        if (hardware && lower.stream().noneMatch(f -> f.matches(".*(circuit|schematic|wiring|connection)[^/]*\\.(png|jpe?g|pdf|svg|fzz)$") || f.endsWith(".fzz")))
            add(out, "hardware", "Add a circuit diagram (Fritzing or an image) and a components list.", "Hardware project with no circuit diagram file.");
        if (!techs.contains("GitHub Actions CI") && !hardware) add(out, "quality", "Add a simple CI workflow that builds and tests every push.", "No .github/workflows folder.");
        if (Boolean.TRUE.equals(repo.get("archived"))) add(out, "maintenance", "The repository is archived (read-only); work would continue in a new copy.", "GitHub marks it as archived.");
        Object pushed = repo.get("pushed_at");
        if (pushed instanceof String s) {
            try {
                long days = Duration.between(Instant.parse(s), Instant.now()).toDays();
                boolean hasDependencies = !manifestPaths(files, 1).isEmpty();
                if (days > 365) add(out, "maintenance", hasDependencies
                    ? "Update dependencies before extending it; the code has not changed for a long time."
                    : "Check that it still builds with current tools before extending it; the code has not changed for a long time.", "Last push " + days / 30 + " months ago.");
            } catch (RuntimeException ignored) { /* unparseable date: no suggestion */ }
        }
        if (truncated) add(out, "scope", "This is a large repository; only part of its file list could be read. Tell us which folders matter.", "GitHub returned a truncated file list.");
        return out;
    }

    private static void add(List<Map<String, String>> out, String area, String text, String basis) { out.add(Map.of("area", area, "text", text, "basis", basis)); }
    static String baseName(String path) { int i = path.lastIndexOf('/'); return i < 0 ? path : path.substring(i + 1); }
    static int depth(String path) { return (int) path.chars().filter(c -> c == '/').count(); }

    /** Markdown/HTML inline syntax removed; untrusted text, rendered as plain text by the client. */
    static String plain(String s) {
        return s.replaceAll("!\\[[^]]*]\\([^)]*\\)", "").replaceAll("\\[([^]]*)]\\([^)]*\\)", "$1").replaceAll("<[^>]+>", "")
            .replaceAll("[*_`~]{1,3}", "").replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").strip();
    }
    static String cap(String s, int max) { return s == null ? null : s.length() <= max ? s : s.substring(0, max - 1) + "…"; }
}
