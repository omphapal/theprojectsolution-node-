package com.projectsolution.content;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CmsRecordRepository extends JpaRepository<CmsRecord, Long> {
    long countByResourceTypeAndPublishedTrueAndStatus(String resourceType, String status);
    Page<CmsRecord> findByResourceType(String resourceType, Pageable pageable);
    Page<CmsRecord> findByResourceTypeAndTitleContainingIgnoreCase(String resourceType, String q, Pageable pageable);
    List<CmsRecord> findByResourceTypeAndPublishedTrueAndStatusOrderByUpdatedAtDesc(String resourceType, String status);
    Optional<CmsRecord> findByResourceTypeAndSlugAndPublishedTrueAndStatus(String resourceType, String slug, String status);
}
