package com.projectsolution.project;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "projects")
public class Project {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, unique = true, length = 180) private String slug;
    @Column(nullable = false, length = 220) private String title;
    @Column(name = "abstract", length = 700) private String abstractText;
    @Column(length = 140) private String category;
    @Column(length = 140) private String branch;
    @Column(length = 100) private String degree;
    @Column(name = "project_type", length = 100) private String projectType;
    @Column(name = "thumbnail_url", length = 2048) private String thumbnailUrl;
    @Column(nullable = false) private boolean featured;
    @Column(nullable = false, length = 20) private String status = "DRAFT";
    @Column(nullable = false) private boolean published;
    @Column(name = "display_order", nullable = false) private int displayOrder;
    @Column(name = "seo_title", length = 220) private String seoTitle;
    @Column(name = "meta_description", length = 320) private String metaDescription;
    @Column(name = "details_json", nullable = false, columnDefinition = "json") private String detailsJson = "{}";
    @Column(name = "published_at") private Instant publishedAt;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", insertable = false, updatable = false) private Instant updatedAt;
    @Version @Column(nullable = false) private long version;

    protected Project() {}
    public Long getId() { return id; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getAbstractText() { return abstractText; }
    public String getCategory() { return category; }
    public String getBranch() { return branch; }
    public String getDegree() { return degree; }
    public String getProjectType() { return projectType; }
    public String getThumbnailUrl() { return thumbnailUrl; }
    public String getSeoTitle() { return seoTitle; }
    public String getMetaDescription() { return metaDescription; }
    public String getStatus() { return status; }
    public boolean isPublished() { return published; }
    public boolean isFeatured() { return featured; }
    public int getDisplayOrder() { return displayOrder; }
    public String getDetailsJson() { return detailsJson; }
    public Instant getPublishedAt() { return publishedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void update(String slug, String title, String abstractText, String category, String branch, String degree,
                       String projectType, String thumbnailUrl, boolean featured, int displayOrder,
                       String seoTitle, String metaDescription, String detailsJson) {
        this.slug = slug; this.title = title; this.abstractText = abstractText; this.category = category;
        this.branch = branch; this.degree = degree; this.projectType = projectType; this.thumbnailUrl = thumbnailUrl;
        this.featured = featured; this.displayOrder = displayOrder; this.seoTitle = seoTitle;
        this.metaDescription = metaDescription; this.detailsJson = detailsJson;
        this.status = "DRAFT"; this.published = false; this.publishedAt = null;
    }
    public void publish(boolean value) {
        if (value && (title == null || title.isBlank() || slug == null || slug.isBlank() || abstractText == null || abstractText.isBlank()))
            throw new IllegalStateException("A project needs a title, slug, and summary before publishing.");
        this.published = value; this.status = value ? "PUBLISHED" : "UNPUBLISHED";
        this.publishedAt = value && this.publishedAt == null ? Instant.now() : this.publishedAt;
        if (!value) this.publishedAt = null;
    }
    public void status(String next) {
        if (!"DRAFT".equals(next) && !"ARCHIVED".equals(next)) throw new IllegalArgumentException("Status must be DRAFT or ARCHIVED.");
        this.status = next; this.published = false;
        if ("DRAFT".equals(next)) this.publishedAt = null;
    }
}
