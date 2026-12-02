package com.projectsolution.common;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, Object>> status(ResponseStatusException ex, HttpServletRequest request) {
        HttpStatus code = HttpStatus.valueOf(ex.getStatusCode().value());
        return response(code, ex.getReason() == null ? code.getReasonPhrase() : ex.getReason(), request);
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Map<String, Object>> validation(MethodArgumentNotValidException ex, HttpServletRequest request) {
        var errors = new LinkedHashMap<String, String>();
        ex.getBindingResult().getFieldErrors().forEach(e -> errors.putIfAbsent(e.getField(), e.getDefaultMessage()));
        var body = body(HttpStatus.BAD_REQUEST, "Request validation failed", request); body.put("fields", errors);
        return ResponseEntity.badRequest().body(body);
    }
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Map<String, Object>> unreadable(HttpServletRequest request) { return response(HttpStatus.BAD_REQUEST, "Request body is missing or invalid", request); }
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<Map<String, Object>> conflict(DataIntegrityViolationException ex, HttpServletRequest request) { return response(HttpStatus.CONFLICT, "The change conflicts with an existing record or relationship", request); }
    @ExceptionHandler(Exception.class)
    ResponseEntity<Map<String, Object>> unexpected(Exception ex, HttpServletRequest request) {
        String requestId = request.getHeader("X-Request-Id");
        log.error("Unhandled API error requestId={} path={}", requestId, request.getRequestURI(), ex);
        return response(HttpStatus.INTERNAL_SERVER_ERROR, "The request could not be completed", request);
    }
    private ResponseEntity<Map<String, Object>> response(HttpStatus status, String message, HttpServletRequest request) {
        return ResponseEntity.status(status).body(body(status, message, request));
    }
    private Map<String, Object> body(HttpStatus status, String message, HttpServletRequest request) {
        var m = new LinkedHashMap<String, Object>(); m.put("timestamp", Instant.now().toString()); m.put("status", status.value());
        m.put("error", status.getReasonPhrase()); m.put("message", message); m.put("path", request.getRequestURI());
        String requestId = request.getHeader("X-Request-Id"); if (requestId != null && requestId.matches("[A-Za-z0-9-]{1,64}")) m.put("requestId", requestId);
        return m;
    }
}
