package com.projectsolution.analytics;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "analytics_events")
public class AnalyticsEvent {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "event_type", nullable = false, length = 48) private String eventType;
    @Column(name = "page_path", nullable = false, length = 512) private String pagePath;
    @Column(name = "referrer_host", length = 255) private String referrerHost;
    @Column(name = "session_hash", length = 64) private String sessionHash;
    @Column(length = 32) private String viewport;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    protected AnalyticsEvent() {}
    public AnalyticsEvent(String type, String path, String host, String hash, String viewport) {
        this.eventType = type; this.pagePath = path; this.referrerHost = host; this.sessionHash = hash; this.viewport = viewport;
    }
}
