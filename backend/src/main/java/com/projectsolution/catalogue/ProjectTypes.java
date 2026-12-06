package com.projectsolution.catalogue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Step 2 of Unlock Projects: the kinds of project that actually exist in a domain.
 *
 * Each type is a keyword rule over a project's title and abstract (or one of the catalogue's themes). A type is offered
 * only when at least one published project matches it, and the count is the real number of matches, so the list never
 * advertises something the catalogue does not have. Only labels and counts leave the server: no project is named, so
 * the list is safe to show before the catalogue is unlocked.
 */
public final class ProjectTypes {
    private ProjectTypes() {}

    record Rule(String key, String label, Pattern pattern) {}
    public record Type(String key, String label, long count) {
        public Map<String, Object> toMap() { return Map.of("key", key, "label", label, "count", count); }
    }

    private static Rule r(String key, String label, String regex) { return new Rule(key, label, Pattern.compile(regex, Pattern.CASE_INSENSITIVE)); }

    static final Map<String, List<Rule>> RULES = Map.of(
        "robotics", List.of(
            r("line-following", "Line Following Robot", "line[- ]follow|follows? a line"),
            r("obstacle-avoiding", "Obstacle Avoiding Robot", "obstacle"),
            r("robotic-arm", "Robotic Arm", "robot(ic)? arm|\\barm with|manipulat|gripper"),
            r("remote-controlled", "Bluetooth / Remote Controlled Robot", "bluetooth|remote[- ]controlled|\\brc\\b|wi-?fi controlled|voice operated"),
            r("autonomous", "Autonomous Robot / Rover", "autonomous|explor|mapping|rover|self-balancing"),
            r("pick-and-place", "Pick and Place / Sorting Robot", "\\bsorts?\\b|pick and place|pick-and-place|warehouse"),
            r("surveillance", "Surveillance / Military Robot", "spy|surveillance|military|battlefield|bomb"),
            r("fire-fighting", "Fire Fighting Robot", "\\bfire\\b"),
            r("cleaning", "Cleaning Robot", "clean"),
            r("human-interaction", "Human Following / Interaction Robot", "human following|people|waiter|interact"),
            r("agricultural", "Agricultural Robot", "seed|sowing|agricultur|sprayer")),
        "iot", List.of(
            r("rfid", "RFID Based System", "\\brfid\\b"),
            r("attendance", "Attendance System", "attendance"),
            r("access-control", "Smart Lock / Access Control", "\\block\\b|door|\\bgate\\b|fingerprint|access control"),
            r("solar", "Solar / Renewable Energy", "solar"),
            r("gsm-alerts", "GSM / SMS Alert System", "\\bgsm\\b|\\bsms\\b"),
            r("raspberry-pi", "Raspberry Pi Vision System", "raspberry pi")),
        "ai-ml", List.of(
            r("computer-vision", "Computer Vision / Image Recognition", "image|vision|\\bface\\b|recogni|camera|\\bcnn\\b|detection using"),
            r("nlp", "NLP / Chatbot / Text Analysis", "sentiment|chatbot|\\bnlp\\b|\\btext\\b|language|news|speech"),
            r("prediction", "Prediction & Forecasting", "predict|forecast"),
            r("recommendation", "Recommendation System", "recommend"),
            r("fraud", "Fraud / Anomaly Detection", "fraud|anomal")),
        "data-science", List.of(
            r("prediction", "Prediction & Forecasting", "predict|forecast"),
            r("analytics", "Data Analysis & Dashboards", "dashboard|visuali|analy"),
            r("recommendation", "Recommendation System", "recommend")),
        "android", List.of(
            r("safety", "Safety & Emergency App", "safety|\\bsos\\b|emergency"),
            r("tracker", "Tracker / Planner App", "track|planner|reminder|organi[sz]"),
            r("social", "Social / Community App", "\\bchat\\b|social|sharing|community|donation"),
            r("shopping", "Shopping & Ordering App", "\\bshop|\\border|\\bfood\\b|delivery|commerce"),
            r("learning", "Learning / Education App", "learn|educat|quiz|language|reading"),
            r("health", "Health & Fitness App", "health|medic|fitness")),
        "python", List.of(
            r("game", "Game", "\\bgames?\\b"),
            r("utility", "Utility / Tool", "\\btool\\b|generator|checker|manager|converter"),
            r("data", "Data Analysis & Visualisation", "\\bdata\\b|visuali|dashboard|analy"),
            r("automation", "Automation / Scripting", "automat|\\bbot\\b|scrap"),
            r("security", "Security Tool", "password|security|encrypt|network")),
        "web", List.of(
            r("management", "Management System / Portal", "management|examination|portal|content management"),
            r("ecommerce", "E-commerce Website", "commerce|\\bshop"),
            r("community", "Community / Blog / Chat", "\\bchat\\b|forum|\\bblog\\b|discussion"),
            r("utility", "Web Utility", "url shortener|to-do|todo")),
        "blockchain", List.of(
            r("verification", "Certificate / Document Verification", "certificate|verification"),
            r("voting", "Voting System", "voting|\\bvote\\b")));

