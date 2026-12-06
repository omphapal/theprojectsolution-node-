package com.projectsolution.lead;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class LeadController {
    private final LeadService leads;
    public LeadController(LeadService leads) { this.leads = leads; }

    /** Project-page form. Saves the lead + an interest in this project, then unlocks the catalogue (this project included) for this browser. */
    @PostMapping("/leads/interest")
    public ResponseEntity<Map<String, Object>> interest(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        return respond(HttpStatus.CREATED, leads.submitInterest(body, request));
    }

    /** The short form on project lists: records the domain of interest, then unlocks the whole catalogue for this browser. */
    @PostMapping("/leads/catalogue")
    public ResponseEntity<Map<String, Object>> catalogue(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        return respond(HttpStatus.CREATED, leads.submitCatalogue(body, request));
    }

    /** Customisation wizard final step. */
    @PostMapping("/leads/custom")
    public ResponseEntity<Map<String, Object>> custom(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        return respond(HttpStatus.CREATED, leads.submitCustom(body, request));
    }

    /** Prefill for a returning visitor: only what this browser submitted, read from the server-side session. */
    @GetMapping("/leads/me")
    public ResponseEntity<Map<String, Object>> me(HttpServletRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(leads.me(request));
    }

    /** "Not you?" / forget this device: revokes the session and clears the cookie. Stored enquiries are kept. */
    /** Turn the optional "use the projects I open to suggest better matches" permission on or off. */
    @PostMapping("/leads/activity")
    public Map<String, Object> activity(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        return leads.setActivitySharing(Boolean.TRUE.equals(body.get("share")), request);
    }

    @PostMapping("/leads/forget")
    public ResponseEntity<Map<String, Object>> forget(HttpServletRequest request) {
        ResponseCookie cleared = leads.forget(request);
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cleared.toString()).cacheControl(CacheControl.noStore()).body(Map.of("forgotten", true));
    }

    @GetMapping("/catalogue/projects/{slug}/details")
    public ResponseEntity<Map<String, Object>> details(@PathVariable String slug, HttpServletRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(leads.details(slug, request));
    }

    @ExceptionHandler(LeadService.FieldErrors.class)
    ResponseEntity<Map<String, Object>> invalid(LeadService.FieldErrors ex) {
        return ResponseEntity.badRequest().body(Map.of("status", 400, "error", "Bad Request", "message", "Please correct the highlighted fields.", "fieldErrors", ex.errors));
    }

    private static ResponseEntity<Map<String, Object>> respond(HttpStatus status, LeadService.Result result) {
        var builder = ResponseEntity.status(status).cacheControl(CacheControl.noStore());
        if (result.cookie() != null) builder.header(HttpHeaders.SET_COOKIE, result.cookie().toString());
        return builder.body(result.body());
    }
}
