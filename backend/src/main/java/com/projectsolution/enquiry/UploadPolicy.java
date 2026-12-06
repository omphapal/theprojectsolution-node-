package com.projectsolution.enquiry;

import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * What Customize My Project accepts: JPG/JPEG, PNG, WebP images and PDF documents.
 *
 * A file is accepted only when its extension, its declared media type and its actual first bytes (the file signature)
 * all agree. The stored type and extension come from the signature, never from the client. SVG, HTML, archives and
 * executables are refused whatever they are named.
 */
public final class UploadPolicy {
    private UploadPolicy() {}

    public enum Kind { IMAGE, DOCUMENT }
    public record Accepted(String mediaType, String extension, Kind kind) {}

    private static final Map<String, Set<String>> EXTENSIONS = Map.of(
        "image/jpeg", Set.of("jpg", "jpeg"), "image/png", Set.of("png"), "image/webp", Set.of("webp"), "application/pdf", Set.of("pdf"));
    private static final Map<String, String> STORED_EXTENSION = Map.of("image/jpeg", ".jpg", "image/png", ".png", "image/webp", ".webp", "application/pdf", ".pdf");

    /** The media type the bytes actually are, or null if they are none of the accepted types. */
    public static String sniff(byte[] b) {
        if (b == null || b.length < 12) return b != null && b.length >= 5 && isPdf(b) ? "application/pdf" : null;
        if ((b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8 && (b[2] & 0xff) == 0xff) return "image/jpeg";
        if ((b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G' && b[4] == 0x0d && b[5] == 0x0a && b[6] == 0x1a && b[7] == 0x0a) return "image/png";
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        if (isPdf(b)) return "application/pdf";
        return null;
    }
    private static boolean isPdf(byte[] b) { return b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F' && b[4] == '-'; }

    /**
     * @return the accepted type, or null with {@code reason[0]} set to a message the student can act on.
     */
    public static Accepted check(String originalName, String declaredType, byte[] head, String[] reason) {
        String name = originalName == null ? "" : originalName.trim();
        int dot = name.lastIndexOf('.');
        String ext = dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (EXTENSIONS.values().stream().noneMatch(s -> s.contains(ext))) { reason[0] = "Only JPG, PNG, WebP images and PDF documents can be attached."; return null; }
        String actual = sniff(head);
        if (actual == null || !EXTENSIONS.get(actual).contains(ext)) { reason[0] = "The file's content does not match its type (." + ext + "). Export it again as a real " + ext.toUpperCase(Locale.ROOT) + " file."; return null; }
        String declared = declaredType == null ? "" : declaredType.toLowerCase(Locale.ROOT).split(";")[0].trim();
        // Browsers send the type for the extension; "application/octet-stream" or empty is tolerated because the bytes decide.
        if (!declared.isEmpty() && !declared.equals("application/octet-stream") && !declared.equals(actual) && !(declared.equals("image/jpg") && actual.equals("image/jpeg"))) {
            reason[0] = "The file's declared type (" + declared + ") does not match its content."; return null;
        }
        return new Accepted(actual, STORED_EXTENSION.get(actual), actual.startsWith("image/") ? Kind.IMAGE : Kind.DOCUMENT);
    }

    /** File name safe to store and show: no folders, no control or markup characters, at most 180 characters. */
    public static String safeName(String name) {
        if (name == null || name.isBlank()) return "attachment";
        String base = name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1).replaceAll("[^\\p{L}\\p{M}\\p{N}._ ()-]", "_").replaceAll("^\\.+", "");
        if (base.isBlank()) return "attachment";
        return base.length() <= 180 ? base : base.substring(0, 180);
    }
}
