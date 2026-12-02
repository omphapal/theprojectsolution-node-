package com.projectsolution.enquiry;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class EnquiryStatusTest {
    @Test void acceptsOnlySupportedSubmissionStates() {
        Enquiry enquiry = new Enquiry("TPS-12345678", "Test Person", "test@example.com", "+1234567890", null, null, null, null, "A test enquiry", true);
        enquiry.status("IN_REVIEW");
        assertEquals("IN_REVIEW", enquiry.getStatus());
        assertThrows(IllegalArgumentException.class, () -> enquiry.status("PUBLISHED"));
        assertThrows(IllegalArgumentException.class, () -> enquiry.status(null));
    }
}
