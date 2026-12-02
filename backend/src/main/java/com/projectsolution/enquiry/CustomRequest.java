package com.projectsolution.enquiry;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "custom_requests")
public class CustomRequest {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "reference_id", nullable = false, unique = true, length = 32) private String referenceId;
    @Column(nullable = false, length = 160) private String name;
    @Column(nullable = false, length = 254) private String email;
    @Column(nullable = false, length = 32) private String mobile;
    @Column(nullable = false, length = 24) private String status = "NEW";
    @Column(name = "payload_json", nullable = false, columnDefinition = "json") private String payloadJson;
    @Column(name = "files_json", nullable = false, columnDefinition = "json") private String filesJson;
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
    public void status(String status) {
        if (status == null || !java.util.Set.of("NEW", "IN_REVIEW", "RESPONDED", "CLOSED").contains(status)) throw new IllegalArgumentException("Invalid request status.");
        this.status = status;
    }
}
