package com.projectsolution.lead;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Server-side validation for the project-interest and customisation forms. Field errors use the form's field names. */
public final class LeadValidation {
    private static final Pattern NAME = Pattern.compile("^[\\p{L}][\\p{L}\\p{M} .'-]{1,159}$");
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]{1,64}@[^\\s@]+\\.[^\\s@]{2,}$");
    private LeadValidation() {}

    record Contact(String name, String mobile, String email, String course, String college, String academicYear) {}

    static Contact contact(Map<String, Object> body, Map<String, String> errors) {
        String name = text(body.get("name"), 160), mobileRaw = text(body.get("mobile"), 32), email = text(body.get("email"), 254);
        String course = text(body.get("course"), 120), college = text(body.get("college"), 200), year = text(body.get("academicYear"), 40);
        if (name == null || !NAME.matcher(name).matches()) errors.put("name", "Enter your full name (letters only, at least 2 characters).");
        String mobile = normaliseMobile(mobileRaw);
        if (mobile == null) errors.put("mobile", "Enter a valid 10-digit mobile/WhatsApp number (or include the country code).");
        if (course == null || course.length() < 2) errors.put("course", "Tell us your course or degree, e.g. BE Computer, Diploma E&TC.");
        if (email != null && !email.isEmpty() && !EMAIL.matcher(email).matches()) errors.put("email", "Enter a valid email address or leave it empty.");
        if (!Boolean.TRUE.equals(body.get("consent"))) errors.put("consent", "Please agree so we can contact you about this project.");
        return new Contact(name, mobile, blank(email) ? null : email.toLowerCase(), course, blank(college) ? null : college, blank(year) ? null : year);
    }

    /** +91XXXXXXXXXX for Indian mobiles (6-9 prefix); +<8-15 digits> when a country code is given explicitly. */
    public static String normaliseMobile(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        String digits = trimmed.replaceAll("[\\s()-]", "");
        boolean plus = digits.startsWith("+");
        digits = digits.replace("+", "");
        if (!digits.matches("\\d+")) return null;
        if (digits.length() == 11 && digits.startsWith("0")) digits = digits.substring(1);
        if (digits.length() == 10 && digits.matches("[6-9]\\d{9}")) return "+91" + digits;
        if (digits.length() == 12 && digits.matches("91[6-9]\\d{9}")) return "+" + digits;
        if (plus && digits.length() >= 8 && digits.length() <= 15 && !digits.startsWith("0")) return "+" + digits;
        return null;
    }

    public static boolean validName(String name) { return name != null && NAME.matcher(name).matches(); }
    public static boolean validEmail(String email) { return email != null && email.length() <= 254 && EMAIL.matcher(email).matches(); }

    public static String text(Object o, int max) {
        if (o == null) return null;
        String s = String.valueOf(o).replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "").trim();
        return s.length() > max ? s.substring(0, max) : s;
    }
    static boolean blank(String s) { return s == null || s.isBlank(); }

    static Map<String, Object> prefill(Contact c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", c.name()); m.put("mobile", c.mobile()); m.put("course", c.course());
        if (c.email() != null) m.put("email", c.email());
        if (c.college() != null) m.put("college", c.college());
        if (c.academicYear() != null) m.put("academicYear", c.academicYear());
        return m;
    }
}
