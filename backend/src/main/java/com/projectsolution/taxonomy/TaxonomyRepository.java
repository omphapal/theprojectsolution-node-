package com.projectsolution.taxonomy;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaxonomyRepository extends JpaRepository<Taxonomy, Long> {
    long countByKindAndActiveTrue(String kind);
    List<Taxonomy> findByKindAndActiveTrueOrderByDisplayOrderAscNameAsc(String kind);
    Page<Taxonomy> findByKindAndNameContainingIgnoreCaseOrKindAndSlugContainingIgnoreCase(String kind1, String name, String kind2, String slug, Pageable pageable);
    Page<Taxonomy> findByKind(String kind, Pageable pageable);
    Optional<Taxonomy> findByIdAndKind(Long id, String kind);
}
