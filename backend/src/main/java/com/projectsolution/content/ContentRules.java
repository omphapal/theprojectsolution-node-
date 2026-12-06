package com.projectsolution.content;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * What each kind of website content may contain, so the admin's visual forms can only store safe, well-formed values.
 * Unknown fields are dropped, text is trimmed and length-limited, links must be https://, mailto:, tel: or a path on
 * this site (never javascript:), and contact details are checked. The public site renders everything as plain text.
 * Types without rules here (older CMS records) keep their previous behaviour.
 */
final class ContentRules {
    private ContentRules() {}

    /** Thrown with a message an admin can act on. */
    static final class Invalid extends RuntimeException { Invalid(String m) { super(m, null, false, false); } }

    private enum Kind { TEXT, LONG, URL, IMAGE, PHONE, EMAIL, DATE, CHOICE }
    private record Field(String name, Kind kind, int max, boolean required, List<String> choices) {
        static Field text(String n, int max) { return new Field(n, Kind.TEXT, max, false, List.of()); }
        static Field req(String n, int max) { return new Field(n, Kind.TEXT, max, true, List.of()); }
        static Field longText(String n, int max, boolean required) { return new Field(n, Kind.LONG, max, required, List.of()); }
        static Field url(String n) { return new Field(n, Kind.URL, 500, false, List.of()); }
        static Field image(String n) { return new Field(n, Kind.IMAGE, 500, false, List.of()); }
        static Field of(String n, Kind k) { return new Field(n, k, 254, false, List.of()); }
        static Field choice(String n, String... c) { return new Field(n, Kind.CHOICE, 40, false, List.of(c)); }
    }

    private static final Map<String, List<Field>> RULES = Map.of(
        "SETTING", List.of(
            Field.text("companyName", 120), Field.text("tagline", 200),
            Field.text("heroEyebrow", 80), Field.text("heroTitle", 160), Field.longText("heroLead", 400, false), Field.image("heroImage"),
            Field.text("primaryCtaLabel", 40), Field.url("primaryCtaUrl"), Field.text("secondaryCtaLabel", 40), Field.url("secondaryCtaUrl"),
            Field.of("phone", Kind.PHONE), Field.of("whatsapp", Kind.PHONE), Field.of("email", Kind.EMAIL),
            Field.longText("address", 300, false), Field.text("hours", 120), Field.text("replyNote", 160),
            Field.url("instagram"), Field.url("youtube"), Field.url("linkedin"), Field.url("facebook"),
            Field.longText("footerNote", 300, false)),
        "ANNOUNCEMENT", List.of(Field.req("text", 200), Field.text("linkLabel", 40), Field.url("linkUrl"),
            Field.choice("tone", "info", "offer", "important"), Field.of("startsOn", Kind.DATE), Field.of("endsOn", Kind.DATE)),
        "PROMO", List.of(Field.req("title", 120), Field.longText("text", 400, false), Field.image("image"), Field.text("imageAlt", 200),
            Field.text("linkLabel", 40), Field.url("linkUrl")),
        "FAQ", List.of(Field.req("question", 300), Field.longText("answer", 3000, true), Field.text("category", 60)),
        "TESTIMONIAL", List.of(Field.req("name", 120), Field.longText("quote", 800, true), Field.text("role", 120), Field.image("photo")));

    /** The field used as the record's title in lists, per type. */
    static final Map<String, String> TITLE_FIELD = Map.of("SETTING", "companyName", "ANNOUNCEMENT", "text", "PROMO", "title", "FAQ", "question", "TESTIMONIAL", "name");

    static boolean governs(String type) { return RULES.containsKey(type); }

    static Map<String, Object> clean(String type, Map<String, Object> in) {
        List<Field> fields = RULES.get(type);
        if (fields == null) return in;
        Map<String, Object> out = new LinkedHashMap<>();
        for (Field f : fields) {
            Object raw = in.get(f.name());
            String v = raw == null ? null : String.valueOf(raw).strip();
            if (v != null && v.isEmpty()) v = null;
            if (v == null) { if (f.required()) throw new Invalid(label(f.name()) + " is required."); continue; }
            if (v.length() > f.max()) throw new Invalid(label(f.name()) + " can be at most " + f.max() + " characters.");
            switch (f.kind()) {
                case TEXT -> v = v.replaceAll("\\s+", " ");
                case LONG -> v = v.replace("\r\n", "\n");
                case URL, IMAGE -> { if (!safeLink(v, f.kind() == Kind.IMAGE)) throw new Invalid(label(f.name()) + " must be a link starting with https:// or a page on this website (like /projects)."); }
                case PHONE -> { String digits = v.replaceAll("[\\s()+-]", ""); if (!digits.matches("\\d{10,15}")) throw new Invalid(label(f.name()) + " must be a phone number with 10 to 15 digits."); }
                case EMAIL -> { if (!v.matches("[^\\s@]{1,64}@[^\\s@]+\\.[^\\s@]{2,}")) throw new Invalid(label(f.name()) + " is not a valid email address."); }
                case DATE -> { try { LocalDate.parse(v); } catch (DateTimeParseException ex) { throw new Invalid(label(f.name()) + " must be a date."); } }
                case CHOICE -> { if (!f.choices().contains(v)) throw new Invalid("Choose a valid " + label(f.name()) + "."); }
            }
            out.put(f.name(), v);
        }
        if ("ANNOUNCEMENT".equals(type) && out.get("startsOn") != null && out.get("endsOn") != null
            && LocalDate.parse((String) out.get("endsOn")).isBefore(LocalDate.parse((String) out.get("startsOn"))))
            throw new Invalid("The end date must be on or after the start date.");
        if ("SETTING".equals(type)) {
            // Older settings shape used by the public layout: social links as a list.
            List<Map<String, String>> social = new ArrayList<>();
            for (String s : List.of("instagram", "youtube", "linkedin", "facebook"))
                if (out.get(s) != null) social.add(Map.of("label", Character.toUpperCase(s.charAt(0)) + s.substring(1), "url", (String) out.get(s)));
            if (!social.isEmpty()) out.put("social", social);
        }
        return out;
    }

    static final Pattern SCHEME = Pattern.compile("^[a-zA-Z][a-zA-Z0-9+.-]*:");

    static boolean safeLink(String v, boolean image) {
        if (v.startsWith("/") && !v.startsWith("//")) return !v.contains("\\") && !v.matches(".*[\\s<>\"'].*");
        if (!SCHEME.matcher(v).find()) return false;
        String lower = v.toLowerCase(java.util.Locale.ROOT);
        if (lower.startsWith("https://")) {
            try { var u = new java.net.URI(v); return u.getHost() != null && u.getUserInfo() == null; } catch (java.net.URISyntaxException ex) { return false; }
        }
        return !image && (lower.startsWith("mailto:") || lower.startsWith("tel:")) && !lower.matches(".*[\\s<>\"'].*");
    }

    private static String label(String field) {
        return switch (field) {
            case "heroEyebrow" -> "Small heading above the title"; case "heroTitle" -> "Main heading"; case "heroLead" -> "Intro text";
            case "heroImage" -> "Banner image"; case "primaryCtaUrl", "secondaryCtaUrl", "linkUrl" -> "Button link";
            case "phone" -> "Phone number"; case "whatsapp" -> "WhatsApp number"; case "email" -> "Email"; case "startsOn" -> "Start date"; case "endsOn" -> "End date";
            default -> Character.toUpperCase(field.charAt(0)) + field.substring(1).replaceAll("([A-Z])", " $1").toLowerCase(java.util.Locale.ROOT);
        };
    }
}
