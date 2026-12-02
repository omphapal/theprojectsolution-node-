package com.projectsolution.enquiry;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;
import com.projectsolution.audit.AuditService;

@RestController
public class CustomRequestController {
    private static final Map<String, String> MIME_EXT = Map.of(
        "application/pdf", ".pdf", "image/png", ".png", "image/jpeg", ".jpg",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx",
        "application/msword", ".doc", "application/vnd.ms-powerpoint", ".ppt",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx");
    private final CustomRequestRepository requests;
    private final JsonMapper json;
    private final AuditService audit;
    @Value("${app.storage-location:./storage}") private String storageLocation;
    public CustomRequestController(CustomRequestRepository requests, JsonMapper json, AuditService audit) { this.requests = requests; this.json = json; this.audit = audit; }

    @PostMapping(value = "/requests/custom", consumes = "multipart/form-data") @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, String> create(@RequestPart("payload") String rawPayload, @RequestPart(value = "files", required = false) List<MultipartFile> uploaded) {
        Map<?, ?> payload;
        try { payload = json.readValue(rawPayload, Map.class); } catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The request payload must be valid JSON."); }
        String name = value(payload, "name"), email = value(payload, "email"), mobile = value(payload, "mobile");
        if (name == null || name.length() < 2 || name.length() > 160 || email == null || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || email.length() > 254 || mobile == null || !mobile.matches("^[+\\d][\\d\\s-]{8,14}$"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid name, email, and mobile number are required.");
        if (!Boolean.TRUE.equals(payload.get("consent")) && !Boolean.TRUE.equals(payload.get("consentGiven"))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Consent is required.");
        List<MultipartFile> files = uploaded == null ? List.of() : uploaded.stream().filter(f -> !f.isEmpty()).toList();
        if (files.size() > 5) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At most five reference files may be attached.");
        Path root = Path.of(storageLocation).toAbsolutePath().normalize(); List<Path> saved = new ArrayList<>(); List<Map<String, Object>> metadata = new ArrayList<>();
        try {
            Files.createDirectories(root);
            for (MultipartFile file : files) {
                String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
                String ext = MIME_EXT.get(mime);
                if (ext == null || file.getSize() > 10L * 1024 * 1024 || !signatureMatches(mime, file.getBytes())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "An attached file has an unsupported type or is larger than 10 MB.");
                String key = UUID.randomUUID() + ext; Path target = root.resolve(key).normalize();
                if (!target.startsWith(root)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path.");
                Files.write(target, file.getBytes()); saved.add(target);
                metadata.add(Map.of("name", safeName(file.getOriginalFilename()), "sizeBytes", file.getSize(), "mediaType", mime, "storageKey", key));
            }
            String ref = "TPS-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            CustomRequest record = requests.save(new CustomRequest(ref, name.trim(), email.trim().toLowerCase(), mobile.trim(), json.writeValueAsString(payload), json.writeValueAsString(metadata)));
            audit.record("SUBMIT", "CUSTOM_REQUEST", record.getReferenceId());
            return Map.of("referenceId", record.getReferenceId());
        } catch (IOException ex) {
            delete(saved); throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Reference files could not be stored.");
        } catch (RuntimeException ex) {
            delete(saved); throw ex;
        }
    }

    @GetMapping("/admin/custom-requests") @Transactional(readOnly = true)
    public Map<String, Object> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String q) {
        var pageable = PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(pageSize, 1), 100), Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<CustomRequest> result = q == null || q.isBlank() ? requests.findAll(pageable) : requests.findByNameContainingIgnoreCaseOrEmailContainingIgnoreCaseOrReferenceIdContainingIgnoreCase(q, q, q, pageable);
        return Map.of("items", result.getContent().stream().map(this::row).toList(), "total", result.getTotalElements(), "page", result.getNumber() + 1, "pageSize", result.getSize());
    }
    @PatchMapping("/admin/custom-requests/{id}/status")
    public Map<String, Object> status(@PathVariable long id, @RequestBody Map<String, String> body) {
        CustomRequest request = requests.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom request not found"));
        try { request.status(body.get("status")); } catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage()); }
        audit.record("STATUS_" + request.getStatus(), "CUSTOM_REQUEST", id);
        return row(request);
    }
    private Map<String, Object> row(CustomRequest r) {
        var row = new LinkedHashMap<String, Object>();
        try { row.putAll((Map<String, Object>) json.readValue(r.getPayloadJson(), Map.class)); } catch (RuntimeException ignored) { }
        try { row.put("files", json.readValue(r.getFilesJson(), List.class)); } catch (RuntimeException ignored) { }
        row.put("id", r.getId()); row.put("referenceId", r.getReferenceId()); row.put("name", r.getName()); row.put("email", r.getEmail()); row.put("mobile", r.getMobile()); row.put("status", r.getStatus());
        if (r.getCreatedAt() != null) row.put("createdAt", r.getCreatedAt().toString()); return row;
    }
    private static String value(Map<?, ?> map, String key) { Object v = map.get(key); return v == null ? null : String.valueOf(v).trim(); }
    private static String safeName(String name) { if (name == null) return "reference"; String base = Path.of(name.replace('\\', '/')).getFileName().toString().replaceAll("[^A-Za-z0-9._ -]", "_"); return base.substring(0, Math.min(base.length(), 160)); }
    private static boolean signatureMatches(String mime, byte[] b) {
        if (b.length < 4) return false;
        return switch (mime) {
            case "application/pdf" -> b.length >= 5 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F' && b[4] == '-';
            case "image/png" -> b.length >= 8 && (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
            case "image/jpeg" -> (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8 && (b[2] & 0xff) == 0xff;
            case "application/msword", "application/vnd.ms-powerpoint" -> (b[0] & 0xff) == 0xd0 && (b[1] & 0xff) == 0xcf && (b[2] & 0xff) == 0x11 && (b[3] & 0xff) == 0xe0;
            default -> b.length >= 4 && b[0] == 'P' && b[1] == 'K' && b[2] == 3 && b[3] == 4;
        };
    }
    private static void delete(List<Path> paths) { for (Path path : paths) try { Files.deleteIfExists(path); } catch (IOException ignored) { } }
}
