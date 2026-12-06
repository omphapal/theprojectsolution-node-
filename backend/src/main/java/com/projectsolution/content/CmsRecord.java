package com.projectsolution.content;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "cms_records")
public class CmsRecord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "resource_type", nullable = false, length = 48) private String resourceType;
    @Column(length = 180) private String slug;
    @Column(nullable = false, length = 220) private String title;
    @Column(nullable = false, length = 24) private String status = "DRAFT";
    @Column(nullable = false) private boolean published;
    @Column(name = "payload_json", nullable = false, columnDefinition = "json") private String payloadJson;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", insertable = false, updatable = false) private Instant updatedAt;
    protected CmsRecord() {}
    public CmsRecord(String resourceType, String slug, String title, String payloadJson) {
        this.resourceType = resourceType; this.slug = slug; this.title = title; this.payloadJson = payloadJson;
    }
    public Long getId() { return id; }
    public String getResourceType() { return resourceType; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getStatus() { return status; }
    public boolean isPublished() { return published; }
    public String getPayloadJson() { return payloadJson; }
    public Instant getUpdatedAt() { return updatedAt; }
    /** Replaces the editable content; status and publication are changed only through lifecycle(). */
    public void edit(String slug, String title, String payloadJson) { this.slug = slug; this.title = title; this.payloadJson = payloadJson; }
    public void lifecycle(String status, Boolean published) {
        if (status != null) {
            if (!java.util.Set.of("NEW", "IN_REVIEW", "RESPONDED", "CLOSED", "DRAFT", "ARCHIVED", "PUBLISHED", "UNPUBLISHED").contains(status)) throw new IllegalArgumentException("Invalid record status.");
            this.status = status;
        }
        if (published != null) { this.published = published; this.status = published ? "PUBLISHED" : ("ARCHIVED".equals(this.status) ? "ARCHIVED" : "UNPUBLISHED"); }
    }
}
