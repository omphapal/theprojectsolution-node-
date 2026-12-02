package com.projectsolution.audit;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "audit_logs")
public class AuditLog {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "actor_username", nullable = false, length = 80) private String actorUsername;
    @Column(nullable = false, length = 80) private String action;
    @Column(name = "resource_type", nullable = false, length = 48) private String resourceType;
    @Column(name = "resource_id", length = 80) private String resourceId;
    @Column(name = "request_id", length = 64) private String requestId;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    protected AuditLog() {}
    public AuditLog(String actor, String action, String resource, String resourceId) { this.actorUsername = actor; this.action = action; this.resourceType = resource; this.resourceId = resourceId; }
    public Long getId() { return id; }
    public String getActorUsername() { return actorUsername; }
    public String getAction() { return action; }
    public String getResourceType() { return resourceType; }
    public String getResourceId() { return resourceId; }
    public Instant getCreatedAt() { return createdAt; }
}