    /** Hardware projects whose primary domain is "embedded" are offered under IoT, like everywhere else on the site. */
    static boolean inScope(CatalogueStore.Teaser t, String domain) {
        return t.inDomain(domain) || ("iot".equals(domain) && "embedded".equals(t.domain()));
    }

    static String text(CatalogueStore.Teaser t) {
        return (t.title() + " " + (t.abstractText() == null ? "" : t.abstractText())).toLowerCase(Locale.ROOT);
    }

    /** Types with at least one real project in the domain, most common first, then the catalogue themes of that domain. */
    public static List<Type> forDomain(String domain, List<CatalogueStore.Teaser> all, Map<String, String> themeNames) {
        List<Type> out = new ArrayList<>();
        if (domain == null || domain.isBlank() || "other".equals(domain)) return out;
        List<CatalogueStore.Teaser> scope = all.stream().filter(t -> inScope(t, domain)).toList();
        List<Type> keyword = new ArrayList<>();
        for (Rule rule : RULES.getOrDefault(domain, List.of())) {
            long n = scope.stream().filter(t -> rule.pattern().matcher(text(t)).find()).count();
            if (n > 0) keyword.add(new Type(rule.key(), rule.label(), n));
        }
        keyword.sort((a, b) -> Long.compare(b.count(), a.count()));
        out.addAll(keyword);
        // Themes (Smart Agriculture, Health Monitoring...) are real catalogue taxonomy; offer the ones with 2+ projects here.
        Map<String, Long> themes = new LinkedHashMap<>();
        for (CatalogueStore.Teaser t : scope) for (String th : t.themes()) themes.merge(th, 1L, Long::sum);
        themes.entrySet().stream().filter(e -> e.getValue() >= 2 && themeNames.containsKey(e.getKey()))
            .filter(e -> !"robotics".equals(domain) || !"robotics".equals(e.getKey())) // every robotics project carries it
            .sorted((a, b) -> Long.compare(b.getValue(), a.getValue()))
            .forEach(e -> out.add(new Type("theme:" + e.getKey(), themeNames.get(e.getKey()), e.getValue())));
        return out;
    }

    /** Label of a type key in a domain, or null when the key is unknown (custom, not-sure or invalid). */
    public static String label(String domain, String key, Map<String, String> themeNames) {
        if (key == null) return null;
        if (key.startsWith("theme:")) return themeNames.get(key.substring(6));
        return RULES.getOrDefault(domain == null ? "" : domain, List.of()).stream().filter(r -> r.key().equals(key)).map(Rule::label).findFirst().orElse(null);
    }

    /** True when the project is of the given type (unknown keys never match). */
    public static boolean matches(String domain, String key, CatalogueStore.Teaser t) {
        if (key == null || key.isBlank()) return false;
        if (key.startsWith("theme:")) return t.themes().contains(key.substring(6));
        return RULES.getOrDefault(domain == null ? "" : domain, List.of()).stream()
            .anyMatch(r -> r.key().equals(key) && r.pattern().matcher(text(t)).find());
    }
}
