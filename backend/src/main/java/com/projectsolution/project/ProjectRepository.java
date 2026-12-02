package com.projectsolution.project;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, Long> {
    long countByStatus(String status);
    long countByPublishedTrueAndStatus(String status);
    Optional<Project> findBySlugAndPublishedTrueAndStatus(String slug, String status);
    @Query("""
        select p from Project p where
          (:publicOnly = false or (p.published = true and p.status = 'PUBLISHED')) and
          (:status is null or p.status = :status) and
          (:category is null or lower(coalesce(p.category,'')) = lower(:category)) and
          (:branch is null or lower(coalesce(p.branch,'')) = lower(:branch)) and
          (:degree is null or lower(coalesce(p.degree,'')) = lower(:degree)) and
          (:projectType is null or lower(coalesce(p.projectType,'')) = lower(:projectType)) and
          (:q is null or lower(p.title) like lower(concat('%',:q,'%')) or lower(coalesce(p.abstractText,'')) like lower(concat('%',:q,'%')) or lower(coalesce(p.detailsJson,'')) like lower(concat('%',:q,'%'))) and
          (:technology is null or lower(coalesce(p.detailsJson,'')) like lower(concat('%',:technology,'%'))) and
          (:featuredOnly = false or p.featured = true)
        """)
    Page<Project> search(@Param("publicOnly") boolean publicOnly, @Param("status") String status,
        @Param("category") String category, @Param("branch") String branch, @Param("degree") String degree,
        @Param("projectType") String projectType, @Param("q") String q, @Param("technology") String technology,
        @Param("featuredOnly") boolean featuredOnly, Pageable pageable);
    Page<Project> findByCategoryIgnoreCaseAndPublishedTrueAndStatus(String category, String status, Pageable pageable);
}
