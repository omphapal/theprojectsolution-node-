package com.projectsolution.analytics;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ClassifierTest {
    static final String CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    static final String SAFARI_IPAD = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    static final String EDGE_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
    static final String FIREFOX_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:132.0) Gecko/20100101 Firefox/132.0";

    @Test void classifiesCommonBrowsersIntoCoarseCategories() {
        assertEquals(new Classifier.Agent("mobile", "Chrome", "Android"), Classifier.agent(CHROME_ANDROID));
        assertEquals(new Classifier.Agent("tablet", "Safari", "iOS"), Classifier.agent(SAFARI_IPAD));
        assertEquals(new Classifier.Agent("desktop", "Edge", "Windows"), Classifier.agent(EDGE_WINDOWS));
        assertEquals(new Classifier.Agent("desktop", "Firefox", "macOS"), Classifier.agent(FIREFOX_MAC));
    }

    @Test void detectsBotsAndAutomation() {
        assertTrue(Classifier.isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"));
        assertTrue(Classifier.isBot("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36"));
        assertTrue(Classifier.isBot("curl/8.4.0"));
        assertTrue(Classifier.isBot("Java-http-client/25.0.2 extra padding"));
        assertTrue(Classifier.isBot(null));
        assertTrue(Classifier.isBot(""));
        assertFalse(Classifier.isBot(CHROME_ANDROID));
    }

    @Test void derivesTrafficSource() {
        assertEquals("direct", Classifier.source(null, null, null));
        assertEquals("search", Classifier.source("google.com", null, null));
        assertEquals("search", Classifier.source("google.co.in", null, null));
        assertEquals("social", Classifier.source("l.instagram.com", null, null));
        assertEquals("social", Classifier.source("t.co", null, null));
        assertEquals("referral", Classifier.source("college.edu.in", null, null));
        assertEquals("campaign", Classifier.source(null, "poster", "offline"));
        assertEquals("email", Classifier.source("google.com", "newsletter", "email"));
        assertEquals("social", Classifier.source(null, "instagram", "paid_social"));
    }

    @Test void referrerHostDropsOwnSiteAndMalformedValues() {
        assertEquals("google.com", Classifier.referrerHost("https://www.google.com/search?q=x", "theprojectsolution.in"));
        assertNull(Classifier.referrerHost("https://www.theprojectsolution.in/projects", "theprojectsolution.in"));
        assertNull(Classifier.referrerHost("not a url with spaces", null));
        assertNull(Classifier.referrerHost("", null));
    }

    @Test void normalisesPathsAndRejectsUnsafeOnes() {
        assertEquals("/projects/x", Classifier.path("/projects/x/?utm_source=a#top"));
        assertEquals("/", Classifier.path("/"));
        assertNull(Classifier.path("https://evil.example/"));
        assertNull(Classifier.path("//evil.example"));
        assertNull(Classifier.path("/a\nb"));
        assertNull(Classifier.path("/" + "a".repeat(600)));
    }

    @Test void countryOnlyAcceptsTwoLetterCodes() {
        assertEquals("IN", Classifier.country("in"));
        assertNull(Classifier.country("XX"));
        assertNull(Classifier.country("India"));
        assertNull(Classifier.country(null));
    }
}
