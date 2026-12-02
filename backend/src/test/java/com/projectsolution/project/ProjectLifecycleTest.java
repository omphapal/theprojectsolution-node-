package com.projectsolution.project;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ProjectLifecycleTest {
    @Test void newAndUpdatedProjectsRemainDraftUntilPublished() {
        Project project = new Project();
        project.update("sensor-monitor", "Sensor Monitor", "A useful summary", "IoT", "Electronics", "BTech", "Embedded", null, false, 0, null, null, "{}");
        assertEquals("DRAFT", project.getStatus());
        assertFalse(project.isPublished());
        project.publish(true);
        assertEquals("PUBLISHED", project.getStatus());
        assertTrue(project.isPublished());
        assertNotNull(project.getPublishedAt());
    }

    @Test void draftAndArchiveHidePreviouslyPublishedProjects() {
        Project project = new Project();
        project.update("sensor-monitor", "Sensor Monitor", "A useful summary", "IoT", null, null, null, null, false, 0, null, null, "{}");
        project.publish(true);
        project.status("ARCHIVED");
        assertEquals("ARCHIVED", project.getStatus());
        assertFalse(project.isPublished());
        project.status("DRAFT");
        assertEquals("DRAFT", project.getStatus());
    }

    @Test void refusesPublishingWithoutRequiredPublicSummary() {
        Project project = new Project();
        project.update("sensor-monitor", "Sensor Monitor", " ", null, null, null, null, null, false, 0, null, null, "{}");
        assertThrows(IllegalStateException.class, () -> project.publish(true));
    }

    @Test void rejectsStatusesThatWouldBypassLifecycleRules() {
        Project project = new Project();
        assertThrows(IllegalArgumentException.class, () -> project.status("PUBLISHED"));
        assertThrows(IllegalArgumentException.class, () -> project.status(null));
    }
}
