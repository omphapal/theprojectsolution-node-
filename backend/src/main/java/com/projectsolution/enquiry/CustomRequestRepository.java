package com.projectsolution.enquiry;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomRequestRepository extends JpaRepository<CustomRequest, Long> {
    long countByStatus(String status);
    Page<CustomRequest> findByNameContainingIgnoreCaseOrEmailContainingIgnoreCaseOrReferenceIdContainingIgnoreCase(String name, String email, String referenceId, Pageable pageable);
}
