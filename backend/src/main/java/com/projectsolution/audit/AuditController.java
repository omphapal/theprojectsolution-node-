package com.projectsolution.audit;

import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AuditController {
    private final AuditLogRepository logs;
    public AuditController(AuditLogRepository logs) { this.logs = logs; }
    @GetMapping("/admin/audit-logs") @Transactional(readOnly = true)
    public Map<String, Object> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize, @RequestParam(required = false) String q) {
        var pageable = PageRequest.of(Math.max(page - 1, 0), Math.min(Math.max(pageSize, 1), 100), Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<AuditLog> result = q == null || q.isBlank() ? logs.findAll(pageable) : logs.findByActorUsernameContainingIgnoreCaseOrActionContainingIgnoreCaseOrResourceTypeContainingIgnoreCase(q, q, q, pageable);
        return Map.of("items", result.getContent().stream().map(log -> Map.of("id", log.getId(), "actor", log.getActorUsername(), "action", log.getAction(), "resource", log.getResourceType(), "resourceId", log.getResourceId() == null ? "" : log.getResourceId(), "createdAt", String.valueOf(log.getCreatedAt()))).toList(), "total", result.getTotalElements(), "page", result.getNumber() + 1, "pageSize", result.getSize());
    }
}
