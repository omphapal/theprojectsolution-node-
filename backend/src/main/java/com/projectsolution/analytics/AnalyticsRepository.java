package com.projectsolution.analytics;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AnalyticsRepository extends JpaRepository<AnalyticsEvent, Long> {
    @Query(value = "select date_format(created_at, '%Y-%m-%d'), count(*) from analytics_events where event_type='page_view' and created_at >= :since group by date(created_at) order by date(created_at)", nativeQuery = true)
    List<Object[]> visitsByDay(@Param("since") Instant since);
    @Query(value = "select page_path, count(*) from analytics_events where event_type='page_view' and created_at >= :since group by page_path order by count(*) desc limit 8", nativeQuery = true)
    List<Object[]> topPages(@Param("since") Instant since);
    @Query(value = "select coalesce(referrer_host,'Direct'), count(*) from analytics_events where event_type='page_view' and created_at >= :since group by referrer_host order by count(*) desc limit 8", nativeQuery = true)
    List<Object[]> sources(@Param("since") Instant since);
    @Query(value = "select max(page_path), max(created_at) from analytics_events where event_type='page_view' and session_hash is not null and created_at >= :since group by session_hash order by max(created_at) desc limit 100", nativeQuery = true)
    List<Object[]> activeVisitors(@Param("since") Instant since);
}
