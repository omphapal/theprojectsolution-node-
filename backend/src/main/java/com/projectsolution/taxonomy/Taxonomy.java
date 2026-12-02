package com.projectsolution.taxonomy;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "taxonomies", uniqueConstraints = @UniqueConstraint(name = "uq_taxonomy_kind_slug", columnNames = {"kind", "slug"}))
public class Taxonomy {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(nullable = false, length = 32) private String kind;
    @Column(nullable = false, length = 160) private String slug;
    @Column(nullable = false, length = 180) private String name;
    @Column(columnDefinition = "text") private String description;
    @Column(name = "image_url", length = 2048) private String imageUrl;
    @Column(name = "display_order", nullable = false) private int displayOrder;
    @Column(nullable = false) private boolean active = true;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;

    protected Taxonomy() {}
    public Taxonomy(String kind) { this.kind = kind; this.active = true; }
    public Long getId() { return id; }
    public String getKind() { return kind; }
    public String getSlug() { return slug; }
    public String getName() { return name; }
    public String getDescription() { return description; }
    public String getImageUrl() { return imageUrl; }
    public boolean isActive() { return active; }
    public int getDisplayOrder() { return displayOrder; }
    public void update(String slug, String name, String description, String imageUrl, int order) {
        this.slug = slug; this.name = name; this.description = description; this.imageUrl = imageUrl; this.displayOrder = order;
    }
}
