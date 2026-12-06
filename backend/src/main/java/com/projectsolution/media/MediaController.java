package com.projectsolution.media;

import com.projectsolution.audit.AuditService;
import com.projectsolution.enquiry.UploadPolicy;
import jakarta.servlet.http.HttpServletResponse;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/**
 * Media library for public website images (project pictures, gallery, banners). Student request files are a different,
 * private store and never appear here.
 *
 * Uploads must really be JPG, PNG or WebP (checked by content, not by name). Large JPG/PNG pictures are resized to at
 * most 2000 px on the longest side and re-compressed when that makes them smaller; WebP files are kept as they are.
 * Images are served at /media/{key}; a file is never removed while the website still uses it unless the admin
 * confirms after seeing where it is used.
 */
@RestController
public class MediaController {
    static final int MAX_SIDE = 2000;
    static final long MAX_PIXELS = 60_000_000L; // refuse "decompression bombs" before decoding
    static final Pattern KEY = Pattern.compile("[0-9a-f-]{36}\\.(jpg|png|webp)");
    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final Path root;
    private final long maxBytes;

    public MediaController(JdbcTemplate jdbc, AuditService audit, @Value("${app.storage-location:./storage}") String storage,
                           @Value("${app.media.max-file-mb:8}") int maxMb) {
        this.jdbc = jdbc; this.audit = audit; this.root = Path.of(storage).toAbsolutePath().normalize().resolve("media"); this.maxBytes = Math.max(1, maxMb) * 1024L * 1024L;
    }

    // ------------------------------------------------------------ public

