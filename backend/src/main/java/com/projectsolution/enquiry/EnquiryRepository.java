package com.projectsolution.enquiry;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EnquiryRepository extends JpaRepository<Enquiry, Long> {
    long countByStatus(String status);
    Page<Enquiry> findByNameContainingIgnoreCaseOrEmailContainingIgnoreCaseOrReferenceIdContainingIgnoreCase(String name, String email, String referenceId, Pageable pageable);
}
