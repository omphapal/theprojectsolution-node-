package com.projectsolution.enquiry;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "custom_requests")
public class CustomRequest {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "reference_id", nullable = false, unique = true, length = 32) private String referenceId;
    @Column(nullable = false, length = 160) private String name;
    @Column(length = 254) private String email;
    @Column(nullable = false, length = 32) private String mobile;
    @Column(nullable = false, length = 24) private String status = "NEW";
    @Column(name = "payload_json", nullable = false, columnDefinition = "json") private String payloadJson;
    @Column(name = "files_json", nullable = false, columnDefinition = "json") private String filesJson;
    @Column(name = "submission_key", length = 64) private String submissionKey;
    @Column(name = "github_url", length = 300) private String githubUrl;
    @Column(name = "repository_json", columnDefinition = "json") private String repositoryJson;
    @Column(name = "summary_json", columnDefinition = "json") private String summaryJson;
    @Column(name = "project_name", length = 200) private String projectName;
    @Column(length = 64) private String domain;
    @Column(name = "internal_notes", columnDefinition = "text") private String internalNotes;
    @Column(name = "created_at", insertable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", insertable = false, updatable = false) private Instant updatedAt;
    protected CustomRequest() {}
    public CustomRequest(String ref, String name, String email, String mobile, String payload, String files) {
        this.referenceId = ref; this.name = name; this.email = email; this.mobile = mobile; this.payloadJson = payload; this.filesJson = files;
    }
    public Long getId() { return id; }
    public String getReferenceId() { return referenceId; }
    public String getName() { return name; }
    public String getEmail() { return email; }
    public String getMobile() { return mobile; }
    public String getStatus() { return status; }
    public String getPayloadJson() { return payloadJson; }
    public String getFilesJson() { return filesJson; }
    public Instant getCreatedAt() { return createdAt; }
    public String getSubmissionKey() { return submissionKey; }
    public String getGithubUrl() { return githubUrl; }
    public String getRepositoryJson() { return repositoryJson; }
    public String getSummaryJson() { return summaryJson; }
    /** Customize My Project details (V5): all optional. */
    public CustomRequest withCustomize(String submissionKey, String githubUrl, String repositoryJson, String summaryJson) {
        this.submissionKey = submissionKey; this.githubUrl = githubUrl; this.repositoryJson = repositoryJson; this.summaryJson = summaryJson; return this;
    }
    /** The admin workflow (V6). CLOSED is kept only for requests closed before V6. */
    public static final java.util.List<String> STATUSES = java.util.List.of("NEW", "UNDER_REVIEW", "CLARIFICATION", "IN_PROGRESS", "COMPLETED", "REJECTED");
    public void status(String status) {
        if (status == null || !(STATUSES.contains(status) || "CLOSED".equals(status))) throw new IllegalArgumentException("Choose one of the listed statuses.");
        this.status = status;
    }
    /** Project name and domain of the 4-step request form (V6), as columns for listing and filtering. */
    public CustomRequest withProject(String projectName, String domain) { this.projectName = projectName; this.domain = domain; return this; }
    public String getProjectName() { return projectName; }
    public String getDomain() { return domain; }
}
