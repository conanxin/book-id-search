# BOOK-ID-SEARCH status

## Current — 2026-12-17 — Country names and attributed review quotes

- `task_id=BOOK_REVIEW_EVIDENCE_P17` follows unmerged drafts #86–#100. No merge or deployment.
- The eight-book paired screen passed. Recommendations rose from 9 to 18 and distinct matched provisional positives from 7 to 14 across six books, up from three. Two new negative candidates were not selected. Five titles were chosen for country names, only five negative excerpts and no independent human labels.
- Native 1,232 tests, builds, type checks, 4,096 candidate subsets and 18 Chromium scenarios passed. Prior root-suite failures remain. See [P17 results](../experiments/book-review-quality-v16/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Strict review attribution and article coverage

- `task_id=BOOK_REVIEW_EVIDENCE_P16` follows unmerged drafts #86–#99. No merge or deployment.
- Five known cases pass for compilations, author attribution and reprints. The fresh-title screen failed. One search returned HTTP 400 before selection. The other seven books tied at 24 candidates, 16 recommendations and 12 distinct matching provisional positives across six titles. Only one negative, no independent human labels.
- Native 1,188 tests, builds, type checks, 4,096 candidate subsets and 14 Chromium scenarios passed. Prior root-suite failures remain. See [P16 results](../experiments/book-review-quality-v15/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Strict review selector context

- `task_id=BOOK_REVIEW_EVIDENCE_P15` follows unmerged drafts #86–#98. No merge or deployment.
- The strict selector receives eligible sources with original IDs. All reader cards remain available. Across eight new books, off-list proposals fell from four to zero and provisional positive selections rose from 18 to 19. All eight books had recommendations. Only five in each arm had a corresponding readable page. One of three additions matched. An archived retest selected a mixed collection.
- The excerpt screen passed with four negatives and no independent validation. Native 1,159 tests, builds, type checks, 4,096 candidate subsets and 16 Chromium scenarios passed. Prior root-suite failures remain. See [P15 results](../experiments/book-review-quality-v14/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Literary reviews, translated titles and reprints

- `task_id=BOOK_REVIEW_EVIDENCE_P14` follows unmerged drafts #86–#97. No merge or deployment.
- The new-book screen failed. Over 96 positions for eight titles, provisional positive candidates rose from 28 to 32. Positive selections stayed at 17 across seven titles, up from six titles. Two additions offset two losses for Brothers, where the new model reply included two ineligible IDs. Both added pages failed the in-app read. Four negatives, no independent human labels.
- Historical replay added 19 positive candidates and one positive selection. All 46 development checks passed. Native 1,157/1,157 tests in 19 files, builds, experiment type check and 16 Chromium component scenarios passed. Prior root-suite failures remain. See [P14 results](../experiments/book-review-quality-v13/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Literary review matching and static article extraction

- `task_id=BOOK_REVIEW_EVIDENCE_P13` follows unmerged drafts #86–#96. No merge or deployment.
- Six new titles, 72 positions. Provisional positive selections rose from 10 to 14 and coverage from four titles to six. The three sampled additions contained matching criticism. One addition remains unchecked. Only three negatives, all for one book. No independent human validation.
- The same archived Great Expectations page yielded 1,696 characters after extracting a marked article in an inert form, up from 33 characters of navigation. Fourteen of 17 separate page attempts matched excerpts, including two ratings pages. Historical replay added 14 positive candidates and two positive selections.
- Native 1,074/1,074 tests across 14 files, API/Web builds, experiment type check and eight Chromium component checks passed. Prior root-suite issues remain. See [P13 results and limitations](../experiments/book-review-quality-v12/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Cross-language review evidence and excerpt checks

- `task_id=BOOK_REVIEW_EVIDENCE_P12` follows unmerged drafts #86–#95. No merge or deployment.
- Six fresh titles, 72 positions. Provisional positive selections rose from 10 to 11 and coverage from four to five titles. The one addition returned navigation text only in the app. A separate copy supports the excerpt. Three negatives and no human verification.
- Historical replay added ten positive candidates. Two previously empty titles yielded selections in a separate diagnostic. Eleven of fifteen sampled pages had matching substantive text. Manual reads now show excerpt correspondence in strict review mode.
- Native 1,006/1,006 tests across 13 files, API/Web builds and experiment type check passed. Prior root-suite issues remain. See [P12 results and limitations](../experiments/book-review-quality-v11/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Literary review evidence and page checks

- `task_id=BOOK_REVIEW_EVIDENCE_P11` follows unmerged drafts #86–#94. No merge or deployment.
- The new-book screen failed. Over 72 fresh positions, provisional positive candidates rose from 10 to 11, but selections stayed at 9 across three of six titles. One positive replaced another. Only two negatives. No human validation.
- Archived replay over 388 positions added ten positive candidates and excluded one retail listing. Two separate selector calls on development searches returned three positions apiece. Ten of fourteen sampled pages had substantive text matching excerpts.
- Native 959/959 across 12 files, API/Web builds and experiment type check passed. Existing root-suite issues remain. See [P11 results and limitations](../experiments/book-review-quality-v10/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Research essays, translated credits and duplicate reviews

- `task_id=BOOK_REVIEW_EVIDENCE_P10` builds on unmerged drafts #86–#93. No merge or deployment.
- Strict reviews recognize work-linked short credits and focused research essays, exclude compilations and keep the first likely copy in selection order. All source cards remain available.
- On 316 archived positions, 9 more positives qualified. Two uncertain compilations and one likely duplicate left the final list. One newly nonempty batch has no archived model answer.
- Six fresh titles, 72 positions. Selected provisional positives rose from 8 to 12, all gains on two translated works. No negative or uncertain selections. Two titles still had no candidates. Assistant labels, three negatives, no page reads.
- Native 779/779 across 11 files, API/Web builds and experiment type check passed. Prior root-suite issues remain. See [P10 results and limitations](../experiments/book-review-quality-v9/README.md) and the phase PR for CI.

## Historical development — 2026-12-17 — Translated review credits and empty shortlists

- `task_id=BOOK_REVIEW_EVIDENCE_P9` builds on unmerged drafts #86–#92. No merge or deployment.
- Strict reviews compare complete dotted names and recognize focused discussion. Empty shortlists skip selection while retaining the original sources, reading tokens and supplemental passages.
- Fixed-response replay on 256 positions added 7 eligible positives and 3 selected positives, losing none. Seven of 22 batches skipped selection.
- Five new titles yielded 4 → 7 selected provisional positives, plus two uncertain in both arms. Two new URLs likely point to one article. One of five P9 selector calls was avoided. Small assistant-labeled sample only.
- Native 727/727 across 11 files, API build and experiment type check passed. Existing root-suite failures remain. See the phase PR for CI and [P9 results and limitations](../experiments/book-review-quality-v8/README.md).

## Historical development — 2026-12-17 — Work-level review discovery and shortlist guidance

- `task_id=BOOK_REVIEW_EVIDENCE_P8` continues unmerged drafts #86–#91. No merge or deployment.
- Strict book reviews search by work and writer. The selector receives candidate IDs alongside the original sources and catalog. The server still filters every proposed ID. Other research scopes and the Web UI are unchanged.
- Three fresh titles yielded 1 → 5 provisionally positive final sources. Switching discovery alone yielded 4. Of 29 provisional positives in the new results, 21 did not qualify and 3 qualified but were not picked. The translated work had no candidates. The separate calligraphy case went from 0 to 4.
- 8 searches and 16 selections completed. Historical replay on 160 sources preserved all ordered selections. Small assistant-labeled sample, no independent review or release inference. See [P8 methods and evidence](../experiments/book-review-quality-v7/README.md).
- Native 683/683 across 11 files and API build passed. Previous root-suite issues remain. See the phase PR for exact CI.

## Historical development — 2026-12-17 — Supplemental review passages

- `task_id=BOOK_REVIEW_EVIDENCE_P7` continues unmerged drafts #86–#90. No merge or deployment.
- Strict search surfaces bounded review passages with separate navigation and copy. Overlapping leads keep every source ID. P6 selected IDs, drafts and source snapshots are unchanged on all 160 replayed sources.
- Known 124 sources yielded eight provisional positives in seven supplemental groups. Three new queries produced 36 sources, four selected positives and one extra provisional positive in the guide. Fifteen positives remain only in all sources. Human review pending.
- Native 643/643 across 11 files and API/Web builds passed. Prior root-suite problems remain. See the phase PR for exact CI and [P7 methods and evidence](../experiments/book-review-quality-v6/README.md).

## Historical development — 2026-12-17 — Distinguish essays from recommendation collections

- `task_id=BOOK_REVIEW_EVIDENCE_P6` continues draft #89 with #86–#88. No merge or deployment.
- Replaying 67 development sources removed three known false positives at the guard while retaining all six prior final IDs. The first 33 new sources had four additional eligible positives but no final gain.
- A separate frozen reading-headline fix recovered one known case, then one new selected review in a 24-source confirmation. Eight of nine provisional positives were still missed. Same-assistant labels await human review. The narrow improvement does not establish release quality.
- Native 285/285 tests across seven files and API build passed. Exact published CI is tracked in the PR. Previous root-suite problems remain unresolved.
- [P6 methods, results and raw catalog audit](../experiments/book-review-quality-v5/README.md).

## Historical development — 2026-11-29 — Field comparison candidate; quality gate not passed

- `task_id=BOOK_REVIEW_EVIDENCE_P5`; continues unmerged PR #88, including #86/#87. No merge or deployment.
- Source-corroborated catalog title/author hints recover four final candidates in the known P4 development captures; raw catalog fields, public literal clues, prompts and all sources remain intact.
- Frozen fresh-provider trials: 31 application sources, 3 search requests, 3 selectors, 26 completed web_search calls, 6 fixed-prefix reads (4 succeeded / 2 unavailable). Provisional labels: 13 yes / 12 no / 6 uncertain. Final IDs unchanged; pure guard adds one false positive course recommendation page. `QUALITY_GATE_NOT_PASSED`; no post-holdout rule tuning.
- Reader labels: 2 yes / 1 no / 1 uncertain / 2 unavailable; zero new substantive review evidence compared with the already-visible snippets. Successful extraction does not establish full-article access.
- Native integration 233/233 across 7 files and API build passed; independent review reproduced all 67 old/new source decisions. Root-suite 16 failures plus one unhandled error remain. Exact published-head CI is tracked in the phase PR.
- [P5 method and complete evidence](../experiments/book-review-quality-v4/README.md).

## Historical development — 2026-11-18 — Named-work questions for explicit webpage evidence

- `task_id=BOOK_REVIEW_EVIDENCE_P4`; builds on unmerged PR #87 / `7138bc7`, including PR #86. Development candidate; no merge or deployment in this phase.
- Strict searches now carry the displayed public title/author/ISBN into editable work-identity, review-content and edition questions after explicit page reading. Presets fill the question only; existing Find/locate/copy actions retain their request and personal-content boundaries.
- P3 API policy stays unchanged. Three real catalog trials each preserved 12 sources, selected four IDs and retained none after filtering. Fixed first-source reads: one success, one timeout, one unavailable. Keep these limitations; no quality-pass or online-recall claim.
- Native integrated 250 tests / 6 files and API/Web builds passed. Independent provisional snippet labels: 22 yes / 5 no / 9 uncertain; all 12 model choices are yes, while the guard only admits two negative aggregators that the model did not choose. Exact final-head CI and publication state are tracked in the phase PR; prior root-suite failures remain.
- Method, frozen task selection and evidence: [P4 report](../experiments/book-review-quality-v3/README.md).

## 2026-11-17 — Show exact title and edition wording in web sources (historical development record)

- `task_id=BOOK_AI_WEB_SOURCE_TEXT_EVIDENCE_V1`; continues draft PR #84 on branch `feat/book-web-source-relevance`, based on deployed PR #83 `7cf7297f5c2f29936fe3b6f6f515134c44f5b1cb`.
- The previous classification candidate passed engineering checks but failed three real semantic reviews. Those failures remain recorded in PR #84; model relationship/material labels are removed from this revised scope.
- Keep existing ISBN/title/author clues and PR #83 source selection. Add bounded original contexts for literal book-title brackets and edition wording; these do not establish book identity, edition relationships or review/research status.
- Selected/all source cards and copy share exact slices; legacy responses, raw excerpts, explicit reading/comparison and private drafts remain supported. No additional model call, dependency, migration or deployment configuration.
- Native tests/builds, captured-public-source replay and exact-commit browser/PG CI are tracked separately in the PR. Development candidate; merge and production release are separate. Contract: [Literal source wording](development/BOOK_AI_WEB_SOURCE_TEXT_EVIDENCE_V1.md).

## 2026-11-16 — Show bibliographic clues in web sources (merged and deployed as PR #83)

- `task_id=BOOK_AI_WEB_SOURCE_CONTEXT_V1`; branch `feat/book-web-source-context`, based on deployed PR #82 merge `d913ca1917526382c03bbec58ccd778cb1a26439`.
- Add deterministic clues for the target ISBN and complete title/author text visible in returned source titles/excerpts. Distinguish mixed or other ISBNs, missing catalog ISBN and legacy responses without claiming verified book identity or scholarly quality.
- Keep source selection separate from these clues; preserve original snippets, reading, comparison and private drafts. Copy existing sources even when selection reports insufficient material.
- API focused regressions (205) and Web client/component regressions (182) passed; two captured 12-source real-response replays preserved the original excerpts. Integrated API/Web builds, exact-commit browser/PG CI and the new provider trial are recorded separately in the phase PR. Prompt refinements do not themselves establish retrieval-quality improvement.
- PR #83 was merged as `7cf7297f5c2f29936fe3b6f6f515134c44f5b1cb` and API/Web deployed on 2026-11-16. Public and actual deployed-component checks passed; source clues remained distinct from content quality. No migration or additional provider request was introduced.
- Contract: [Source bibliographic clues](development/BOOK_AI_WEB_SOURCE_CONTEXT_V1.md).

## 2026-11-13 — Recover paused book web searches (merged and deployed as PR #82)

- `task_id=BOOK_AI_WEB_RESEARCH_RECOVERY_V1`; branch `fix/book-web-research-recovery`, based on deployed PR #81 merge `5305e28571f697ddd1a0bd46d690c90521ce3186`.
- Reproduced the reported 《梁思成》 question through deployed research modules: the provider returned ten completed searches and two pending calls with `pause_turn`; the old parser rejected all results before source selection.
- Preserve paired, completed results from a limited search and disclose the limit. If automatic source selection fails, keep the actual source cards visible as unselected so they can still be opened, read and copied. Invalid model IDs are discarded; requests do not automatically continue or retry.
- Focused parser/service/client checks and browser journeys cover this real response shape and explicit retry while retaining personal drafts. Actual-provider and deployed-version evidence are recorded separately in the PR.
- PR #82 was merged as `d913ca1917526382c03bbec58ccd778cb1a26439` and API/Web deployed on 2026-11-13. Public checks passed; the first provider HTTP 500 and a successful explicit same-question confirmation remain in the PR. Source provenance passed, while the selected reviews concerned other thematically related works.
- Contract: [Paused web-search recovery](development/BOOK_AI_WEB_RESEARCH_RECOVERY_V1.md).

## 2026-11-13 — Compare original passages across read webpages (merged and deployed as PR #81)

- `task_id=BOOK_AI_WEB_SOURCE_COMPARISON_V1`; branch `feat/book-web-source-comparison`, based on deployed PR #80 merge `2dba28930a9c142e21baef1eeb9451eeb2bfea06`.
- Select two or three already-read webpages, ask one explicit question and inspect up to two exact passages per source. One model call selects IDs; the server restores each source's original wording, provenance and the user's source order. Sources with insufficient passages remain visible.
- Locate passages within their captured text and copy the question, grouped original passages and source/read-time metadata. New questions, selection changes, rereads, clearing and book/session changes discard stale results; personal introductions, notes and unfinished editors stay independent.
- Reuses the current reader snapshots and Google Owner/CSRF. Combined source text is bounded at 60,000 UTF-16 characters; no new dependency, service, migration or credential is required.
- PR #81 was merged as `5305e28571f697ddd1a0bd46d690c90521ce3186` and its API/Web deployed on 2026-11-13. Native/CI, real-browser/disposable-PostgreSQL and actual deployed reader/comparison evidence remain in [PR #81](https://github.com/conanxin/book-id-search/pull/81); those component trials did not exercise initial hosted web search.
- Contract: [Multi-source original passages](development/BOOK_AI_WEB_SOURCE_COMPARISON_V1.md).

## 2026-11-13 — Locate original passages in a read webpage (merged and deployed as PR #80)

- `task_id=BOOK_AI_WEB_SOURCE_EVIDENCE_V1`; branch `feat/book-web-source-evidence`, based on PR #79 merge `74fa3677dbb829f5a48abe20b363d600a574cd27`.
- After reading a public webpage, explicitly ask a question, inspect AI-selected original passages, locate surrounding text and copy the original wording with provenance. The model selects IDs; the server returns exact slices of an immutable read snapshot.
- PR #80 was approved, merged as `2dba28930a9c142e21baef1eeb9451eeb2bfea06`, and its API/Web deployed to Tencent Cloud on 2026-11-13. Detailed validation, real-provider content review and deployment evidence remain in [PR #80](https://github.com/conanxin/book-id-search/pull/80).
- The earlier free-synthesis review failures remain historical failures. This feature returns selected source wording; personal content and unfinished editors stay independent.
- Contract: [Original webpage passages](development/BOOK_AI_WEB_SOURCE_EVIDENCE_V1.md).

## 2026-11-12 — Read public webpage text (merged and deployed as PR #79)

- `task_id=BOOK_AI_WEB_SOURCE_READER_V1`; branch `feat/book-web-source-reader`, based on PR #78 merge `6c04c95bdf478b9bae38a2a437039190ff43acd5`.
- A source card can now read a selected public webpage on demand, show extracted text with its URL/time/truncation state, and copy it separately from the original search excerpts. Reading does not call a model or write personal introductions, notes or resources.
- Reuses Google Owner/CSRF and current proxy configuration; bounded source tokens and public-address connections keep requests tied to the chosen search source. API + Web change, one existing locked parser dependency, no migration or new service/key.
- PR #79 was approved, merged as `74fa3677dbb829f5a48abe20b363d600a574cd27`, and deployed to Tencent Cloud on 2026-11-12. Its final receipt records a successful real webpage read after the API DNS correction; detailed evidence remains in PR #79.
- Contract: [Webpage source reader](development/BOOK_AI_WEB_SOURCE_READER_V1.md). The dated entries below describe their original development stage.

## 2026-11-12 — Public search pagination (merged as PR #78)

- `task_id=BOOK_SEARCH_PAGINATION_R5`; branch `fix/search-pagination-r5-20261112`, preserving the original local R1 `8c1b0c6` and R4 `6038ebd` commits on deployed PR #74 merge `8c9d3383`.
- Fixes repeated results across ranked pages, limits navigation to the current 1,000 browseable hits, and distinguishes an out-of-range page from a query with no matches. New queries start at page 1; Back/Forward restores the active query and page.
- The strengthened API regression reproduces a repeated ID on the deployed old handler. Current native dependency, targeted-test, API/Web-build and desktop/mobile browser evidence is recorded in the PR; the focused checks also join existing CI.
- Candidate-time Tencent inspection found API/Web `8c9d3383` and Meili `pagination.maxTotalHits=1000`. PR #78 was subsequently approved and merged as `6c04c95`; the fresh deployment receipt is maintained in PR #78. It requires API + Web, no migration or index-setting change; personal content and the read-only AI sidebar are unchanged.
- Contract: [Public search pagination](development/BOOK_SEARCH_PAGINATION_R5.md). The dated notes below are historical; PR #74's web research was deployed on 2026-10-11.

## 2026-10-11 — Book web research candidate (subsequently deployed as PR #74)

- `task_id=BOOK_AI_WEB_RESEARCH_V1`; branch `feat/book-web-research`, based on deployed PR #73 merge `9ef09095bf34b6b2eedd6363c7163b26d8996699`.
- Adds a separate read-only web research scope: actual MiniMax search records, AI selection of up to four source IDs, and original URL/excerpt cards. Public book identity and explicit question only; no personal-content writes or database migration. Free factual synthesis is deferred after two live content reviews found unsupported inferences.
- Implementation is in review; live-account results, exact-commit CI and browser evidence belong in the new PR. This candidate has not been merged or deployed.
- Existing production remains Web `9ef09095…` / API `ccccead…`; PR #72 migrations003/004 already applied. The dated development notes below describe their stage at the time, not current deployment.
- Contract: [Book web research v1](development/BOOK_AI_WEB_RESEARCH_V1.md).

## 2026-10-11 — Keep book AI separate from personal content

- `task_id=BOOK_AI_READONLY_SIDEBAR`; branch `fix/book-ai-readonly-sidebar`, based on PR [#72](https://github.com/conanxin/book-id-search/pull/72) merge `ccccead6079b124dc9e49801151dbe220f1d4c5f`. The user's release receipt confirms that baseline API/Web and migrations003/004 are deployed.
- Moves the book AI assistant beside the main article, with a floating panel on narrow screens. Reference introduction, note summary and source-grounded answers offer read-only rendering, source inspection, copy and clear.
- Removes AI introduction/note save actions and all writer/reload callbacks. Existing saved content and unfinished manual editors stay independent; late generation/clipboard completion cannot steal manual-editor focus or revive a prior result.
- Targeted component tests and the existing two Chromium/PG journeys cover zero library writes, unchanged persisted records and manual drafts, ordinary manual saves, actual clipboard content, book/session cancellation and responsive layout. Current-head results belong in this fix's PR.
- Contract: [Book AI assistant](development/BOOK_AI_ASSISTANT_V1.md). This is a Web-only development candidate; no new migration, model call, merge or Tencent deployment in this task. Refresh old open pages after the separately authorized Web update.

## 2026-10-11 — Prepare one real-book trial and the cumulative release

- `task_id=BOOK_CENTERED_RELEASE_PREP_R1`; reviews Draft [#72](https://github.com/conanxin/book-id-search/pull/72) at `7d71e79` against `main` `42cf1b7`.
- The source delta needs API + Web and the existing 003/004 SQL increments. Runtime migration state, actual application role and effective Compose image selection still require the configured machine.
- Clarifies new-table grants for the actual existing role, `S32_API_IMAGE` / `BOOK_ID_SEARCH_WEB_IMAGE`, the final override and `sudo -n env`, and the existing builders' merged-source requirement.
- Narrows the initial real-provider trial to one actual catalog book and one action, using the existing CLI and original configuration; adds the public catalog selection request and explicit source-consistency guidance.
- Fresh inventory reports the registered desktop offline; this environment has no original model/database configuration or configured `tencent` alias. Public fetch tools did not obtain live health/catalog results. Real-book selection, provider trial and Tencent inspection remain pending.
- Documentation preparation only. Product code and migrations are unchanged; no model call, merge, image publication or deployment. See [release preparation](operations/BOOK_CENTERED_RELEASE.md) and [real-provider trial](development/BOOK_AI_REAL_PROVIDER_READINESS.md).

## 2026-10-11 — Read saved introductions and notes

- `task_id=BOOK_CENTERED_READING_RENDER_V1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) from `20eb7da`.
- Adds one shared Markdown reader for saved introductions, current/historical notes and AI read-only views, with readable headings, lists, quotes, tables and source links.
- Optional editor previews render the current input; saving still submits the original text through existing version/conflict handling. Source links retain book/note fragments and the current Google-session boundaries.
- Uses fixed `react-markdown` and `remark-gfm` versions; no API, migration or model-call changes. Imported WeRead excerpts and search-match snippets retain their plain-text scope.
- Contract: [Reading presentation v1](development/BOOK_READING_RENDER_V1.md). Current-commit test, browser and visual evidence is maintained in PR #72.
- The registered desktop remains offline and the real-provider trial pending. Development candidate only; no merge, image publication or Tencent deployment.

## 2026-10-11 — Find saved books by their notes

- `task_id=BOOK_CENTERED_LIBRARY_CONTENT_SEARCH_V1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) from `be861ce`.
- Extends My Books keyword search to current active personal-note titles and bodies, preserving literal search, existing filters, book-level counts and recent-update pagination.
- Adds a bounded matching excerpt and a direct introduction/note link to the shared book card; old response shapes remain supported. Archived notes and superseded revisions do not supply current matches.
- Book content resolves its fragment after asynchronous loading; Google return links retain the fragment so refresh/login can return to the intended note.
- Contract: [Library content search v1](development/BOOK_LIBRARY_CONTENT_SEARCH_V1.md). Exact-head PostgreSQL, browser and visual evidence is maintained in PR #72.
- No new dependency, migration, search service or AI call. Registered desktop remains offline; real-provider trial is pending. No merge, image publication or Tencent deployment.

## 2026-10-11 — Explainable related books

- `task_id=BOOK_CENTERED_RELATED_DISCOVERY_V1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) from `c9a39cb`.
- Replaces cumulative early-stop discovery with independent bounded ISBN/title/author/publisher candidate reads and a stable unified order. Title candidates are considered before publisher-only suggestions; the current book and duplicate IDs are removed.
- Related cards explain the actual catalog-field relationship separately from search match badges. The section distinguishes loading, empty, partial and failed results and keeps retry and book/session boundaries.
- Reuses the shared book UI and Google-protected route; no AI requests, private-note access, content writes, dependency or migration changes.
- Contract: [Related books v1](development/BOOK_RELATED_DISCOVERY_V1.md). Exact-head tests and browser evidence are maintained in PR #72. The registered local desktop is offline; real-provider trial and Tencent release remain pending on the configured environment.
- Development candidate only; no merge, image publication or Tencent deployment.

## 2026-10-11 — Real-provider compatibility and live trial entry

- `task_id=BOOK_CENTERED_AI_REAL_PROVIDER_READINESS_R1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) from `9645283`.
- Corrects MiniMax Responses to `max_output_tokens`, extracts completed reply text without reasoning blocks, joins text blocks, and refuses incomplete/failed Responses results. Existing model/configuration choices remain.
- The book assistant now tells the model actual source coverage and excerpt truncation. A read-only `book-ai:trial` CLI uses configured catalog, saved library and effective WeRead sources, at most one model call, and a local review receipt.
- Current execution environment has no real model/database configuration or WSL/Hermes/Tencent connection. Missing-configuration execution is separate from real-provider and answer-quality validation; the latter remain pending on the configured machine.
- Contract and handoff: [AI actual-provider readiness](development/BOOK_AI_REAL_PROVIDER_READINESS.md); cumulative release: [incremental release notes](operations/BOOK_CENTERED_RELEASE.md). Exact-head CI evidence remains in PR #72.
- No dependency/schema changes, merge or Tencent deployment in this phase.

## 2026-10-11 — Book AI assistant

- `task_id=BOOK_CENTERED_AI_ASSISTANT_V1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) from `63ccc1d`.
- The book workspace offers introduction drafts, saved-note summaries and source-based questions. It reads the current catalog, introduction, independent notes and effectively associated WeRead records; source counts, excerpts and truncation remain visible.
- Drafts include editable source snapshots before saving. Generation makes no library writes; explicit save reuses introduction version checks and independent note revisions. Book/session/mode changes discard late responses.
- Reuses Google Owner/CSRF, the existing MiniMax client and PostgreSQL pool. No new dependency or migration; ebook URLs remain external links, not AI-readable full text.
- Contract: [Book AI assistant v1](development/BOOK_AI_ASSISTANT_V1.md). Exact-head tests, deterministic-provider browser/PG evidence and visual checks are recorded in PR #72; real model connectivity and answer quality are not inferred from fixtures.
- Development candidate only; merge and Tencent deployment remain separate actions.

## 2026-10-11 — Persistent WeRead book associations

- `task_id=BOOK_CENTERED_WEREAD_MANUAL_BINDING_V1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) from tested baseline `42c0d94`.
- Adds `/weread/bindings`: source-book search/filter/pagination, catalog comparison, explicit confirm/change/unlink/restore, and a fresh single-source read after version conflicts. Entry links connect the WeRead center and book pages.
- Migration004 stores manual choices independently of imported files. Manual links and explicit unlinks take precedence; restore inherits current imports and preserves the revision sequence. Multiple WeRead sources can contribute to one catalog book.
- Effective bindings feed notes, status and reading summaries consistently. The web client uses the current Google session/CSRF; stale responses cannot repopulate cleared status caches.
- Implementation and validation contract: [WeRead associations v1](development/BOOK_WEREAD_BINDINGS_V1.md). Current-head test and CI receipts are maintained in PR #72. Next: saved AI drafts, summaries and source-grounded answers using the actual book content.
- Development candidate only; merge and Tencent deployment are separate actions. Existing003 and new004 must accompany the full candidate when it is released.

## 2026-10-11 — Book-centered WeRead records

- `task_id=BOOK_CENTERED_WEREAD_NOTES_V1`; continues Draft [#72](https://github.com/conanxin/book-id-search/pull/72) on the tested library-v1 baseline `ff90666`.
- Book details now show confirmed imported WeRead highlights, thoughts and reviews with type filters and pagination. The book links to a scoped WeRead center, whose matched records return to the same book page.
- Invalid explicit catalog scopes fail before requests; every book page/export request keeps its scope and rejects mixed-book responses. Book, filter and session changes cancel pending reads and discard old records/temporary AI state.
- Existing search submission and filtered pagination now use the active query. Reuses imported snapshots, confirmed bindings, Google session and shared UI; no new migration or automatic library writes.
- Contracts and validation scope: [Book WeRead notes v1](development/BOOK_WEREAD_NOTES_V1.md). Exact-head test/CI evidence is maintained in PR #72. Next: persistent manual matching corrections, then saved AI content grounded in the actual book/notes.
- Development and PR work only; merging and Tencent deployment remain separate actions.

## 2026-10-11 — Book-centered library v1

- `task_id=BOOK_CENTERED_LIBRARY_V1_IMPLEMENTATION`; branch `feat/book-centered-library`, based on candidate `fe22a6d` from Draft #71.
- Implemented Google-protected book introduction, multiple independent notes with immutable revisions, ebook external-link registration, and `/library` search/filter/pagination. Saving personal content requires no Project and automatically saves the book.
- Shared navigation is Search / My Books / WeRead; original research routes remain under More. Server enforcement now covers full book details, all AI and all private routes with Google session + CSRF for writes; catalog search remains anonymous.
- Added migration003 and existing-role grants; frozen001/002 unchanged. Migration runners now apply frozen schema assertions at the appropriate migration stage.
- Targeted API/Web tests, builds and synthetic desktop/mobile visual checks pass locally. Native PostgreSQL cannot start with this environment's uid0-only mapping; actual PG16/Chromium results are recorded in the new PR's Book library workflow, not inferred from mocks.
- Scope and API contract: [Book library v1](development/BOOK_LIBRARY_V1.md). Follow-up: WeRead content on the same book page, then saved AI drafts/answers grounded in actual notes. No merge or Tencent deployment in this development task.

## 2026-10-10 — S32 mainline source integration candidate

- `task_id=S32_MAINLINE_INTEGRATION_CANDIDATE_R1`; branch `integration/s32-mainline-candidate`, based on `main@42cf1b7b4a10a6edfa53d688012728dded0b3049`.
- Six local merges combine #58 Dossier, #66 Owner/Run404 fixes, #61 Book Detail Research entry, #62 citation scope, #64 canonical-refresh tests and #59 Web Google client ID release guard. Exact source heads and publication identity are recorded in the candidate PR.
- The first five merges reproduce R6 product tree `79997ca5b811d2110b6fef334b1bc133c632ca4a` exactly. Reuse [R6 CI 37947716249](https://github.com/conanxin/book-id-search/actions/runs/37947716249): 3/3 jobs, including 4,758 PASS / 92 SKIP and disposable PG16/browser coverage; these are prior results, not a new whole-suite run.
- Relative to that tree, #59 changes only its build script, guard tests and workflow. Native source `ab0b10421ee181a657d053d199aef0a8166626d4` / tree `618691e4e80805f1b93aaa80b0d4bd38d4bc443e` passed Bash syntax, six existing build contracts, three guard tests and diff checks. This status entry is the only subsequent documentation change.
- This is a source candidate for review. It is not merged into main or deployed, and no production image was built. The existing release builder still requires a source commit contained in `origin/main`.
- R8–R11 Locator experiments remain in their own PR chain. [R11 #70 final Hermes receipt](https://github.com/conanxin/book-id-search/pull/70#issuecomment-6098705161): target WSL real-source and size-boundary replay PASS at `256ace1`; inline structure and same-byte Poppler page mapping PASS; desktop inline pixels await human confirmation.
- [Candidate PR #71](https://github.com/conanxin/book-id-search/pull/71) first head `12d060fa` passed six workflows; [rollout CI 38061308357](https://github.com/conanxin/book-id-search/actions/runs/38061308357) failed when the role-test fixture's first schema connection exited 2. The fixture allowed the socket-only initialization server to satisfy readiness; add an explicit TCP probe and class cleanup on failed setup. Two deterministic startup/cleanup regressions fail against the old fixture and pass with this test-only correction. The initial CI log lacks psql stderr, so it does not uniquely establish the cause of that observed connection failure. Current-head real-PG evidence is recorded in the PR.

## 2026-09-30 — PR #52 WeRead logout production closeout

- task_id: `S32_M3A_PR52_PRODUCTION_CLOSEOUT_R1`.
- PR: https://github.com/conanxin/book-id-search/pull/52
- **Production API source:** `c3766768c21f1e2625adccda64436aa1d9a5ae4f` (PR #51 merge commit).
- **Production Web source:** `747894145424d553804959402fdc159f2f44206a` (PR #52 merge commit).
- Google auth remains production PASS: real owner login 200, session restore authenticated, logout 204, then session returns unauthenticated.
- PR #52 closed the last post-closeout UX gap: authenticated `/weread` now mounts the shared `GoogleLoginPanel`, so the WeRead surface exposes the same unified logout control as Research.
- WeRead post-rollout smoke PASS: private data panel rendered, logout control visible, logout cleared private state and restored the login button.
- Research auth regression PASS after the Web-only rollout; authenticated Research session remained valid and ProjectsPage behavior was unchanged.
- Public smoke PASS; API unchanged; PostgreSQL, Meilisearch, Caddy, Google-verification SSH egress tunnel and DB/schema were unchanged.
- `M3A_AUTH_GATE1=TERMINAL_PASS`; `PR52_PRODUCTION=PASS`; `WEREAD_LOGOUT=PASS`; `RESEARCH_AUTH_REGRESSION=PASS`.
- Gate 1 remains closed. ResearchRun writes / Dossier UI are still **NOT STARTED**.
- **Next development gate:** `S32_M3A_GATE2_RESEARCHRUN_BACKEND`.


## 2026-09-30 — M3-A Auth Gate 1 production terminal PASS

- task_id: `S32_M3A_AUTH_GATE1_PRODUCTION_CLOSEOUT_R1`.
- **Production product source:** `c3766768c21f1e2625adccda64436aa1d9a5ae4f` (PR #51 merge commit). This is the API code now running in production; subsequent status-only documentation commits do not change the deployed product bytes.
- Auth Gate 1 source history is complete: PR #48 (Google session/auth), PR #49 (Web Dockerfile `VITE_GOOGLE_CLIENT_ID`), PR #50 (canonical Web build-script arg forwarding), PR #51 (ESM-safe `google-auth-library` lazy load) are all merged.
- Google owner login is **production PASS**: real browser account chooser → `POST /api/auth/google = 200` → session restore authenticated → private Research + WeRead surfaces → logout `204` → session returns unauthenticated.
- WeRead private smoke PASS: bookshelf **1586**, notes **6989**, matched books **323**, private dashboards/trends rendered.
- Research private smoke PASS: authenticated Projects surface and existing Project/Issue/Claim/Evidence/Assessment/Resolution/Notes routes remained accessible under the unified Google session.
- Public smoke PASS: home/search/detail/stats/health; legacy S32 and WeRead machine-auth paths remain operational.
- Production Google-verification egress uses the dedicated Tencent→DMIT encrypted SSH local-forward path to loopback tinyproxy; API uses the scoped proxy environment. DMIT proxy is not exposed publicly.
- PR #51 production rollout replaced **API only**. Web, PostgreSQL, Meilisearch, Caddy and database schema/data were unchanged; `DB_MIGRATION=NONE`.
- Production incident closed: the compiled API is ESM; the previous bare `require("google-auth-library")` failed in real dist with `ReferenceError`. PR #51 now uses `createRequire(import.meta.url)` and includes a production-style dist regression guard.
- `M3A_AUTH_GATE1=TERMINAL_PASS`; `GOOGLE_LOGIN=PASS`; `GOOGLE_SESSION_RESTORE=PASS`; `GOOGLE_LOGOUT=PASS`; `PRODUCTION_CLOSEOUT=PASS`.
- Gate 1 stop boundary is honored: **ResearchRun writes and Dossier UI have not started**.
- **Next development gate:** `S32_M3A_GATE2_RESEARCHRUN_BACKEND` — Issue-scoped ResearchRun v0.1 backend, using the existing executable schema contract unless implementation review proves a migration is required.


## S32 Production Rollout tooling — PR #21 merged

- task_id: `S32_PRODUCTION_ROLLOUT_PR21_MERGE_R1`; PR #21 merged into `main` as `ec6843954addd8cee3def7a3a3f340b06e0bc298`; merged reviewed head `47640cf30467802d4c1393f58654b87616978247`.
- Current-head rollout workflow `36088672215` = SUCCESS; current-head delta rereview `5313726848` reported `CRITICAL=0`, `IMPORTANT=0`.
- The merge changes repository source/tooling only. No Tencent production checkout, runtime override, container, PostgreSQL state, Meilisearch data, or S32 feature flag was changed by the merge.
- `S32_ROLLOUT_TOOLING=MERGED`; `PRODUCTION_WRITE_AUTHORIZED=NO`; `PRODUCTION_DEPLOYED=NO`; `FROZEN_SQL_CHANGED=NO`; `M2_E_STARTED=NO`.
- Next gate: reconcile the user's local Native worktree to merged `main`, then run fresh **R0 + R1 read-only production preflight**. R2+ still requires a separate stage-scoped production-write authorization.

## S32 Production Rollout review fixes — PR #21 sync checkpoint

- task_id: `S32_PRODUCTION_ROLLOUT_REVIEW_FIX_R1`; the previously local-only review fixes are now being synchronized onto `feat/s32-production-rollout`.
- Capacity receipts are exact-release-bound before R2/R4/R6 start artifacts; stale fingerprint/source receipts fail closed as `CAPACITY_RELEASE_MISMATCH`.
- R0 `MEILI_DOCUMENTS` is enforced through R2/R4/R5/R6 and R7 acceptance; count drift blocks the active stage.
- R7 browser receipts now bind `RUNNER_VERSION=1` + control-plane source SHA and carry a canonical SHA-256 self-hash verified by terminal completion.
- CI uses an explicitly provisioned Playwright-managed Chromium and runs the browser receipt producer regression before isolated rollout E2E.
- Production remains untouched: `PRODUCTION_WRITE_AUTHORIZED=NO`; `PRODUCTION_CHANGED=NO`; `PRODUCTION_DEPLOYED=NO`; `M2_E_STARTED=NO`.
- Next: exact-head CI + delta rereview. Do not merge or execute production stages from this checkpoint alone.


## S32 Production Rollout tooling — implementation complete on branch

- task_id: `S32_PRODUCTION_ROLLOUT_EXECUTION_R1`; branch `feat/s32-production-rollout`; approved spec+plan implemented through R7 acceptance, explicit API rollback guard, and cross-stage planner.
- Exact reviewed product/tooling head before this status-doc commit: `f6f2ca1ac58fb1e1ba4f707a334a7a2264466d9d`; GitHub Actions run `35812844126` = SUCCESS.
- Fresh exact-head verification: all Python rollout contract suites PASS including isolated R2→R7 E2E and explicit API rollback tests; scoped S32/Research Vitest = **905 PASS / 73 SKIP** across 67 passed / 9 skipped files; schema static **23/23 PASS**; M2-C real PG16 **13/13 PASS**; M2-D real PG16 **16/16 PASS**; API build PASS; Web build PASS; `FROZEN_SQL_CHANGED=NO`; `git diff --check` PASS.
- Whole-branch review closed the production-safety findings before PR: atomic role bootstrap; exact reviewed-source ancestry for API/Web candidates; release-scoped secret-path consistency; R3 binding to the verified live PostgreSQL container; exact-byte/candidate-bound capacity math; R4/R5/R6 secret and service-drift guards; fresh R7 replay evidence; and separately-authorized exact-R0 API rollback. No unresolved Critical/Important finding remains.
- Deferred non-blocking note: Web production build still emits the existing >500 kB chunk-size warning; release identity remains pinned by exact Web image ID/revision/static-manifest hash.
- This branch contains deployment tooling only. No production stage authorization has been issued and no production mutation was performed.
- `S32_ROLLOUT_TOOLING=COMPLETE_ON_BRANCH`; `PRODUCTION_WRITE_AUTHORIZED=NO`; `PRODUCTION_CHANGED=NO`; `PRODUCTION_DEPLOYED=NO`; `M2_E_STARTED=NO`.
- Next: exact-head docs smoke / PR review. After merge, the next production interaction is fresh **R0 + R1 read-only preflight**, not deployment.

## M2-D Assessment — merged checkpoint

- task_id: `S32_M2D_MERGE_R1`; [PR #18](https://github.com/conanxin/book-id-search/pull/18) merged into `main` as `78f37901931fe262b1887bd52bda32a56b4d02c2`; merged PR head `a9e0e1212d77dc26f75b0ffc024d91d7983522d2`; product fix tested commit `a11b0f9f073f9823fbeeecdafef14c9144c656ff`.
- PR review lifecycle complete: original exact-head review found 3 Important findings (cursor microsecond precision, completed receipt exact identity, stale-preview visible hash); all three closed RED→GREEN; fix-delta rereview at `a9e0e121...` reported `CRITICAL=0`, `IMPORTANT=0`, `DEFERRED_MINOR=1`.
- Fresh fix-head gates: targeted API 71/71; API S32 594 PASS / 72 SKIP; targeted Web 101/101; Web research 308/308; M2-C real PG16 13/13; M2-D real PG16 16/16; schema static 23/23; API/Web builds PASS; real Firefox + mobile 390×844 PASS; full repo 4270 PASS / 15 known unrelated Weread FAIL / 72 SKIP; frozen SQL unchanged.
- Current exact PR head `a9e0e121...` had successful push and pull-request Actions, each with `verification=SUCCESS` and `firefox-acceptance=SUCCESS`. The merge commit tree is byte-identical to the PR head (compare shows no file differences); the M2-D workflow intentionally does not trigger on pushes to `main`.
- Deferred Minor: cursor v2 accepts nonnegative epoch-microsecond strings up to 18 digits, narrower than PostgreSQL's absolute `timestamptz` range. Current M2-D writes use `created_at=now()`; revisit only if historical/imported Assessment timestamps outside that range are introduced.
- `M2_D_IMPLEMENTATION=MERGED`; `M2_D_MERGED=YES`; `DEPLOYED=NO`; `PRODUCTION_CHANGED=NO`; `PRODUCTION_DEPLOYED=NO`; `M2_E_STARTED=NO`. M2-D is closed; no M2-E or production work is authorized by this merge.

## M2-D Assessment — implementation checkpoint

- task_id: `S32_M2D_ASSESSMENT_EXECUTION_R1`; branch `feat/s32-m2d-assessment`; implementation base `eddc0c1ef2d89870ffe9c5a40e0c5e881b5bc627` (approved spec+plan atop `main@59476a97739c13ed039ab315cad8e29c85acf94a`); exact verified implementation head before this status-doc commit `995b328e231c2f3a1fad2325531e29eed8cb0e73`; PR #18 draft.
- Implemented CQRS-lite Assessment flow: shared Project evidence authorization; 1..100 Manifest bound; strict Assessment domain/application contracts; SERIALIZABLE atomic Manifest+Items+Assessment command store with idempotent replay; REPEATABLE READ Project-scoped history/detail with visibility-before-integrity and keyset pagination; private routes; strict Web client; sessionStorage pending committed-intent receipt; Claim-card Evidence → Assessment Composer → History → Detail surfaces with independent degradation.
- Fresh GitHub exact-head gates at `995b328e...`: API S32 scoped **585 PASS / 70 SKIP** (43 files PASS / 9 SKIP); Web research **306 PASS** (22 files); M2-C real PG16 **13/13 PASS**; M2-D real PG16 **13/13 PASS**; schema static **23/23 PASS**; `FROZEN_SQL_CHANGED=NO`; API build PASS; Web build PASS.
- Fresh real Firefox acceptance at the same head: **1/1 PASS (10.4s)**; response-unknown same-key replay returned 200 with the exact Assessment; `M2_D_REAL_BROWSER=PASS`; `M2_D_MOBILE_390x844=PASS`; disposable browser PG container removed.
- Full repository suite at the same head: **4258 PASS / 16 FAIL / 70 SKIP**, 154 passed / 4 failed / 9 skipped files; `FULL_SUITE_EXIT=1`. The 16 failures remain the unrelated Weread set already documented (three shell/cwd suites plus the reading-archive timezone assertion); they are reported exactly and are not relabeled as PASS.
- Final whole-branch review: self-review because this harness has no reviewer-subagent tool. Reviewed command/read privacy boundaries, idempotency replay, stale-preview/atomic write path, browser receipt/recovery, and Review Focus cases; **0 Critical / 0 Important** findings. CI exposed an acceptance-harness/product interaction around post-commit evidence reuse; RED browser failures were resolved by preserving selected evidence while consuming only the preview, then re-previewing for the next Assessment intent.
- `M2_D_IMPLEMENTATION=COMPLETE_ON_BRANCH`; `M2_E_STARTED=NO`; `FROZEN_SQL_CHANGED=NO`; `PRODUCTION_CHANGED=NO`; `PRODUCTION_DEPLOYED=NO`. This status-doc commit still requires the exact-head CI smoke before merge review.

## M2-C Evidence Selection — current checkpoint

- task_id: `S32_M2C_EVIDENCE_SELECTION_EXECUTION_R1`; branch `feat/s32-m2c-evidence-selection`; baseline `8f5b4829b172ebae6a0f99201237da0e5666a33b`; spec `23f47490cb5fc9bd872409c98ca24c27f14c0af5`; plan `951ae496ea01bad05897bba65ac52d50ef1b009b`. See the PR for tested_commit and full evidence.
- Implemented evidence manifest draft domain (canonical fixed-order JSON + server-authoritative SHA-256), selection application service, read-only REPEATABLE READ Postgres store (candidates + preview authorization in one query each), private routes on the shared Pool, strict Web client, and a page-local EvidenceEditor with explicit roles and preview invalidation.
- Gates: targeted API 43 PASS; API S32 scoped 500 PASS/52 SKIP; targeted Web 65 PASS; Web research 247 PASS; Web broad 2842 PASS; API/Web builds PASS; schema static PASS; real PG16 8 PASS (disposable container removed); ZERO_WRITE_PG_GATE=PASS; frozen SQL unchanged; diff check clean. Full suite fresh: 4115 PASS / 15 known unrelated weread FAIL / 1 known weread unhandled rejection.
- Real Firefox 146.0.1 acceptance: candidates PASS (no storage_key/remote_uri/note content leakage); explicit roles PASS (no default role); preview PASS (persisted=false, no Manifest ID); preview invalidation PASS (5 mutations); old immutable NoteRevision preview PASS; cross-Project rejected with foreign≡nonexistent identical 404s; independent degradation PASS; no browser persistence, reload discards draft; archived read PASS; DB zero-write PASS (six-table counts unchanged); mobile 390×844 no overflow PASS.
- Whole-branch review PASS (self-review, no fresh reviewer): 11 inspections, 0 Critical/Important, 1 Minor deferred (declared-source-missing asymmetry between candidates vs preview authorization paths).
- MERGED=NO; DEPLOYED=NO; PRODUCTION_CHANGED=NO; M2_D_STARTED=NO. Next: PR review.

## M2-B Candidate Claims — current checkpoint

- task_id: `S32_M2B_CANDIDATE_CLAIMS_EXECUTION_R1`; branch `feat/s32-m2b-candidate-claims`; tested_commit `495c75f5cffdcbffa5d3b6bb5173f039d0f0da64`; baseline `beb3888600c6c9520624093da00619d74a15d68f`; spec `98e521c1962ef9c6152badef541ac3ab1fa1bd99`; plan `eb334d756d07b06a7cb6703d0cf56aa7922b9a8f`.
- Implemented Claim domain (normalize/hash, 1-4000 chars), application service, atomic Postgres store (idempotency-scoped create/replay, lifecycle gates, fail-closed dangling checks), private routes on the shared Pool, Web client with three-state pending-receipt authority, and a separately degradable claims section in Issue Detail.
- Gates: targeted API 55 PASS; API S32 scoped 455 PASS/44 skipped; targeted Web 49 PASS; Web research 202 PASS; Web broad 2797 PASS; API/Web builds PASS; schema static 23 PASS; real PG16 12 PASS (disposable container removed); frozen SQL unchanged; diff check clean.
- Real Firefox 146.0.1 hard acceptance (external runner, no repo dependency changes): normal create PASS; response-unknown PASS (same idempotency key replay 201→200, same claim id, 1 claim/1 relation, statement frozen); read-only replay PASS (archived project + resolved/archived issue: list 200, new key 409, completed key 200 same claim); independent degradation PASS; mobile 390×844 no overflow PASS; API+PG restart persistence PASS; acceptance temp data cleaned, dev fixture preserved.
- Final whole-branch review PASS (lifecycle drift replay, cross-Project privacy/idempotency namespace, historical Claim compatibility, dangling fail-closed, storage asymmetry). Full suite fresh recount: 4025 PASS / 15 known unrelated weread FAIL (3 files, spawnSync cwd assumption, first-commit 2026-07-03) / 1 known weread unhandled rejection.
- MERGED=NO; DEPLOYED=NO; PRODUCTION_CHANGED=NO; M2_C_STARTED=NO. Next: PR review.

## PR #15 review fixes — current checkpoint

- task_id: `S32_M2A_PR15_REVIEW_FIX_R1`; FIX_BASE: `84fbb58a585de1c60dc0cd2a24f71719d4a491d3`; FIX_TESTED_COMMIT: `5c145811f8b88d660ff5fb7123127714b45a6103`; [PR #15](https://github.com/conanxin/book-id-search/pull/15) awaits rereview.
- Fixed unconfirmed draft locking, memory receipt fallback, duplicate Materials section, and literal Unicode White_Space normalization with matching server/Web hashes. Targeted RED demonstrated the defects before implementation.
- Targeted API 67 PASS; targeted Web 51 PASS; API S32 400 PASS / 32 SKIP; Web research 155 PASS; Web broad 2750 PASS. API/Web builds and schema static 23 PASS. PG16 7 PASS, container removed. Frozen SQL unchanged; diff check PASS.
- Real browser dropped the response after a committed 201, confirmed both fields disabled, then replayed identical payload/key with 200 and the same Issue. SQL confirmed one Issue and one owner binding. Ready Materials has one heading/section. Evidence: `logs/s32-m2a-review-fix/` and `/home/conanxin/codex-artifacts/s32-m2a/pr15-fix-*.png`.
- Full suite: 3923 PASS / 32 SKIP / 15 known unrelated FAIL plus the known CLI-import error, unchanged from baseline. Initial parallel suites hit three resource-contention timeouts; sequential `--maxWorkers=1` reruns passed without product changes.
- MERGED=NO; DEPLOYED=NO; PRODUCTION_CHANGED=NO; M2_B_STARTED=NO. Next: rereview PR #15.

## Original implementation evidence (historical)

- task_id: `S32_M2A_RESEARCH_ISSUES_NATIVE_R1`; implementation is complete on branch `feat/s32-m2a-research-issues` in `/home/conanxin/codex-projects/book-id-search-s32-m2a`.
- source_baseline: `4204815f8a550ad8ce9fa0ab7bdf4afe486f1e56`; spec: `35f3b422ad46972d0af8fcbd95e0d8d7d26b508e`; plan: `b8f966209ec2cbcfd55d60f464edcbe236f3f392`; tested_commit: `35c9daac6e558e0be6a5136510645454d04de23e`.
- Implemented Project-owned Research Issues with OPEN-only idempotent creation, canonical single-owner integrity checks, independent list/detail reads, archived read-only behavior, pending browser receipts, Project Issues UI, and a dedicated Issue Detail route. M2-B was not started.
- API S32 scoped: **399 PASS / 32 SKIP** (28 passed / 6 skipped files). Web research: **152 PASS** (11 files). Web broad: **2747 PASS** (67 files). API/Web builds, schema static (**23 PASS**), frozen SQL diff, and `git diff --check` passed.
- Disposable PostgreSQL 16: **7 PASS**; `S32_M2A_REAL_PG=PASS`; `DISPOSABLE_TEST_CONTAINER_REMOVED=YES`. It proved concurrent idempotent create, key conflict, archived completed replay, rollback atomicity, integrity failures, and cross-Project privacy using only the frozen M0 migration.
- Real browser ACTIVE acceptance created `刘祥店迁出时间`, opened its dedicated detail, returned to the canonical list, and preserved it after refresh. Response-unknown acceptance committed the POST while the browser response was deliberately dropped, showed the unconfirmed state, retried the same idempotency key, recovered the exact Issue, and left one Issue/owner binding.
- Real browser ARCHIVED acceptance kept list/detail readable, hid creation, returned `409 PROJECT_READ_ONLY` for a new key, replayed a completed key with `200`, and left counts unchanged. The local Project was restored to ACTIVE.
- Independent degradation passed in both directions: Issue failure did not hide Materials, and Overview failure did not hide Issues. Restarting the local API and development PostgreSQL container preserved list/detail and completed replay. Firefox at 390×844 had no horizontal overflow on the Project section, create form, or Issue Detail.
- Evidence is ignored under `logs/s32-m2a/` and `/home/conanxin/codex-artifacts/s32-m2a/`.
- Full repository test: **3919 PASS / 32 SKIP / 15 FAIL**, 129 passed / 6 skipped / 3 failed files, plus one unhandled error. Failures exactly matched the known unrelated 15 WeRead cwd failures and the `apply-match-review.ts` import-time exit; no new scoped failure appeared.
- IMPLEMENTED=YES; TESTED=PASS_WITH_KNOWN_UNRELATED_FULL_SUITE_FAILURES; COMMITTED=YES; MERGED=NO; DEPLOYED=NO; PRODUCTION_CHANGED=NO; PRODUCTION_DEPLOYED=NO; M2_B_STARTED=NO.
- Next: open and review the single M2-A PR. Do not merge, deploy, or start M2-B.
