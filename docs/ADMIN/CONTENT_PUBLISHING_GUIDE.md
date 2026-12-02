# Content publishing guide

1. Review title, slug, classification, descriptions, technical fields, image URLs/alt text, documentation links, and SEO metadata. Omit unavailable specifications.
2. Preview the record. Preview does not write to the server.
3. Save a draft to keep the content private while it is reviewed.
4. Use **Save and publish** only when the project is ready. The backend must validate required content, permissions, slug uniqueness, and valid references.
5. Verify the public project route, filters, related projects, metadata, and sitemap against the persisted record.
6. For a correction, edit and save the project. To hide a project temporarily, unpublish it. To retire it while preserving project/enquiry history, archive it. Restore returns it to draft for review.

The UI can request these lifecycle transitions, but the Spring backend must enforce them and refresh any server cache. Until the API operations are implemented and integration-tested, publishing remains dependent on backend availability; see [the test report](../QA/DYNAMIC_PROJECT_CMS_TEST_REPORT.md).
