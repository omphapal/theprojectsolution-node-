package com.projectsolution.analytics;

import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Deletes visitor analytics older than ANALYTICS_RETENTION_DAYS (default 395, about 13 months). 0 disables purging. */
@Component
public class AnalyticsRetention {
    private static final Logger log = LoggerFactory.getLogger(AnalyticsRetention.class);
    private final AnalyticsStore store;
    private final int days;

    public AnalyticsRetention(AnalyticsStore store, @Value("${app.analytics.retention-days:395}") int days) {
        this.store = store;
        this.days = days;
    }

    @Scheduled(cron = "${app.analytics.retention-cron:0 30 3 * * *}", zone = "UTC")
    public void purge() {
        if (days <= 0) return;
        int removed = store.purgeOlderThan(Instant.now().minus(Duration.ofDays(days)));
        if (removed > 0) log.info("Analytics retention removed {} rows older than {} days.", removed, days);
    }
}
