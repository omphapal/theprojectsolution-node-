package com.projectsolution.audit;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
public class AuditService {
    private final AuditLogRepository logs;
    public AuditService(AuditLogRepository logs) { this.logs = logs; }
    public void record(String action, String resource, Object id) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String actor = auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal()) ? "public" : auth.getName();
        logs.save(new AuditLog(actor, action, resource, id == null ? null : String.valueOf(id)));
    }
}
