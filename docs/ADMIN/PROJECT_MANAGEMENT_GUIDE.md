# Project management guide

## Access

Sign in through the existing admin session and open **Projects** in the dashboard. The page uses Spring API reads and writes. A missing or forbidden endpoint is reported as an error; the browser does not pretend the project was saved.

## Create and edit

Choose **Add project** or **Edit**. Add a title; the slug is generated until you edit it manually. The server must enforce slug uniqueness. Add only verified project details. Classification suggestions come from current domain, branch, project-type, and technology API responses. Lists accept one value per line; technology/tag values accept comma or line separators.

Media fields accept existing public media URLs. The current API contract does not support upload, file validation, or storage, so do not enter a private local file path. Gallery rows use `URL | alternative text | optional caption` and their line order controls display order; documentation rows use `title | URL`.

## Preview and save

Choose **Preview current fields** to inspect the entered content without publishing. **Save draft** sends a create/update request with draft status. **Save and publish** saves first, then calls the separate publish endpoint. A failed save or publish remains visible in the editor with an API error. The editor warns before closing with unsaved changes.

## Catalogue actions

The server supplies search, status/category filters, sorting, pagination, and result totals. **Duplicate** fetches the complete record and starts a new draft copy. **Archive** asks for confirmation and requests a soft status change; the backend must preserve enquiries. Archived records can be restored as drafts. Published records can be opened in a new tab or unpublished.

## Current limits

The Spring controllers, schema, and upload service are not included in this repository. The project editor requires the endpoints in [API_REQUIREMENTS.md](../API_REQUIREMENTS.md). Category/technology editing, PDF/CSV import, audit history, and file upload require backend operations that are not exposed by the current verified contract.