    @GetMapping("/media/{key}")
    public void serve(@PathVariable String key, HttpServletResponse response) throws IOException {
        if (!KEY.matcher(key).matches()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        Path file = root.resolve(key).normalize();
        if (!file.startsWith(root) || !Files.isRegularFile(file)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        response.setContentType(key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "public, max-age=3600"); // replaced images keep their address
        response.setContentLengthLong(Files.size(file));
        try (InputStream in = Files.newInputStream(file)) { in.transferTo(response.getOutputStream()); }
    }

    // ------------------------------------------------------------ admin

    @GetMapping("/admin/media") @Transactional(readOnly = true)
    public Map<String, Object> list(@RequestParam(required = false) String q, @RequestParam(required = false) String folder,
                                    @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "40") int pageSize) {
        int size = Math.min(Math.max(pageSize, 1), 100); long offset = (Math.max(page, 1) - 1L) * size;
        StringBuilder where = new StringBuilder(" WHERE 1 = 1"); List<Object> args = new ArrayList<>();
        if (q != null && !q.isBlank()) { where.append(" AND (original_name LIKE ? OR alt_text LIKE ?)"); String like = "%" + q.strip().replace("%", "\\%").replace("_", "\\_") + "%"; args.add(like); args.add(like); }
        if (folder != null && !folder.isBlank()) { where.append(" AND folder = ?"); args.add(folder); }
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM media_assets" + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args); pageArgs.add(size); pageArgs.add(offset);
        List<Map<String, Object>> items = jdbc.queryForList("SELECT * FROM media_assets" + where + " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?", pageArgs.toArray())
            .stream().map(MediaController::row).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("items", items); out.put("total", total == null ? 0 : total); out.put("page", Math.max(page, 1)); out.put("pageSize", size);
        out.put("folders", jdbc.queryForList("SELECT folder, COUNT(*) AS count FROM media_assets GROUP BY folder ORDER BY folder"));
        return out;
    }

    @PostMapping(value = "/admin/media", consumes = "multipart/form-data") @Transactional
    public ResponseEntity<Map<String, Object>> upload(@RequestPart("file") MultipartFile file, @RequestParam(required = false) String folder,
                                                      @RequestParam(required = false) String alt, Authentication auth) throws IOException {
        Prepared p = prepare(file);
        String sha = sha256(p.bytes());
        var existing = jdbc.queryForList("SELECT * FROM media_assets WHERE sha256 = ? LIMIT 1", sha);
        if (!existing.isEmpty()) {
            Map<String, Object> row = row(existing.get(0)); row.put("duplicate", true);
            return ResponseEntity.ok(row); // the same picture is already in the library: reuse it
        }
        String key = UUID.randomUUID() + "." + p.ext();
        Files.createDirectories(root);
        Path target = root.resolve(key);
        Files.write(target, p.bytes(), StandardOpenOption.CREATE_NEW);
        try {
            jdbc.update("INSERT INTO media_assets (storage_key, original_name, media_type, size_bytes, width, height, alt_text, folder, sha256, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                key, UploadPolicy.safeName(file.getOriginalFilename()), p.mediaType(), (long) p.bytes().length, p.width(), p.height(),
                text(alt, 300), folderName(folder), sha, auth.getName());
        } catch (RuntimeException ex) { Files.deleteIfExists(target); throw ex; }
        audit.record("UPLOAD", "MEDIA", key);
        Map<String, Object> row = row(jdbc.queryForMap("SELECT * FROM media_assets WHERE storage_key = ?", key));
        row.put("optimised", p.optimised()); row.put("originalBytes", file.getSize());
        return ResponseEntity.status(HttpStatus.CREATED).body(row);
    }

    /** Rename, describe (alt text) or move to another folder. */
    @PutMapping("/admin/media/{id}") @Transactional
    public Map<String, Object> update(@PathVariable long id, @RequestBody Map<String, Object> body) {
        Map<String, Object> m = find(id);
        String name = body.containsKey("name") ? text(body.get("name"), 200) : String.valueOf(m.get("original_name"));
        if (name == null || name.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Give the image a name.");
        String alt = body.containsKey("alt") ? text(body.get("alt"), 300) : (String) m.get("alt_text");
        String folder = body.containsKey("folder") ? folderName(String.valueOf(body.get("folder"))) : String.valueOf(m.get("folder"));
        jdbc.update("UPDATE media_assets SET original_name = ?, alt_text = ?, folder = ? WHERE id = ?", UploadPolicy.safeName(name), alt, folder, id);
        audit.record("UPDATE", "MEDIA", id);
        return row(find(id));
    }

    /** Replace the picture but keep its address, so every page that uses it shows the new one. Same file type only. */
    @PostMapping(value = "/admin/media/{id}/replace", consumes = "multipart/form-data") @Transactional
    public Map<String, Object> replace(@PathVariable long id, @RequestPart("file") MultipartFile file) throws IOException {
        Map<String, Object> m = find(id);
        Prepared p = prepare(file);
        if (!p.mediaType().equals(m.get("media_type")))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Replace it with the same kind of file (" + label(String.valueOf(m.get("media_type"))) + "), or upload the new picture separately.");
        Path target = root.resolve(String.valueOf(m.get("storage_key"))).normalize();
        if (!target.startsWith(root)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        Path temp = Files.createTempFile(root, "replace-", ".tmp");
        Files.write(temp, p.bytes());
        Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        jdbc.update("UPDATE media_assets SET size_bytes = ?, width = ?, height = ?, sha256 = ? WHERE id = ?", (long) p.bytes().length, p.width(), p.height(), sha256(p.bytes()), id);
        audit.record("REPLACE", "MEDIA", id);
        return row(find(id));
    }

    @GetMapping("/admin/media/{id}/usage") @Transactional(readOnly = true)
    public Map<String, Object> usage(@PathVariable long id) {
        return Map.of("usedIn", usedIn(String.valueOf(find(id).get("storage_key"))));
    }

    /** Remove an image. If the website still uses it, nothing is deleted unless force=true (after the admin saw where). */
    @DeleteMapping("/admin/media/{id}") @Transactional
    public ResponseEntity<Map<String, Object>> delete(@PathVariable long id, @RequestParam(defaultValue = "false") boolean force) throws IOException {
        Map<String, Object> m = find(id);
        String key = String.valueOf(m.get("storage_key"));
        List<Map<String, Object>> used = usedIn(key);
        if (!used.isEmpty() && !force)
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "This image is still used on the website.", "usedIn", used));
        jdbc.update("DELETE FROM media_assets WHERE id = ?", id);
        Path file = root.resolve(key).normalize();
        if (file.startsWith(root)) Files.deleteIfExists(file);
        audit.record(force && !used.isEmpty() ? "DELETE_IN_USE" : "DELETE", "MEDIA", key);
        return ResponseEntity.ok(Map.of("deleted", true, "wasUsedIn", used.size()));
    }

    // ------------------------------------------------------------ helpers

    record Prepared(byte[] bytes, String mediaType, String ext, Integer width, Integer height, boolean optimised) {}

    Prepared prepare(MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an image to upload.");
        if (file.getSize() > maxBytes) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That image is larger than " + maxBytes / 1024 / 1024 + " MB. Save a smaller version and try again.");
        byte[] bytes = file.getBytes();
        String type = UploadPolicy.sniff(bytes);
        if (type == null || !type.startsWith("image/")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only JPG, PNG and WebP pictures can be added to the website.");
        String ext = switch (type) { case "image/png" -> "png"; case "image/webp" -> "webp"; default -> "jpg"; };
        if ("image/webp".equals(type)) { int[] d = webpSize(bytes); return new Prepared(bytes, type, ext, d == null ? null : d[0], d == null ? null : d[1], false); }
        int[] dims = headerSize(bytes);
        if (dims == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This picture could not be read. Export it again as JPG or PNG.");
        if ((long) dims[0] * dims[1] > MAX_PIXELS) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This picture is too large in pixels. Resize it below 7000 × 7000 and try again.");
        if (Math.max(dims[0], dims[1]) <= MAX_SIDE && bytes.length < 600 * 1024) return new Prepared(bytes, type, ext, dims[0], dims[1], false);
        BufferedImage src = ImageIO.read(new ByteArrayInputStream(bytes));
        if (src == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This picture could not be read. Export it again as JPG or PNG.");
        BufferedImage img = scale(src, "image/png".equals(type));
        byte[] out = encode(img, ext);
        // Oversized pictures are always resized; a re-encode of a normal-sized one is kept only when it saves bytes.
        boolean use = out != null && (Math.max(dims[0], dims[1]) > MAX_SIDE || out.length < bytes.length);
        return use ? new Prepared(out, type, ext, img.getWidth(), img.getHeight(), true) : new Prepared(bytes, type, ext, dims[0], dims[1], false);
    }

    private static BufferedImage scale(BufferedImage src, boolean alpha) {
        int w = src.getWidth(), h = src.getHeight();
        double f = Math.min(1.0, (double) MAX_SIDE / Math.max(w, h));
        int nw = Math.max(1, (int) Math.round(w * f)), nh = Math.max(1, (int) Math.round(h * f));
        BufferedImage dst = new BufferedImage(nw, nh, alpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        var g = dst.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        if (!alpha) { g.setColor(java.awt.Color.WHITE); g.fillRect(0, 0, nw, nh); }
        g.drawImage(src, 0, 0, nw, nh, null);
        g.dispose();
        return dst;
    }

    private static byte[] encode(BufferedImage img, String ext) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if ("png".equals(ext)) { ImageIO.write(img, "png", out); return out.toByteArray(); }
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpeg");
        if (!writers.hasNext()) return null;
        ImageWriter w = writers.next();
        ImageWriteParam p = w.getDefaultWriteParam();
        p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT); p.setCompressionQuality(0.85f);
        try (ImageOutputStream ios = ImageIO.createImageOutputStream(out)) { w.setOutput(ios); w.write(null, new IIOImage(img, null, null), p); } finally { w.dispose(); }
        return out.toByteArray();
    }

    /** Width and height from the file header, without decoding the pixels. */
    static int[] headerSize(byte[] bytes) {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) return null;
            ImageReader r = readers.next();
            try { r.setInput(in); return new int[] { r.getWidth(0), r.getHeight(0) }; } finally { r.dispose(); }
        } catch (IOException ex) { return null; }
    }

    /** WebP canvas size (VP8, VP8L or VP8X header); null if the header is unusual. */
    static int[] webpSize(byte[] b) {
        if (b.length < 30) return null;
        String chunk = new String(b, 12, 4, java.nio.charset.StandardCharsets.US_ASCII);
        switch (chunk) {
            case "VP8 ": return new int[] { ((b[26] & 0xff) | (b[27] & 0xff) << 8) & 0x3fff, ((b[28] & 0xff) | (b[29] & 0xff) << 8) & 0x3fff };
            case "VP8L": { int v = (b[21] & 0xff) | (b[22] & 0xff) << 8 | (b[23] & 0xff) << 16 | (b[24] & 0xff) << 24; return new int[] { (v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1 }; }
            case "VP8X": return new int[] { ((b[24] & 0xff) | (b[25] & 0xff) << 8 | (b[26] & 0xff) << 16) + 1, ((b[27] & 0xff) | (b[28] & 0xff) << 8 | (b[29] & 0xff) << 16) + 1 };
            default: return null;
        }
    }

    /** Where the website uses an image: projects (picture, gallery, any detail), website content, categories. */
    List<Map<String, Object>> usedIn(String key) {
        String like = "%" + key + "%";
        List<Map<String, Object>> out = new ArrayList<>();
        out.addAll(jdbc.queryForList("SELECT 'Project' AS kind, title AS name, id FROM projects WHERE thumbnail_url LIKE ? OR CAST(details_json AS CHAR) LIKE ? LIMIT 50", like, like));
        out.addAll(jdbc.queryForList("SELECT 'Website content' AS kind, title AS name, id FROM cms_records WHERE CAST(payload_json AS CHAR) LIKE ? AND status <> 'ARCHIVED' LIMIT 50", like));
        out.addAll(jdbc.queryForList("SELECT 'Category' AS kind, name, id FROM taxonomies WHERE image_url LIKE ? LIMIT 50", like));
        return out;
    }

    private Map<String, Object> find(long id) {
        var rows = jdbc.queryForList("SELECT * FROM media_assets WHERE id = ?", id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found");
        return rows.get(0);
    }

    static Map<String, Object> row(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.get("id")); m.put("name", r.get("original_name")); m.put("url", "/backend/media/" + r.get("storage_key"));
        m.put("mediaType", r.get("media_type")); m.put("format", label(String.valueOf(r.get("media_type")))); m.put("sizeBytes", r.get("size_bytes"));
        m.put("width", r.get("width")); m.put("height", r.get("height")); m.put("alt", r.get("alt_text")); m.put("folder", r.get("folder"));
        m.put("uploadedBy", r.get("uploaded_by")); m.put("createdAt", r.get("created_at")); m.put("updatedAt", r.get("updated_at"));
        return m;
    }

    private static String label(String mediaType) { return switch (mediaType) { case "image/png" -> "PNG"; case "image/webp" -> "WebP"; default -> "JPG"; }; }
    private static String text(Object v, int max) { if (v == null) return null; String s = String.valueOf(v).strip(); return s.isEmpty() ? null : s.substring(0, Math.min(max, s.length())); }
    private static String folderName(String f) { String s = text(f, 60); return s == null ? "General" : s.replaceAll("[^\\p{L}\\p{N} _-]", "").strip().isEmpty() ? "General" : s.replaceAll("[^\\p{L}\\p{N} _-]", "").strip(); }
    private static String sha256(byte[] b) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b)); } catch (Exception e) { throw new IllegalStateException(e); } }
}
