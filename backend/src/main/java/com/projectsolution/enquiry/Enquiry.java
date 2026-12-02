package com.projectsolution.enquiry;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "enquiries")
public class Enquiry {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "reference_id", nullable = false, unique = true, length = 32) private String referenceId;
    @Column(nullable = false, length = 160) private String name;
    @Column(nullable = false, length = 254) private String email;
    @Column(nullable = false, length = 32) private String mobile;
    @Column(length = 140) private String branch;
    @Column(length = 140) private String domain;
    @Column(name = "project_type", length = 100) private String projectType;
    @Column(name = "project_slug", length = 180) private String projectSlug;
    @Column(nullable = false, columnDefinition = "text") private String message;
    @Column(nullable = false, length = 24) private String status = "NEW";
    @Column(name = "consent_given", nullable = false) private boolean consentGiven;
    @Column(name = "internal_notes", columnDefinition = "text") private String internalNotes;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", insertable = false, updatable = false) private Instant updatedAt;
    protected Enquiry() {}
    public Enquiry(String referenceId, String name, String email, String mobile, String branch, String domain,
                   String projectType, String projectSlug, String message, boolean consentGiven) {
        this.referenceId = referenceId; this.name = name; this.email = email; this.mobile = mobile; this.branch = branch;
        this.domain = domain; this.projectType = projectType; this.projectSlug = projectSlug; this.message = message; this.consentGiven = consentGiven;
    }
    public Long getId() { return id; }
    public String getReferenceId() { return referenceId; }
    public String getName() { return name; }
    public String getEmail() { return email; }
    public String getMobile() { return mobile; }
    public String getBranch() { return branch; }
    public String getDomain() { return domain; }
    public String getProjectType() { return projectType; }
    public String getProjectSlug() { return projectSlug; }
    public String getMessage() { return message; }
    public String getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public void status(String status) {
        if (status == null || !java.util.Set.of("NEW", "IN_REVIEW", "RESPONDED", "CLOSED").contains(status)) throw new IllegalArgumentException("Invalid enquiry status.");
        this.status = status;
    }
}
