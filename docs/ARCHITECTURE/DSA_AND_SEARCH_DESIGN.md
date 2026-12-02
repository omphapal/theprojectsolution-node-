# DSA and search design

## Current frontend behavior

The public catalogue and project admin submit search, filters, sorting, and page bounds to the Spring API. The browser does not download the entire project catalogue to search it. The admin search is submitted explicitly, which naturally avoids sending a request for every keystroke. Related-project selection also requests at most eight server results for the entered term.

The actual Spring query, indexes, ranking, response count accuracy, and debounce/cancellation behavior cannot be verified because backend source is not present. Current query parameters are an integration contract, not evidence that every match mode is implemented.

## Recommended backend query plan

1. Normalize the query once (trim, case-fold using a consistent collation, collapse whitespace).
2. Use the unique slug index for direct slug lookup and a title index for exact/prefix matches.
3. For larger datasets, use MySQL full-text indexes for title, abstract, description, tags, and populated requirements only after checking the server version, language behavior, and representative `EXPLAIN` plans.
4. Apply publication status and combined domain/branch/type/technology filters in SQL before pagination.
5. Use a deterministic sort with a unique tie-breaker (`updated_at DESC, id DESC`, for example) so adjacent pages do not reorder unpredictably.
6. Return the filtered total from the same logical filter set as the page. Bound page size server-side.

## Transparent relevance ranking

If relevance ranking is desired, rank in the database query with configurable weights: exact title > title prefix > exact technology > category/branch/tag > full-text description match. Keep explicit newest/alphabetical sorts available. Do not label deterministic keyword scores as AI. A result scan is `O(N)` without indexes; indexed title/slug lookups are approximately `O(log N)` plus returned rows, while full-text cost depends on the engine index and selectivity.

## Related projects

Prefer editor-selected project relationships when present. For automatic fallback, calculate a weighted overlap of domain, branch, technology and tags on the server and return only positive-score projects. With `k` candidate projects and hash sets for each project’s terms, a per-request comparison can be approximately `O(k * t)` where `t` is the candidate’s term count; avoid pairwise all-catalogue `O(N²)` recomputation. Cache only with invalidation on relevant edits.

## Duplicate detection

Check unique normalized slug and exact normalized title first. A candidate warning may compare category and technology overlap, but fuzzy similarity must never merge records automatically. For imports, retain each source occurrence and make retries idempotent.

## Verification still required

Measure exact, prefix, technology, combined filters, pagination, stale requests and relevance against representative data sizes. Capture SQL query plans and latency percentiles before adding a trie, external search service, or extra infrastructure. The current frontend sends server filters but cannot prove backend complexity or ranking quality.
