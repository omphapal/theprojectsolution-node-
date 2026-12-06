package com.projectsolution.enquiry;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.projectsolution.audit.AuditService;

@RestController
public class EnquiryController {
    private final EnquiryRepository enquiries;
    private final AuditService audit;
    private final com.projectsolution.admin.AdminNotifications dashboard;
    public EnquiryController(EnquiryRepository enquiries, AuditService audit, com.projectsolution.admin.AdminNotifications dashboard) { this.enquiries = enquiries; this.audit = audit; this.dashboard = dashboard; }

    @PostMapping("/enquiries") @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, String> create(@Valid @RequestBody Submission body) {
        if (!body.consentGiven()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Consent is required.");
        String message = body.description().trim() + (body.additional() == null || body.additional().isBlank() ? "" : "\n\n" + body.additional().trim());
        String ref = "TPS-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Enquiry saved = enquiries.save(new Enquiry(ref, body.name().trim(), body.email().trim().toLowerCase(), body.mobile().trim(), body.branch(), body.domain(), body.projectType(), body.projectSlug(), message, true));
        audit.record("SUBMIT", "ENQUIRY", saved.getReferenceId());
        dashboard.add("ENQUIRY", "New contact enquiry " + saved.getReferenceId(), body.domain() == null || body.domain().isBlank() ? "From the contact form" : "About " + body.domain(), "/admin/enquiries");
        return Map.of("referenceId", saved.getReferenceId());
    }

    @GetMapping("/admin/enquiries") @Transactional(readOnly = true)
    public Map<String, Object> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String q) {
        var pageable = PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(pageSize, 1), 100), Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<Enquiry> result = q == null || q.isBlank() ? enquiries.findAll(pageable) : enquiries.findByNameContainingIgnoreCaseOrEmailContainingIgnoreCaseOrReferenceIdContainingIgnoreCase(q, q, q, pageable);
        return Map.of("items", result.getContent().stream().map(this::row).toList(), "total", result.getTotalElements(), "page", result.getNumber() + 1, "pageSize", result.getSize());
    }

    @PatchMapping("/admin/enquiries/{id}/status")
    @Transactional // without it the entity is detached (open-in-view is off) and the new status is never written
    public Map<String, Object> status(@PathVariable long id, @RequestBody Map<String, String> body) {
        Enquiry enquiry = enquiries.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Enquiry not found"));
        try { enquiry.status(body.get("status")); } catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage()); }
        audit.record("STATUS_" + enquiry.getStatus(), "ENQUIRY", id);
        return row(enquiry);
    }

    private Map<String, Object> row(Enquiry e) {
        var row = new java.util.LinkedHashMap<String, Object>(); row.put("id", e.getId()); row.put("referenceId", e.getReferenceId());
        row.put("name", e.getName()); row.put("email", e.getEmail()); row.put("mobile", e.getMobile()); row.put("status", e.getStatus());
        if (e.getBranch() != null) row.put("branch", e.getBranch()); if (e.getDomain() != null) row.put("domain", e.getDomain());
        if (e.getProjectType() != null) row.put("projectType", e.getProjectType()); if (e.getProjectSlug() != null) row.put("projectSlug", e.getProjectSlug());
        row.put("message", e.getMessage()); if (e.getCreatedAt() != null) row.put("createdAt", e.getCreatedAt().toString()); return row;
    }

    public record Submission(@NotBlank @Size(max = 160) String name, @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Pattern(regexp = "^[+\\d][\\d\\s-]{8,14}$") String mobile, String branch, String domain,
        String projectType, String projectSlug, @NotBlank @Size(min = 15, max = 8000) String description,
        @Size(max = 4000) String additional, boolean consentGiven) {}
}
