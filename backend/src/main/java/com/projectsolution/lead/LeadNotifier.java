package com.projectsolution.lead;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

/**
 * Tells the administrator about a new enquiry once it has been committed.
 * Always logged; additionally POSTed as JSON to app.notify.webhook-url when configured (e.g. a Slack/Teams/n8n
 * incoming webhook). The payload carries the reference, kind, project and domain only — no personal data —
 * so contact details stay inside the authenticated admin panel.
 */
@Component
public class LeadNotifier {
    private static final Logger log = LoggerFactory.getLogger(LeadNotifier.class);
    private final String webhook;
    private final String adminUrl;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    private final com.projectsolution.admin.AdminNotifications dashboard;

    public LeadNotifier(@Value("${app.notify.webhook-url:}") String webhook, @Value("${app.frontend-url:http://localhost:3000}") String frontend, JsonMapper json,
                        com.projectsolution.admin.AdminNotifications dashboard) {
        this.webhook = webhook == null ? "" : webhook.trim(); this.adminUrl = frontend.replaceAll("/+$", "") + "/admin/leads"; this.json = json; this.dashboard = dashboard;
    }

    /**
     * kind: CUSTOMIZE (project request form), CUSTOM (Unlock Projects wizard), PROJECT (one project), CATALOGUE (unlock form).
     * The dashboard notification is written now, inside the caller's transaction (so it exists only if the enquiry does);
     * the log line and the optional webhook run after commit.
     */
    public void newInterest(String reference, String kind, String project, String domain) {
        String title = switch (kind) {
            case "CUSTOMIZE" -> "New project request " + reference;
            case "CUSTOM" -> "New Unlock Projects enquiry " + reference;
            case "PROJECT" -> "New project enquiry " + reference;
            default -> "New lead " + reference;
        };
        dashboard.add("CUSTOMIZE".equals(kind) ? "REQUEST" : "LEAD", title, project + (domain == null || domain.isBlank() ? "" : " · " + domain),
            "CUSTOMIZE".equals(kind) ? "/admin/requests?ref=" + reference : "/admin/leads?ref=" + reference);
        Runnable send = () -> {
            log.info("New {} enquiry {} — {} [{}]", kind.toLowerCase(), reference, project, domain);
            if (webhook.isEmpty() || !webhook.startsWith("https://")) return;
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("event", "lead.interest"); payload.put("reference", reference); payload.put("kind", kind);
            payload.put("project", project); payload.put("domain", domain); payload.put("createdAt", Instant.now().toString());
            payload.put("text", "New " + ("CUSTOM".equals(kind) ? "custom project request" : "project enquiry") + " " + reference + ": " + project + " — " + adminUrl);
            HttpRequest req = HttpRequest.newBuilder(URI.create(webhook)).timeout(Duration.ofSeconds(8)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
            http.sendAsync(req, HttpResponse.BodyHandlers.discarding()).whenComplete((r, ex) -> {
                if (ex != null) log.warn("Enquiry webhook failed for {}: {}", reference, ex.getMessage());
                else if (r.statusCode() >= 300) log.warn("Enquiry webhook returned {} for {}", r.statusCode(), reference);
            });
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { send.run(); }
            });
        } else send.run();
    }
}
