package com.projectsolution.admin;

import com.projectsolution.content.CmsRecordRepository;
import com.projectsolution.enquiry.CustomRequestRepository;
import com.projectsolution.enquiry.EnquiryRepository;
import com.projectsolution.project.ProjectRepository;
import com.projectsolution.taxonomy.TaxonomyRepository;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OverviewController {
    private final ProjectRepository projects;
    private final TaxonomyRepository taxonomies;
    private final EnquiryRepository enquiries;
    private final CustomRequestRepository requests;
    private final CmsRecordRepository content;
    public OverviewController(ProjectRepository projects, TaxonomyRepository taxonomies, EnquiryRepository enquiries, CustomRequestRepository requests, CmsRecordRepository content) {
        this.projects = projects; this.taxonomies = taxonomies; this.enquiries = enquiries; this.requests = requests; this.content = content;
    }
    @GetMapping("/admin/overview") public Map<String, Object> overview() {
        Map<String, Long> totals = Map.ofEntries(
            Map.entry("projects", projects.count()), Map.entry("publishedProjects", projects.countByPublishedTrueAndStatus("PUBLISHED")),
            Map.entry("draftProjects", projects.countByStatus("DRAFT")), Map.entry("domains", taxonomies.countByKindAndActiveTrue("DOMAIN")),
            Map.entry("branches", taxonomies.countByKindAndActiveTrue("BRANCH")), Map.entry("technologies", taxonomies.countByKindAndActiveTrue("TECHNOLOGY")),
            Map.entry("enquiries", enquiries.count()), Map.entry("openEnquiries", enquiries.countByStatus("NEW") + enquiries.countByStatus("IN_REVIEW")),
            Map.entry("customRequests", requests.count()), Map.entry("openCustomRequests", requests.countByStatus("NEW") + requests.countByStatus("IN_REVIEW")),
            Map.entry("faqs", content.countByResourceTypeAndPublishedTrueAndStatus("FAQ", "PUBLISHED")),
            Map.entry("articles", content.countByResourceTypeAndPublishedTrueAndStatus("ARTICLE", "PUBLISHED")));
        return Map.of("totals", totals);
    }
}
