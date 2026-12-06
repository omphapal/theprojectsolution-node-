package com.projectsolution.enquiry;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class UploadPolicyAndSummaryTest {
    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 'I', 'H', 'D', 'R'};
    static final byte[] JPG = {(byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xe0, 0, 0x10, 'J', 'F', 'I', 'F', 0, 1};
    static final byte[] WEBP = {'R', 'I', 'F', 'F', 0x24, 0, 0, 0, 'W', 'E', 'B', 'P', 'V', 'P', '8', ' '};
    static final byte[] PDF = "%PDF-1.7\n1 0 obj".getBytes(StandardCharsets.US_ASCII);
    static final byte[] EXE = {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, (byte) 0xff, (byte) 0xff};
    static final byte[] SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>".getBytes(StandardCharsets.UTF_8);
    static final byte[] HTML = "<!doctype html><html><script>alert(1)</script>".getBytes(StandardCharsets.UTF_8);

    static UploadPolicy.Accepted check(String name, String type, byte[] b) { return UploadPolicy.check(name, type, b, new String[1]); }

    @Test void acceptsRealImagesAndPdfsAndStoresTheirTrueType() {
        assertEquals("image/png", check("circuit.PNG", "image/png", PNG).mediaType());
        assertEquals(".jpg", check("photo.jpeg", "image/jpeg", JPG).extension());
        assertEquals("image/jpeg", check("photo.jpg", "image/jpg", JPG).mediaType());
        assertEquals(UploadPolicy.Kind.IMAGE, check("ui.webp", "image/webp", WEBP).kind());
        assertEquals(UploadPolicy.Kind.DOCUMENT, check("synopsis.pdf", "application/pdf", PDF).kind());
        assertNotNull(check("synopsis.pdf", "application/octet-stream", PDF), "a missing/generic declared type is fine; the bytes decide");
    }

    @Test void refusesDisguisedAndUnsupportedFiles() {
        String[] reason = new String[1];
        assertNull(UploadPolicy.check("photo.png", "image/png", EXE, reason)); assertTrue(reason[0].contains("does not match"));
        assertNull(check("photo.jpg", "image/jpeg", PNG), "extension and content must agree");
        assertNull(check("diagram.svg", "image/svg+xml", SVG));
        assertNull(check("page.html", "text/html", HTML));
        assertNull(check("setup.exe", "application/x-msdownload", EXE));
        assertNull(check("report.pdf.exe", "application/pdf", PDF));
        assertNull(check("noext", "application/pdf", PDF));
        assertNull(check("doc.pdf", "image/png", PDF), "declared type must agree too");
        assertNull(check("tiny.png", "image/png", new byte[] {(byte) 0x89, 'P'}));
        assertNull(check("empty.pdf", "application/pdf", new byte[0]));
    }

    @Test void storedNamesHaveNoPathsOrMarkup() {
        assertEquals("passwd", UploadPolicy.safeName("../../etc/passwd"));
        assertEquals("evil.png", UploadPolicy.safeName("C:\\Users\\x\\evil.png"));
        assertEquals("_script_.png", UploadPolicy.safeName("<script>.png"));
        assertEquals("attachment", UploadPolicy.safeName("..."));
        assertEquals("कृषि प्रकल्प.pdf", UploadPolicy.safeName("कृषि प्रकल्प.pdf"));
        assertEquals(180, UploadPolicy.safeName("a".repeat(300) + ".pdf").length());
    }

    @Test void summaryHasNineSectionsAndOnlyStatesWhatItKnows() {
        Map<String, Object> repo = Map.of("status", "PUBLIC_RETRIEVED", "repository", Map.of("fullName", "asha/parking", "description", "Smart parking"),
            "features", List.of("Live slot status"), "technologies", List.of("JavaScript", "React"),
            "suggestions", List.of(Map.of("text", "Add a LICENSE file.", "basis", "No LICENSE file.")), "structure", Map.of("truncated", false));
        Map<String, Object> s = RequirementSummary.build(new RequirementSummary.Input("iot", "IoT & Embedded Systems",
            "Smart parking with IR sensors and SMS alerts when the lot is full", List.of("ESP32"), "Add a mobile app. Add login for admins.",
            "https://github.com/asha/parking", repo, Map.of("deadline", "1–3 months"), null, 2, 1));
        assertEquals(List.of("overview", "existingFunctionality", "requestedChanges", "suggestedImprovements", "technologyStack", "modules",
            "hardwareSoftware", "technicalConsiderations", "deliverables"), List.copyOf(s.keySet()));
        String all = s.toString();
        assertTrue(all.contains("README lists: Live slot status"));
        assertTrue(all.contains("Add a mobile app.") && all.contains("Add login for admins."));
        assertTrue(all.contains("Add a LICENSE file. (No LICENSE file.)"));
        assertTrue(all.contains("Chosen by you: ESP32") && all.contains("Found in the repository: JavaScript, React"));
        assertTrue(((List<?>) s.get("modules")).containsAll(List.of("User registration and login", "SMS/GSM alerts", "Sensor data acquisition", "Mobile app")));
        assertTrue(all.contains("2 reference image(s) and 1 PDF(s) attached"));
        assertTrue(all.contains("Time available: 1–3 months."));

        Map<String, Object> blocked = RequirementSummary.build(new RequirementSummary.Input("web", "Web Development", "A college event registration website with payments",
            List.of(), null, "https://github.com/x/private", Map.of("status", "NOT_FOUND_OR_PRIVATE"), Map.of(), null, 0, 0));
        String b = blocked.toString();
        assertTrue(b.contains("could not be read (not found or private)"));
        assertFalse(b.contains("README lists"), "nothing is claimed about a repository that was not read");
        assertTrue(b.contains("Suggested for Web Development"));
    }
}
