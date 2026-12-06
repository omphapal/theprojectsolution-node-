package com.projectsolution.catalogue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

/**
 * Command-line import:
 * <pre>
 *   java -jar api.jar --app.catalogue.import=dry-run   # preview, writes the report, changes nothing
 *   java -jar api.jar --app.catalogue.import=apply     # transactional import, then exits
 * </pre>
 * Flyway migrations run first (application start-up), then the importer. Report path: app.catalogue.report-path.
 */
@Component
public class CatalogueImportRunner implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(CatalogueImportRunner.class);
    private final CatalogueImporter importer;
    private final ConfigurableApplicationContext context;
    private final String mode, reportPath, databaseLabel;

    public CatalogueImportRunner(CatalogueImporter importer, ConfigurableApplicationContext context,
                                 @Value("${app.catalogue.import:none}") String mode,
                                 @Value("${app.catalogue.report-path:PROJECT_IMPORT_REPORT.md}") String reportPath,
                                 @Value("${DB_NAME:project_solution}") String databaseLabel) {
        this.importer = importer; this.context = context; this.mode = mode; this.reportPath = reportPath; this.databaseLabel = databaseLabel;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!"dry-run".equals(mode) && !"apply".equals(mode)) return;
        ImportReport report = importer.run("dry-run".equals(mode));
        Path out = Path.of(reportPath).toAbsolutePath();
        Files.writeString(out, report.toMarkdown("database `" + databaseLabel + "`"), StandardCharsets.UTF_8);
        log.info("Catalogue import ({}) finished: {} — report written to {}", mode, report.summary(), out);
        int code = report.failed || !report.invalid.isEmpty() ? 1 : 0;
        System.exit(SpringApplication.exit(context, () -> code));
    }
}
