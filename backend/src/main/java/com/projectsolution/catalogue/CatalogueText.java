package com.projectsolution.catalogue;

import java.text.Normalizer;
import java.util.Locale;

/** Text helpers shared by the importer and the public catalogue. Must match scripts/build-catalogue-dataset.mjs. */
public final class CatalogueText {
    private CatalogueText() {}

    /** Exact-duplicate key: case, whitespace and punctuation insensitive. */
    public static String titleKey(String title) {
        if (title == null) return "";
        String t = Normalizer.normalize(title, Normalizer.Form.NFKC).replace(' ', ' ').toLowerCase(Locale.ROOT);
        t = t.replaceAll("[’'`]", "").replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        return t.length() > 255 ? t.substring(0, 255) : t;
    }

    public static String slugify(String value) {
        String s = Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFKD).toLowerCase(Locale.ROOT)
            .replaceAll("[’'`]", "").replace("&", " and ").replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        return s.length() > 90 ? s.substring(0, 90).replaceAll("-+$", "") : s;
    }
}
