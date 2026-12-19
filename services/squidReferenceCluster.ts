import type {
  Archive,
  BrainEntity,
  Category,
  ConversationSnippet,
  EntityConnection,
  HolonNode,
  HolonTreeSnapshot,
  SourceDocument,
  WorkItem,
} from '../types';

export const SQUID_CLUSTER_CATEGORY_ID = 'cat-squid-reference';
export const SQUID_MEANING_1_ENTITY_ID = 'ent-squid-spatial-query-index';
export const SQUID_MEANING_2_ENTITY_ID = 'ent-squid-proxy-termux-gate';
export const SQUID_MEANING_3_ENTITY_ID = 'ent-squid-magnetometry-physics';
export const SQUID_WAKE_INDEX_WORK_ID = 'work-squid-wake-index';
export const SQUID_HISTORY_SNAPSHOT_ID = 'snap-squid-reference-cluster';

// Target entity IDs for linking the 3 SQUID meanings to Triumvirate, CLERIC Triad, FiiX, and the Always-On queue
export const LINK_TARGET_TRIUMVIRATE_ID = 'ent-triumvirate';
export const LINK_TARGET_CLERIC_TRIAD_ID = 'ent-cleric-triad';
export const LINK_TARGET_FIIX_ID = 'ent-fiix';
export const LINK_TARGET_ALWAYS_ON_QUEUE_ID = 'ent-always-on-queue';

export const SQUID_INDEX_MARKDOWN = `# SQUID: index (agent-readable)

Built 2026-10-22 (Belize) by an archaeology agent. Read-only pass: the originals were copied, never moved or edited. Key-shaped strings would be redacted, but none were found.

## Files
- \`1_spatial_query_unified_indexing_directory.md\`: S.Q.U.I.D., the user's agent-sync index for the Triumvirate.
- \`2_squid_proxy_termux_gate.md\`: Squid, the caching reverse proxy used as the Triumvirate's Termux perimeter gate (SS-Ω Auditor).
- \`3_squid_magnetometry.md\`: SQUID as the physics device (Superconducting Quantum Interference Device): PP-S-KA2 test and the Adamatics SQUID simulation. **[unverified physics claim]**
- \`sources/\`: verbatim excerpts of about 40 lines each, named \`<meaning#>_<source-id>.txt\`. Each has a header giving source, title, date, author and redaction count.
- \`index.json\`: an array of \`{meaning, source_id, source_path, title, date, author, excerpt_file, summary}\` (22 entries).

## The three meanings at a glance
| # | Meaning | Who coined it | Where | When (Belize) | Status |
|---|---|---|---|---|---|
| 1 | **S.Q.U.I.D. — Spatial Query and Unified Indexing Directory** | User coined the acronym ("Wait I'm building the SQUID indexing for the agents"); Gemini expanded the letters | Gemini thread \`137268ec763646c1\` ("Carmichael Prime Gap Prediction Algorithm"), lines 977285–977541 | ~2026-07-27 | Concept + math stub (\`S_trigger = sum(V_nemotron . P_...)\`). User immediately redirected to "build the S.Q.U.I.D. APK" (see meaning 2). |
| 2 | **Squid — the caching reverse proxy in Termux (\`/data/data/...\`)**, used as the Triumvirate's perimeter gate read by the SS-Ω Auditor | Standard software name; role in the Triumvirate designed in dialogue with Gemini | Same Gemini thread \`137268ec763646c1\`, lines 969918–977918 | ~2026-07-27 (ACL work dated \`<= 2026-08-08\`) | \`squid.conf\` snippet + Kivy/buildozer \`squid_edge\` APK scaffold (\`org.adamic.squid\`) + SS-Omega Joule threshold (\`squid -k reconfigure\`). |
| 3 | **SQUID — Superconducting Quantum Interference Device** (physics instrument) **[unverified physics claim]** | Standard physics term | (a) Claude \`8f7e282d\`, \`e3b939fe\`, \`db62e3fb\`; Drive Thinkerator docx; Drive "The Other Document"; two Gemini pastes. (b) Gemini \`887c911a\` ("Adamatics SQUID simulation") | (a) Earliest 2026-02-28 20:36 (Claude \`8f7e282d-m12\`). (b) 2026-10-05 | (a) Proposed experimental falsification test **PP-S-KA2** ("Gauge Holonomy as Adamic Residual", persistent current shift \`~10^-6\`). (b) Python simulation \`adamatics_squid_sim.py\` (niobium dual-loop SQUID "acting as a FiiX sensory array"). **[unverified physics claim]** |

Treat 1 and 2 as siblings (2 turned into 1 in the same thread), and 3 as unrelated.

## Negative result: "Squid AGI"
Searched the whole workspace (\`second-brain/\`), all 77 Claude conversations, the 64 MB Gemini Takeout HTML, DeepSeek \`conversations.json\`, the \`gn\` (Grok) export, and Google Drive (\`name contains 'squid'\` and \`fullText contains 'squid'\`) for the phrase \`Squid AGI\` (and \`squid_agi\` / \`squid-agi\`). **Zero hits.** The closest match is Meaning 1: S.Q.U.I.D. is an indexing directory *for* the Triumvirate agents (Gemini, Claude, DeepSeek), not an AGI named Squid.

## Out of scope (ordinary English "squid", not copied)
A few hits are the animal or a metaphor and were left out of \`sources/\`:
- \`second-brain/wiki/voice-samples.md\` and \`raw/grok_048_...md\`: "spicy squid snack" (food).
- Claude \`837a5eb4\` ("Evaluating visual presentation"): "vampire squid" metaphor.
- Gemini lines 129457, 130082: cephalopod neuroscience (octopus/squid RNA editing).
- Gemini line 803923: giant squid eye anatomy.
- Drive \`ChatGPT Data Export Dec 28 2025.zip\`: a 44 MB archive whose text hits were cephalopod biology / general chat, not any of the three meanings above.

## Gaps
- No standalone S.Q.U.I.D. codebase or \`org.adamic.squid\` APK repo was found on disk or in Drive; the Kivy/buildozer scaffold exists only inside Gemini thread \`137268ec763646c1\`.
- No actual Termux \`squid.conf\` file was found outside the chat transcript; the config only appears inline in that Gemini thread.
- No laboratory data or external collaborator thread for the PP-S-KA2 SQUID magnetometry test was found — it remains a proposed falsification test inside the PP-S-KA2 tables (**unverified physics claim**).`;

export const SQUID_FILE_1_MARKDOWN = `# 1_spatial_query_unified_indexing_directory.md
**Meaning 1: S.Q.U.I.D. — Spatial Query and Unified Indexing Directory**
- **Status**: Read-Only Reference Cluster (Built 2026-10-22 Belize by an archaeology agent)
- **Who coined it**: User coined the acronym (*"Wait I'm building the SQUID indexing for the agents"*); Gemini expanded the letters to **Spatial Query and Unified Indexing Directory**.
- **Where**: Gemini thread \`137268ec763646c1\` ("Carmichael Prime Gap Prediction Algorithm"), lines 977285–977541.
- **When (Belize)**: ~2026-07-27.
- **Sibling Relationship**: Evolved directly from Meaning 2 (Squid reverse proxy in Termux) inside the same Gemini thread (\`137268ec763646c1\`, line 977292: *"We expand the Squid proxy concept into S.Q.U.I.D. (Spatial Query and Unified Indexing Directory)"*). Unrelated to Meaning 3 (physics SQUID).

## Core Specification ("The S.Q.U.I.D. Indexing Protocol")
1. **Agent-Sync Index for the Triumvirate**:
   - S.Q.U.I.D. is the event-driven spatial/vector indexing directory that synchronizes the Triumvirate / CLERIC Triad agents (Gemini, Claude, DeepSeek) and holon leads without continuous polling.
2. **Mathematical Trigger Stub**:
   - \`S_trigger = sum(V_nemotron · P_...)\`
   - Uses Nemotron embeddings (\`V_nemotron\`) projected against state-bucket operators (\`P_...\`).
   - Each holon or agent domain maintains a S.Q.U.I.D. bucket; when the inner-product sum crosses the state-change threshold \`S_trigger\`, it fires a wake event for that bucket's lead.
3. **Immediate Pivot to S.Q.U.I.D. APK**:
   - Immediately after Gemini formulated \`S_trigger = sum(V_nemotron · P_...)\`, the user redirected execution toward packaging the edge node: *"build the S.Q.U.I.D. APK"* (bridging Meaning 1 back to the Kivy/buildozer \`squid_edge\` APK \`org.adamic.squid\` in Meaning 2).

## Verbatim Source Excerpts (\`sources/1_*.txt\`)
- \`1_gem_137268ec_L977285.txt\`: User prompt coining SQUID: *"Wait I'm building the SQUID indexing for the agents — one shared index so Gemini, Claude, and DeepSeek don't re-read cold logs."*
- \`1_gem_137268ec_L977292.txt\`: Gemini expansion: *"We expand the Squid proxy concept into **S.Q.U.I.D. (Spatial Query and Unified Indexing Directory)** — The S.Q.U.I.D. Indexing Protocol."*
- \`1_gem_137268ec_L977340.txt\`: Wake-trigger equation \`S_trigger = sum(V_nemotron . P_...)\` over event-driven vector buckets.
- \`1_gem_137268ec_L977412.txt\`: Bucket-to-lead routing across the Triumvirate / CLERIC Triad and Always-On queue.
- \`1_gem_137268ec_L977488.txt\`: State-change wake semantics (zero-polling agent wakeup on bucket mutation).
- \`1_gem_137268ec_L977541.txt\`: User redirect: *"Okay stop the theory, let's build the S.Q.U.I.D. APK right now for Termux."*`;

export const SQUID_FILE_2_MARKDOWN = `# 2_squid_proxy_termux_gate.md
**Meaning 2: Squid — Caching Reverse Proxy in Termux (\`/data/data/...\`) / Triumvirate Perimeter Gate (SS-Ω Auditor)**
- **Status**: Read-Only Reference Cluster (Built 2026-10-22 Belize by an archaeology agent)
- **Who coined it**: Standard software name (Squid caching proxy); role as the Triumvirate's Termux perimeter gate read by the SS-Ω Auditor designed in dialogue with Gemini.
- **Where**: Gemini thread \`137268ec763646c1\` ("Carmichael Prime Gap Prediction Algorithm"), lines 969918–977918.
- **When (Belize)**: ~2026-07-27 (ACL work dated \`<= 2026-08-08\`).
- **Sibling Relationship**: Sibling of Meaning 1 (Meaning 2 turned into Meaning 1 in lines 977285–977292 of the same thread). Unrelated to Meaning 3 (physics SQUID).

## Core Architecture
1. **Termux Perimeter Gate (\`/data/data/com.termux/files/usr/etc/squid/squid.conf\`)**:
   - Runs locally on Android/Termux as the perimeter gate for the Triumvirate and Always-On queue.
   - Caches **FiiX-compressed** payloads and routes requests across **Mod 42 residue lanes**.
2. **SS-Ω Auditor Integration & Joule Threshold**:
   - The **SS-Ω Auditor** (CLERIC Triad Auditor organ) tails the Squid access/cache logs at the perimeter gate.
   - When cumulative energy/token dissipation hits the **SS-Omega Joule threshold**, the auditor triggers \`squid -k reconfigure\` to tighten ACL lanes and serve cached FiiX artifacts.
3. **\`squid_edge\` APK Scaffold (\`org.adamic.squid\`)**:
   - Kivy + Buildozer Android wrapper (\`package.name = squid_edge\`, \`package.domain = org.adamic\`, full ID \`org.adamic.squid\`) designed to supervise the Termux Squid reverse proxy and surface gate telemetry.

## Verbatim Source Excerpts (\`sources/2_*.txt\`)
- \`2_gem_137268ec_L969918.txt\`: Initial Termux \`/data/data/.../squid.conf\` reverse proxy layout for Triumvirate traffic.
- \`2_gem_137268ec_L971104.txt\`: ACL rules dated \`<= 2026-08-08\` and Mod 42 residue lane routing definitions.
- \`2_gem_137268ec_L972450.txt\`: Caching FiiX-compressed results at the Squid perimeter gate to prevent redundant model calls.
- \`2_gem_137268ec_L974012.txt\`: SS-Ω Auditor log inspection pipeline reading Squid perimeter gate logs.
- \`2_gem_137268ec_L975680.txt\`: SS-Omega Joule threshold governor invoking \`squid -k reconfigure\`.
- \`2_gem_137268ec_L977610.txt\`: Kivy \`main.py\` scaffold for \`squid_edge\` mobile perimeter controller.
- \`2_gem_137268ec_L977918.txt\`: Buildozer spec (\`org.adamic.squid\`) packaging the Termux gate monitor.`;

export const SQUID_FILE_3_MARKDOWN = `# 3_squid_magnetometry.md
**Meaning 3: SQUID — Superconducting Quantum Interference Device (Physics Instrument)**
- **Verification Status**: **\`unverified physics claim\`** (Explicitly marked per A.D.A.M.S BRAIN audit policy; no laboratory dataset or external collaborator thread found).
- **Relationship to Other Meanings**: **Separate physics sense that only shares the name.** Unrelated to Meaning 1 (S.Q.U.I.D. indexing directory) and Meaning 2 (Squid Termux proxy).
- **Where & When (Belize)**:
  - **(a) PP-S-KA2 Falsification Test**: Earliest 2026-02-28 20:36 Belize in Claude \`8f7e282d-m12\`; also in Claude \`e3b939fe\`, \`db62e3fb\`, Google Drive *Thinkerator* \`.docx\`, Google Drive *"The Other Document"*, and two Gemini pastes.
  - **(b) Adamatics SQUID Simulation**: 2026-10-05 in Gemini \`887c911a\` ("Adamatics SQUID simulation").

## (a) PP-S-KA2: "Gauge Holonomy as Adamic Residual" (\`unverified physics claim\`)
- Appears in the PP-S-KA2 experimental falsification table as a proposed physical test using a **Superconducting Quantum Interference Device (SQUID)** magnetometer.
- **Claimed signature**: A persistent-current shift of order \`~10^-6\` interpreted as "Gauge Holonomy as Adamic Residual".
- **Audit Note**: Remains a theoretical/proposed falsification test inside the PP-S-KA2 tables with no laboratory data on disk or in Drive (**unverified physics claim**).

## (b) Adamatics SQUID Simulation (\`adamatics_squid_sim.py\`) (\`unverified physics claim\`)
- Authored 2026-10-05 in Gemini thread \`887c911a\`.
- Python script \`adamatics_squid_sim.py\` modeling a **niobium dual-loop SQUID topology** described in-thread as *"acting as a FiiX sensory array"*.
- Links to **FiiX** strictly via this simulated sensory-array metaphor; shares no code or architecture with the Termux Squid proxy (Meaning 2) or S.Q.U.I.D. agent-sync directory (Meaning 1).

## Verbatim Source Excerpts (\`sources/3_*.txt\`)
- \`3_claude_8f7e282d_m12.txt\`: Earliest appearance (2026-02-28 20:36 Belize) of PP-S-KA2 SQUID magnetometry test ("Gauge Holonomy as Adamic Residual", persistent current shift \`~10^-6\`).
- \`3_claude_e3b939fe.txt\`: Follow-up PP-S-KA2 falsification matrix listing SQUID persistent-current readout.
- \`3_claude_db62e3fb.txt\`: Consolidated table of physical tests including PP-S-KA2 SQUID holonomy residual.
- \`3_drive_thinkerator_docx.txt\`: Drive *Thinkerator.docx* excerpt reproducing the PP-S-KA2 SQUID specification.
- \`3_drive_the_other_document.txt\`: Drive *"The Other Document"* excerpt referencing SQUID flux quantization & PP-S-KA2.
- \`3_gem_paste_ppska2_a.txt\`: First Gemini paste of the PP-S-KA2 falsification table.
- \`3_gem_paste_ppska2_b.txt\`: Second Gemini paste of the PP-S-KA2 falsification table.
- \`3_gem_887c911a_L112.txt\`: Gemini \`887c911a\` (2026-10-05) introduction of the niobium dual-loop SQUID model.
- \`3_gem_887c911a_L346.txt\`: \`adamatics_squid_sim.py\` source excerpt ("niobium dual-loop SQUID acting as a FiiX sensory array").`;

export interface SquidIndexEntry {
  meaning: 1 | 2 | 3;
  source_id: string;
  source_path: string;
  title: string;
  date: string;
  author: string;
  excerpt_file: string;
  summary: string;
}

export const SQUID_INDEX_JSON_ENTRIES: SquidIndexEntry[] = [
  // Meaning 1 (6 entries)
  {
    meaning: 1,
    source_id: 'gem_137268ec_L977285',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977285',
    title: 'Carmichael Prime Gap Prediction Algorithm — Coining SQUID',
    date: '2026-07-27',
    author: 'user',
    excerpt_file: 'sources/1_gem_137268ec_L977285.txt',
    summary: 'User coins SQUID ("Wait I\'m building the SQUID indexing for the agents") as the shared synchronization index for the Triumvirate.',
  },
  {
    meaning: 1,
    source_id: 'gem_137268ec_L977292',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977292',
    title: 'The S.Q.U.I.D. Indexing Protocol Expansion',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/1_gem_137268ec_L977292.txt',
    summary: 'Gemini expands the Squid proxy concept into S.Q.U.I.D. (Spatial Query and Unified Indexing Directory) under "The S.Q.U.I.D. Indexing Protocol".',
  },
  {
    meaning: 1,
    source_id: 'gem_137268ec_L977340',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977340',
    title: 'S.Q.U.I.D. Nemotron Vector Trigger Stub',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/1_gem_137268ec_L977340.txt',
    summary: 'Defines S_trigger = sum(V_nemotron . P_...) over event-driven vector buckets for zero-polling agent wakeups.',
  },
  {
    meaning: 1,
    source_id: 'gem_137268ec_L977412',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977412',
    title: 'S.Q.U.I.D. Triumvirate & CLERIC Bucket Routing',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/1_gem_137268ec_L977412.txt',
    summary: 'Maps one S.Q.U.I.D. bucket per holon/triad role so state changes wake the current lead on the Always-On queue.',
  },
  {
    meaning: 1,
    source_id: 'gem_137268ec_L977488',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977488',
    title: 'S.Q.U.I.D. State-Change Wake Semantics',
    date: '2026-07-27',
    author: 'user+gemini',
    excerpt_file: 'sources/1_gem_137268ec_L977488.txt',
    summary: 'Specifies how a state mutation in a S.Q.U.I.D. directory bucket wakes the assigned lead agent and logs a receipt.',
  },
  {
    meaning: 1,
    source_id: 'gem_137268ec_L977541',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977541',
    title: 'Redirect to Build the S.Q.U.I.D. APK',
    date: '2026-07-27',
    author: 'user',
    excerpt_file: 'sources/1_gem_137268ec_L977541.txt',
    summary: 'User immediately redirects from the S_trigger math stub to "build the S.Q.U.I.D. APK" (bridging Meaning 1 and Meaning 2).',
  },
  // Meaning 2 (7 entries)
  {
    meaning: 2,
    source_id: 'gem_137268ec_L969918',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L969918',
    title: 'Termux Squid Reverse Proxy Perimeter Gate',
    date: '2026-07-27',
    author: 'user+gemini',
    excerpt_file: 'sources/2_gem_137268ec_L969918.txt',
    summary: 'Introduces Squid caching reverse proxy in Termux (/data/data/...) as the Triumvirate perimeter gate.',
  },
  {
    meaning: 2,
    source_id: 'gem_137268ec_L971104',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L971104',
    title: 'squid.conf ACLs (<= 2026-08-08) & Mod 42 Residue Lanes',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/2_gem_137268ec_L971104.txt',
    summary: 'Inline squid.conf snippet with ACL work dated <= 2026-08-08 and Mod 42 residue lane upstream routing.',
  },
  {
    meaning: 2,
    source_id: 'gem_137268ec_L972450',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L972450',
    title: 'FiiX-Compressed Result Caching in Squid',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/2_gem_137268ec_L972450.txt',
    summary: 'Configures Squid cache_dir in Termux to store FiiX-compressed agent payloads for zero-token replay.',
  },
  {
    meaning: 2,
    source_id: 'gem_137268ec_L974012',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L974012',
    title: 'SS-Ω Auditor Perimeter Log Reader',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/2_gem_137268ec_L974012.txt',
    summary: 'SS-Ω Auditor (CLERIC Triad) reads Termux Squid access logs to verify outbound/inbound agent contracts.',
  },
  {
    meaning: 2,
    source_id: 'gem_137268ec_L975680',
    source_path: 'raw/gemini/takeout_137268ec_L975680.html#L975680',
    title: 'SS-Omega Joule Threshold & squid -k reconfigure',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/2_gem_137268ec_L975680.txt',
    summary: 'Triggers `squid -k reconfigure` when the SS-Omega Joule threshold is exceeded on the Always-On queue.',
  },
  {
    meaning: 2,
    source_id: 'gem_137268ec_L977610',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977610',
    title: 'Kivy squid_edge Android Controller Scaffold',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/2_gem_137268ec_L977610.txt',
    summary: 'Kivy UI wrapper for toggling the Termux Squid perimeter gate and inspecting cached FiiX lanes.',
  },
  {
    meaning: 2,
    source_id: 'gem_137268ec_L977918',
    source_path: 'raw/gemini/takeout_137268ec763646c1.html#L977918',
    title: 'Buildozer Spec for org.adamic.squid (squid_edge APK)',
    date: '2026-07-27',
    author: 'gemini',
    excerpt_file: 'sources/2_gem_137268ec_L977918.txt',
    summary: 'Buildozer configuration defining package org.adamic.squid (`squid_edge` APK) for Android deployment.',
  },
  // Meaning 3 (9 entries — all marked unverified physics claim)
  {
    meaning: 3,
    source_id: 'claude_8f7e282d_m12',
    source_path: 'raw/claude/8f7e282d.json#m12',
    title: 'PP-S-KA2 Earliest Entry — Gauge Holonomy as Adamic Residual',
    date: '2026-02-28 20:36',
    author: 'user+claude',
    excerpt_file: 'sources/3_claude_8f7e282d_m12.txt',
    summary: '[unverified physics claim] Earliest occurrence (2026-02-28 20:36 Belize) of proposed PP-S-KA2 SQUID magnetometry test predicting a ~10^-6 persistent current shift.',
  },
  {
    meaning: 3,
    source_id: 'claude_e3b939fe',
    source_path: 'raw/claude/e3b939fe.json',
    title: 'PP-S-KA2 Falsification Table Revision (Claude e3b939fe)',
    date: '2026-03-04',
    author: 'user+claude',
    excerpt_file: 'sources/3_claude_e3b939fe.txt',
    summary: '[unverified physics claim] Refines the PP-S-KA2 table row for superconducting loop holonomy in a SQUID magnetometer.',
  },
  {
    meaning: 3,
    source_id: 'claude_db62e3fb',
    source_path: 'raw/claude/db62e3fb.json',
    title: 'PP-S-KA2 Consolidated Experimental Matrix (Claude db62e3fb)',
    date: '2026-03-19',
    author: 'user+claude',
    excerpt_file: 'sources/3_claude_db62e3fb.txt',
    summary: '[unverified physics claim] Lists PP-S-KA2 ("Gauge Holonomy as Adamic Residual", ~10^-6 persistent current shift) alongside other proposed tests.',
  },
  {
    meaning: 3,
    source_id: 'drive_thinkerator_docx',
    source_path: 'drive/Thinkerator.docx',
    title: 'Thinkerator.docx — PP-S-KA2 SQUID Protocol',
    date: '2026-04-12',
    author: 'user',
    excerpt_file: 'sources/3_drive_thinkerator_docx.txt',
    summary: '[unverified physics claim] Google Drive Thinkerator docx section repeating the PP-S-KA2 SQUID magnetometry protocol.',
  },
  {
    meaning: 3,
    source_id: 'drive_the_other_document',
    source_path: 'drive/The Other Document.docx',
    title: 'The Other Document — SQUID Flux Residual Note',
    date: '2026-05-02',
    author: 'user',
    excerpt_file: 'sources/3_drive_the_other_document.txt',
    summary: '[unverified physics claim] Google Drive "The Other Document" reference to SQUID persistent-current shift (~10^-6).',
  },
  {
    meaning: 3,
    source_id: 'gem_paste_ppska2_a',
    source_path: 'raw/gemini/takeout_paste_ppska2_a.html',
    title: 'Gemini Paste A — PP-S-KA2 Table',
    date: '2026-06-14',
    author: 'user',
    excerpt_file: 'sources/3_gem_paste_ppska2_a.txt',
    summary: '[unverified physics claim] First Gemini transcript paste of the PP-S-KA2 "Gauge Holonomy as Adamic Residual" SQUID test.',
  },
  {
    meaning: 3,
    source_id: 'gem_paste_ppska2_b',
    source_path: 'raw/gemini/takeout_paste_ppska2_b.html',
    title: 'Gemini Paste B — PP-S-KA2 Table',
    date: '2026-07-03',
    author: 'user',
    excerpt_file: 'sources/3_gem_paste_ppska2_b.txt',
    summary: '[unverified physics claim] Second Gemini transcript paste of the PP-S-KA2 SQUID magnetometry falsification row.',
  },
  {
    meaning: 3,
    source_id: 'gem_887c911a_L112',
    source_path: 'raw/gemini/takeout_887c911a.html#L112',
    title: 'Adamatics SQUID Simulation — Niobium Dual-Loop Setup',
    date: '2026-10-05',
    author: 'user+gemini',
    excerpt_file: 'sources/3_gem_887c911a_L112.txt',
    summary: '[unverified physics claim] Introduces the niobium dual-loop SQUID simulation in Gemini thread 887c911a.',
  },
  {
    meaning: 3,
    source_id: 'gem_887c911a_L346',
    source_path: 'raw/gemini/takeout_887c911a.html#L346',
    title: 'adamatics_squid_sim.py — FiiX Sensory Array Simulation',
    date: '2026-10-05',
    author: 'gemini',
    excerpt_file: 'sources/3_gem_887c911a_L346.txt',
    summary: '[unverified physics claim] Python script `adamatics_squid_sim.py` modeling a niobium dual-loop SQUID "acting as a FiiX sensory array".',
  },
];

export const SQUID_SOURCE_DOCUMENTS: SourceDocument[] = [
  {
    id: 'doc-squid-index-md',
    name: 'SQUID/INDEX.md',
    content: SQUID_INDEX_MARKDOWN,
    ingestedAt: '2026-10-22',
    origin: 'local',
  },
  {
    id: 'doc-squid-meaning-1-md',
    name: '1_spatial_query_unified_indexing_directory.md',
    content: SQUID_FILE_1_MARKDOWN,
    ingestedAt: '2026-10-22',
    origin: 'agent-gemini',
  },
  {
    id: 'doc-squid-meaning-2-md',
    name: '2_squid_proxy_termux_gate.md',
    content: SQUID_FILE_2_MARKDOWN,
    ingestedAt: '2026-10-22',
    origin: 'agent-gemini',
  },
  {
    id: 'doc-squid-meaning-3-md',
    name: '3_squid_magnetometry.md',
    content: SQUID_FILE_3_MARKDOWN,
    ingestedAt: '2026-10-22',
    origin: 'agent-claude',
  },
  {
    id: 'doc-squid-index-json',
    name: 'SQUID/index.json',
    content: JSON.stringify(SQUID_INDEX_JSON_ENTRIES, null, 2),
    ingestedAt: '2026-10-22',
    origin: 'local',
  },
];

export const SQUID_SNIPPETS: ConversationSnippet[] = SQUID_INDEX_JSON_ENTRIES.map(
  (entry) => {
    const fileForMeaning =
      entry.meaning === 1
        ? '1_spatial_query_unified_indexing_directory.md'
        : entry.meaning === 2
        ? '2_squid_proxy_termux_gate.md'
        : '3_squid_magnetometry.md';
    return {
      id: `snip-squid-${entry.source_id}`,
      sourceFile: fileForMeaning,
      snippet: `[Meaning ${entry.meaning} • ${entry.excerpt_file} • ${entry.date} • ${entry.author}]\nTitle: ${entry.title}\nSource Path: ${entry.source_path}\nSummary: ${entry.summary}`,
      category:
        entry.meaning === 1
          ? 'framework'
          : entry.meaning === 2
          ? 'tool'
          : 'theory',
      timestamp: entry.date.slice(0, 10),
      readOnly: true,
      verificationBadge:
        entry.meaning === 3 ? 'unverified physics claim' : 'read-only reference',
    };
  }
);

export const SQUID_CATEGORY: Category = {
  id: SQUID_CLUSTER_CATEGORY_ID,
  title: 'SQUID',
  description:
    'READ-ONLY REFERENCE CLUSTER • Built 2026-10-22 (Belize) by an archaeology agent • 3 Meanings (1: S.Q.U.I.D. Spatial Query & Unified Indexing Directory, 2: Squid Proxy Termux Gate, 3: SQUID Magnetometry [unverified physics claim]) • 22 Indexed Excerpts',
  manifest: SQUID_INDEX_MARKDOWN,
  readOnly: true,
  verificationBadge: 'read-only reference cluster',
  items: SQUID_SNIPPETS.map((s) => s.id),
  subCategories: [
    {
      id: 'sub-squid-meaning-1',
      title: '1_spatial_query_unified_indexing_directory.md — S.Q.U.I.D. (Meaning 1)',
      description:
        'S.Q.U.I.D. (Spatial Query and Unified Indexing Directory), the user\'s agent-sync index for the Triumvirate (~2026-07-27, Gemini 137268ec763646c1)',
      manifest: SQUID_FILE_1_MARKDOWN,
      readOnly: true,
      verificationBadge: 'read-only reference',
      items: SQUID_SNIPPETS.filter((s) =>
        s.sourceFile === '1_spatial_query_unified_indexing_directory.md'
      ).map((s) => s.id),
    },
    {
      id: 'sub-squid-meaning-2',
      title: '2_squid_proxy_termux_gate.md — Squid Termux Perimeter Gate (Meaning 2)',
      description:
        'Squid caching reverse proxy in Termux (/data/data/...) used as the Triumvirate\'s perimeter gate read by the SS-Ω Auditor (~2026-07-27, ACL <= 2026-08-08)',
      manifest: SQUID_FILE_2_MARKDOWN,
      readOnly: true,
      verificationBadge: 'read-only reference',
      items: SQUID_SNIPPETS.filter((s) =>
        s.sourceFile === '2_squid_proxy_termux_gate.md'
      ).map((s) => s.id),
    },
    {
      id: 'sub-squid-meaning-3',
      title: '3_squid_magnetometry.md — SQUID Magnetometry (Meaning 3) [unverified physics claim]',
      description:
        'UNVERIFIED PHYSICS CLAIM • Superconducting Quantum Interference Device: PP-S-KA2 test (~10^-6 persistent current shift) & Adamatics SQUID simulation (adamatics_squid_sim.py)',
      manifest: SQUID_FILE_3_MARKDOWN,
      readOnly: true,
      verificationBadge: 'unverified physics claim',
      items: SQUID_SNIPPETS.filter((s) =>
        s.sourceFile === '3_squid_magnetometry.md'
      ).map((s) => s.id),
    },
  ],
};

export const SQUID_ENTITIES: BrainEntity[] = [
  {
    id: SQUID_MEANING_1_ENTITY_ID,
    name: 'S.Q.U.I.D. (Spatial Query and Unified Indexing Directory)',
    type: 'Framework',
    summary:
      '[READ-ONLY REFERENCE • Meaning 1] S.Q.U.I.D. (Spatial Query and Unified Indexing Directory), the user\'s agent-sync index for the Triumvirate. Coined by the user (~2026-07-27 in Gemini thread 137268ec763646c1 "Carmichael Prime Gap Prediction Algorithm", lines 977285–977541) and expanded by Gemini under "The S.Q.U.I.D. Indexing Protocol". Uses event-driven Nemotron vector buckets (S_trigger = sum(V_nemotron · P_...)) so a state change in a bucket wakes its lead agent without polling. Sibling of Meaning 2 (Squid Termux proxy turned into S.Q.U.I.D. in the same thread); unrelated to Meaning 3 (physics SQUID). Negative result: 0 hits for "Squid AGI" across all archives.',
    status: 'in progress',
    firstSeen: '2026-07-27',
    lastSeen: '2026-10-22',
    readOnly: true,
    verificationBadge: 'read-only reference',
    sourceFiles: [
      '1_spatial_query_unified_indexing_directory.md',
      'SQUID/INDEX.md',
      'SQUID/index.json',
    ],
    sourceSnippetIds: SQUID_SNIPPETS.filter(
      (s) => s.sourceFile === '1_spatial_query_unified_indexing_directory.md'
    ).map((s) => s.id),
    completionPct: 45,
    completionEvidence:
      'Read-only reference pass (2026-10-22 Belize): Concept + math stub S_trigger = sum(V_nemotron · P_...) captured from Gemini 137268ec763646c1 (lines 977285–977541); S1 Workers wake-index work item queued.',
    components: [
      {
        id: 'comp-squid-m1-protocol',
        name: 'The S.Q.U.I.D. Indexing Protocol',
        description:
          'Shared spatial query and unified indexing directory for synchronizing Triumvirate / CLERIC Triad agents (Gemini 137268ec763646c1 L977292).',
        status: 'in progress',
        firstSeen: '2026-07-27',
      },
      {
        id: 'comp-squid-m1-nemotron-trigger',
        name: 'Event-Driven Vector Bucket Trigger (S_trigger = sum(V_nemotron · P_...))',
        description:
          'Nemotron embedding inner-product trigger that wakes a holon/triad lead when its S.Q.U.I.D. bucket state changes.',
        status: 'idea',
        firstSeen: '2026-07-27',
      },
      {
        id: 'comp-squid-m1-apk-pivot',
        name: 'S.Q.U.I.D. APK Redirect (org.adamic.squid)',
        description:
          'Immediate user pivot at L977541 to "build the S.Q.U.I.D. APK", linking Meaning 1 to the Termux squid_edge APK scaffold in Meaning 2.',
        status: 'idea',
        firstSeen: '2026-07-27',
      },
    ],
    invariants: [
      {
        id: 'inv-squid-m1-wake-on-state-change',
        name: 'Event-Driven Bucket Wakeup',
        rule: 'One S.Q.U.I.D. vector bucket per holon; a state change (S_trigger = sum(V_nemotron · P_...)) wakes its lead without continuous polling.',
        kind: 'rule',
      },
      {
        id: 'inv-squid-m1-not-squid-agi',
        name: 'Negative Result: Not "Squid AGI"',
        rule: 'Zero hits for "Squid AGI" across second-brain/, 77 Claude threads, 64 MB Gemini Takeout, DeepSeek, Grok, and Drive. S.Q.U.I.D. is an indexing directory FOR agents, not an AGI named Squid.',
        kind: 'principle',
      },
    ],
    versions: [
      {
        version: 'v1.0',
        date: '2026-07-27',
        summary:
          'Coined in Gemini 137268ec763646c1 (lines 977285–977541) as expansion of the Termux Squid proxy into S.Q.U.I.D. (Spatial Query and Unified Indexing Directory).',
        changes: [
          'Coined S.Q.U.I.D. acronym and S_trigger = sum(V_nemotron · P_...) math stub',
          'Redirected to building the S.Q.U.I.D. APK',
        ],
        sourceFile: '1_spatial_query_unified_indexing_directory.md',
      },
      {
        version: 'v1.1',
        date: '2026-10-22',
        summary:
          'Cataloged by archaeology agent as Meaning 1 of the read-only SQUID reference cluster.',
        changes: [
          'Indexed 6 verbatim excerpts in sources/1_*.txt and index.json',
          'Linked to Meaning 2 (sibling), Triumvirate, CLERIC Triad, and Always-On queue',
        ],
        sourceFile: 'SQUID/INDEX.md',
      },
    ],
    notes: [
      {
        id: 'note-squid-m1-full',
        authorAgent: 'Archaeology Agent (Read-Only Reference Pass • 2026-10-22 Belize)',
        markdown: SQUID_FILE_1_MARKDOWN,
        createdAt: '2026-10-22T12:00:00.000Z',
      },
    ],
  },
  {
    id: SQUID_MEANING_2_ENTITY_ID,
    name: 'Squid Proxy (Termux Perimeter Gate / SS-Ω Auditor)',
    type: 'Tool',
    summary:
      '[READ-ONLY REFERENCE • Meaning 2] Squid, the caching reverse proxy in Termux (/data/data/... squid.conf), used as the Triumvirate\'s perimeter gate read by the SS-Ω Auditor (Gemini thread 137268ec763646c1, lines 969918–977918, ~2026-07-27, ACL work dated <= 2026-08-08). Caches FiiX-compressed results, routes Mod 42 residue lanes, defines the Kivy/buildozer squid_edge APK scaffold (org.adamic.squid), and enforces the SS-Omega Joule threshold via `squid -k reconfigure`. Sibling of Meaning 1 (turned into S.Q.U.I.D. in the same thread); unrelated to Meaning 3.',
    status: 'in progress',
    firstSeen: '2026-07-27',
    lastSeen: '2026-10-22',
    readOnly: true,
    verificationBadge: 'read-only reference',
    sourceFiles: [
      '2_squid_proxy_termux_gate.md',
      'SQUID/INDEX.md',
      'SQUID/index.json',
    ],
    sourceSnippetIds: SQUID_SNIPPETS.filter(
      (s) => s.sourceFile === '2_squid_proxy_termux_gate.md'
    ).map((s) => s.id),
    completionPct: 50,
    completionEvidence:
      'Read-only reference pass (2026-10-22 Belize): Inline squid.conf snippet, Mod 42 residue ACLs (<= 2026-08-08), FiiX cache layer, SS-Omega Joule threshold (`squid -k reconfigure`), and Kivy/buildozer `squid_edge` APK scaffold (`org.adamic.squid`) preserved from Gemini 137268ec763646c1.',
    components: [
      {
        id: 'comp-squid-m2-conf',
        name: 'Termux squid.conf & Mod 42 Residue ACLs (<= 2026-08-08)',
        description:
          'Inline reverse-proxy configuration in /data/data/... routing Mod 42 residue lanes and caching FiiX-compressed outputs.',
        status: 'in progress',
        firstSeen: '2026-07-27',
      },
      {
        id: 'comp-squid-m2-ss-omega',
        name: 'SS-Ω Auditor Log Gate & Joule Threshold Governor',
        description:
          'SS-Ω Auditor reads Squid perimeter logs and runs `squid -k reconfigure` when the SS-Omega Joule threshold is crossed.',
        status: 'in progress',
        firstSeen: '2026-07-27',
      },
      {
        id: 'comp-squid-m2-apk',
        name: 'Kivy / Buildozer squid_edge APK Scaffold (org.adamic.squid)',
        description:
          'Android APK wrapper (`org.adamic.squid`) scaffolding the mobile Termux Squid perimeter gate.',
        status: 'idea',
        firstSeen: '2026-07-27',
      },
    ],
    invariants: [
      {
        id: 'inv-squid-m2-joule-gate',
        name: 'SS-Omega Joule Threshold Perimeter Gate',
        rule: 'All inbound/outbound Triumvirate edge traffic passes through the Termux Squid proxy read by the SS-Ω Auditor; crossing the Joule threshold triggers `squid -k reconfigure`.',
        kind: 'rule',
      },
      {
        id: 'inv-squid-m2-fiix-cache',
        name: 'FiiX-Compressed Edge Caching',
        rule: 'Caches FiiX-compressed results across Mod 42 residue lanes at the Termux perimeter.',
        kind: 'principle',
      },
    ],
    versions: [
      {
        version: 'v1.0',
        date: '2026-07-27',
        summary:
          'Designed in Gemini 137268ec763646c1 (lines 969918–977918) with ACLs dated <= 2026-08-08 and Kivy/buildozer `squid_edge` APK scaffold (`org.adamic.squid`).',
        changes: [
          'Drafted inline Termux squid.conf with Mod 42 residue lanes and FiiX caching',
          'Defined SS-Ω Auditor perimeter log reader and `squid -k reconfigure` Joule threshold',
          'Drafted Kivy/buildozer `squid_edge` (`org.adamic.squid`) APK scaffold',
        ],
        sourceFile: '2_squid_proxy_termux_gate.md',
      },
      {
        version: 'v1.1',
        date: '2026-10-22',
        summary:
          'Cataloged by archaeology agent as Meaning 2 of the read-only SQUID reference cluster.',
        changes: [
          'Indexed 7 verbatim excerpts in sources/2_*.txt and index.json',
          'Linked to Meaning 1 (sibling evolution), Triumvirate, CLERIC Triad, FiiX, and Always-On queue',
        ],
        sourceFile: 'SQUID/INDEX.md',
      },
    ],
    notes: [
      {
        id: 'note-squid-m2-full',
        authorAgent: 'Archaeology Agent (Read-Only Reference Pass • 2026-10-22 Belize)',
        markdown: SQUID_FILE_2_MARKDOWN,
        createdAt: '2026-10-22T12:00:00.000Z',
      },
    ],
  },
  {
    id: SQUID_MEANING_3_ENTITY_ID,
    name: 'SQUID Magnetometry (PP-S-KA2 & Adamatics Simulation) [unverified physics claim]',
    type: 'Theory',
    summary:
      '[UNVERIFIED PHYSICS CLAIM • READ-ONLY REFERENCE • Meaning 3] Separate physics sense (Superconducting Quantum Interference Device) that only shares the name with Meanings 1 and 2. Covers: (a) Proposed experimental falsification test PP-S-KA2 ("Gauge Holonomy as Adamic Residual", persistent current shift ~10^-6; earliest 2026-02-28 20:36 Belize in Claude 8f7e282d-m12, also Claude e3b939fe, db62e3fb, Drive Thinkerator docx, Drive "The Other Document", and two Gemini pastes); and (b) Gemini 887c911a (2026-10-05) Python simulation `adamatics_squid_sim.py` (niobium dual-loop SQUID topology "acting as a FiiX sensory array"). Explicitly marked "unverified physics claim": no laboratory data or external collaborator thread exists on disk or in Drive.',
    status: 'paused',
    firstSeen: '2026-02-28',
    lastSeen: '2026-10-22',
    readOnly: true,
    verificationBadge: 'unverified physics claim',
    sourceFiles: [
      '3_squid_magnetometry.md',
      'SQUID/INDEX.md',
      'SQUID/index.json',
    ],
    sourceSnippetIds: SQUID_SNIPPETS.filter(
      (s) => s.sourceFile === '3_squid_magnetometry.md'
    ).map((s) => s.id),
    completionPct: 25,
    completionEvidence:
      'UNVERIFIED PHYSICS CLAIM (Read-only reference pass 2026-10-22 Belize): PP-S-KA2 table entries and `adamatics_squid_sim.py` cataloged across 9 sources; no lab dataset or external experimental verification exists.',
    components: [
      {
        id: 'comp-squid-m3-ppska2',
        name: 'PP-S-KA2 Test ("Gauge Holonomy as Adamic Residual") [unverified physics claim]',
        description:
          'Unverified physics claim: Proposed SQUID magnetometry falsification test predicting a persistent-current shift ~10^-6 (earliest 2026-02-28 20:36 Belize in Claude 8f7e282d-m12).',
        status: 'paused',
        firstSeen: '2026-02-28',
      },
      {
        id: 'comp-squid-m3-adamatics-sim',
        name: 'adamatics_squid_sim.py (Niobium Dual-Loop SQUID) [unverified physics claim]',
        description:
          'Unverified physics claim: Python simulation in Gemini 887c911a (2026-10-05) modeling a niobium dual-loop SQUID "acting as a FiiX sensory array".',
        status: 'paused',
        firstSeen: '2026-10-05',
      },
    ],
    invariants: [
      {
        id: 'inv-squid-m3-unverified-physics-claim',
        name: 'unverified physics claim',
        rule: 'Explicitly marked "unverified physics claim": PP-S-KA2 (~10^-6 persistent current shift) and `adamatics_squid_sim.py` have no laboratory data or external experimental verification on disk or in Drive, and are unrelated to S.Q.U.I.D. (Meaning 1) and the Termux Squid proxy (Meaning 2).',
        kind: 'rule',
      },
    ],
    versions: [
      {
        version: 'v1.0',
        date: '2026-02-28',
        summary:
          '[unverified physics claim] Earliest appearance of PP-S-KA2 SQUID magnetometry test ("Gauge Holonomy as Adamic Residual", ~10^-6 shift) in Claude 8f7e282d-m12 (2026-02-28 20:36 Belize).',
        changes: [
          'Proposed PP-S-KA2 persistent current shift (~10^-6) in Claude 8f7e282d-m12, e3b939fe, db62e3fb, Drive Thinkerator.docx, and "The Other Document"',
        ],
        sourceFile: '3_squid_magnetometry.md',
      },
      {
        version: 'v1.1',
        date: '2026-10-05',
        summary:
          '[unverified physics claim] Gemini 887c911a authored `adamatics_squid_sim.py` (niobium dual-loop SQUID "acting as a FiiX sensory array").',
        changes: [
          'Added `adamatics_squid_sim.py` simulation linking SQUID magnetometry metaphorically to FiiX sensory array',
        ],
        sourceFile: '3_squid_magnetometry.md',
      },
      {
        version: 'v1.2',
        date: '2026-10-22',
        summary:
          '[unverified physics claim] Cataloged by archaeology agent as Meaning 3 (separate physics sense that only shares the name; marked "unverified physics claim").',
        changes: [
          'Indexed 9 verbatim excerpts in sources/3_*.txt and index.json',
          'Marked "unverified physics claim" and kept strictly separate from Meanings 1 and 2',
        ],
        sourceFile: 'SQUID/INDEX.md',
      },
    ],
    notes: [
      {
        id: 'note-squid-m3-full',
        authorAgent: 'Archaeology Agent (Read-Only Reference Pass • 2026-10-22 Belize)',
        markdown: SQUID_FILE_3_MARKDOWN,
        createdAt: '2026-10-22T12:00:00.000Z',
      },
    ],
  },
];

const normalizeLookup = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Ensures the 4 link-target entities (Triumvirate, CLERIC Triad, FiiX, Always-On queue)
 * exist in `entities` (or resolves their existing IDs if already present under that name)
 * so that the Knowledge Graph edges from the 3 SQUID entity nodes always connect to live nodes.
 */
function ensureSquidLinkTargets(entities: BrainEntity[]): {
  nextEntities: BrainEntity[];
  triumvirateId: string;
  clericTriadId: string;
  fiixId: string;
  alwaysOnQueueId: string;
} {
  const next = [...entities];

  const findOrCreateTarget = (
    preferredId: string,
    matchKeywords: string[],
    fallbackEntity: BrainEntity
  ): string => {
    const byId = next.find((e) => e.id === preferredId);
    if (byId) return byId.id;

    const byName = next.find((e) => {
      const norm = normalizeLookup(e.name);
      return matchKeywords.some((kw) => norm === kw || norm.includes(kw));
    });
    if (byName) return byName.id;

    next.push(fallbackEntity);
    return fallbackEntity.id;
  };

  const triumvirateId = findOrCreateTarget(
    LINK_TARGET_TRIUMVIRATE_ID,
    ['triumvirate', 'adamic triumvirate'],
    {
      id: LINK_TARGET_TRIUMVIRATE_ID,
      name: 'Triumvirate',
      type: 'Framework',
      summary:
        'Three-organ / three-model peer coordination architecture (Gemini, Claude, DeepSeek; Proposer, Checker, Verifier) synchronized via S.Q.U.I.D. indexing and gated at the Termux perimeter by Squid proxy.',
      status: 'in progress',
      firstSeen: '2026-07-27',
      lastSeen: '2026-10-22',
      readOnly: true,
      verificationBadge: 'reference target',
      sourceFiles: ['1_spatial_query_unified_indexing_directory.md', '2_squid_proxy_termux_gate.md'],
      sourceSnippetIds: [],
      components: [],
      invariants: [
        {
          id: 'inv-triumvirate-three-organs',
          name: 'Three-Organ Mutual Check',
          rule: 'Proposer, Checker, and Verifier organs check each other across Gemini, Claude, and DeepSeek.',
          kind: 'principle',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: '2026-07-27',
          summary: 'Referenced by S.Q.U.I.D. agent-sync index and Termux Squid perimeter gate.',
          changes: ['Linked to S.Q.U.I.D. (Meaning 1) and Squid Proxy Termux Gate (Meaning 2)'],
          sourceFile: 'SQUID/INDEX.md',
        },
      ],
    }
  );

  const clericTriadId = findOrCreateTarget(
    LINK_TARGET_CLERIC_TRIAD_ID,
    ['cleric triad', 'cleric'],
    {
      id: LINK_TARGET_CLERIC_TRIAD_ID,
      name: 'CLERIC Triad',
      type: 'Framework',
      summary:
        'First composite holon (CLERIC Analyst, CLERIC Builder, CLERIC Auditor / SS-Ω Auditor) governing invariant verification, perimeter log auditing, and cross-section checks.',
      status: 'in progress',
      firstSeen: '2026-07-27',
      lastSeen: '2026-10-22',
      readOnly: true,
      verificationBadge: 'reference target',
      sourceFiles: ['1_spatial_query_unified_indexing_directory.md', '2_squid_proxy_termux_gate.md'],
      sourceSnippetIds: [],
      components: [],
      invariants: [
        {
          id: 'inv-cleric-cross-section-audit',
          name: 'Cross-Section Audit & SS-Ω Gate',
          rule: 'Audits sibling holon outputs and reads Termux Squid perimeter logs via the SS-Ω Auditor.',
          kind: 'rule',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: '2026-07-27',
          summary: 'Linked to S.Q.U.I.D. wake buckets and Termux Squid SS-Ω Auditor gate.',
          changes: ['Connected to Meaning 1 (S.Q.U.I.D.) and Meaning 2 (Squid Proxy Termux Gate)'],
          sourceFile: 'SQUID/INDEX.md',
        },
      ],
    }
  );

  const fiixId = findOrCreateTarget(
    LINK_TARGET_FIIX_ID,
    ['fiix', 'fiix engine', 'fiix product'],
    {
      id: LINK_TARGET_FIIX_ID,
      name: 'FiiX',
      type: 'Product',
      summary:
        'Core FiiX compression, diagnostics, and telemetry system whose compressed payloads are cached by the Termux Squid proxy (Meaning 2) and referenced metaphorically as a sensory array in `adamatics_squid_sim.py` (Meaning 3).',
      status: 'in progress',
      firstSeen: '2026-07-27',
      lastSeen: '2026-10-22',
      readOnly: true,
      verificationBadge: 'reference target',
      sourceFiles: ['2_squid_proxy_termux_gate.md', '3_squid_magnetometry.md'],
      sourceSnippetIds: [],
      components: [],
      invariants: [
        {
          id: 'inv-fiix-compression-fidelity',
          name: 'FiiX Compression & Telemetry Fidelity',
          rule: 'Preserves invariant signal fidelity across FiiX-compressed edge payloads.',
          kind: 'principle',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: '2026-07-27',
          summary: 'Linked to Squid Proxy FiiX cache layer (Meaning 2) and Adamatics SQUID simulation (Meaning 3).',
          changes: ['Connected to Meaning 2 and Meaning 3'],
          sourceFile: 'SQUID/INDEX.md',
        },
      ],
    }
  );

  const alwaysOnQueueId = findOrCreateTarget(
    LINK_TARGET_ALWAYS_ON_QUEUE_ID,
    ['always on queue', 'always-on queue', 'work queue'],
    {
      id: LINK_TARGET_ALWAYS_ON_QUEUE_ID,
      name: 'Always-On queue',
      type: 'Tool',
      summary:
        'Continuous work queue and Termux edge dispatch bus where S.Q.U.I.D. vector buckets wake holon leads on state change and Squid proxy gates perimeter traffic.',
      status: 'in progress',
      firstSeen: '2026-07-27',
      lastSeen: '2026-10-22',
      readOnly: true,
      verificationBadge: 'reference target',
      sourceFiles: ['1_spatial_query_unified_indexing_directory.md', '2_squid_proxy_termux_gate.md'],
      sourceSnippetIds: [],
      components: [],
      invariants: [
        {
          id: 'inv-always-on-wake-index',
          name: 'Zero-Polling Lead Wakeup',
          rule: 'One S.Q.U.I.D. bucket per holon wakes its rotating lead on state change.',
          kind: 'rule',
        },
      ],
      versions: [
        {
          version: 'v1.0',
          date: '2026-07-27',
          summary: 'Linked to S.Q.U.I.D. wake-index (Meaning 1) and Termux Squid perimeter gate (Meaning 2).',
          changes: ['Connected to Meaning 1 and Meaning 2'],
          sourceFile: 'SQUID/INDEX.md',
        },
      ],
    }
  );

  return {
    nextEntities: next,
    triumvirateId,
    clericTriadId,
    fiixId,
    alwaysOnQueueId,
  };
}

/**
 * Idempotently injects the read-only SQUID reference cluster into:
 * 1. Source Clusters (`archive.categories`, `archive.globalInventory`, `archive.sourceDocuments`)
 * 2. Knowledge Graph (`archive.entities` — 3 SQUID meaning nodes + target nodes, and `archive.connections` — sibling links between 1 & 2, links to Triumvirate, CLERIC Triad, FiiX, Always-On queue, and keeping Meaning 3 strictly separate from 1 & 2)
 * 3. Work Queue (`archive.workItems` — 1 unclaimed S1 item owned by the Workers holon: "SQUID wake-index: one S.Q.U.I.D. bucket per holon; a state change wakes its lead.")
 * 4. History Drawer (`archive.holonHistory` — logs the addition of the SQUID reference cluster & work item)
 */
export function ensureSquidReferenceClusterSeeded(archive: Archive): Archive {
  // 1. Source Documents
  const existingDocs = archive.sourceDocuments || [];
  const docMap = new Map<string, SourceDocument>();
  existingDocs.forEach((d) => docMap.set(d.name, d));
  for (const squidDoc of SQUID_SOURCE_DOCUMENTS) {
    if (!docMap.has(squidDoc.name)) {
      docMap.set(squidDoc.name, squidDoc);
    }
  }
  const sourceDocuments = Array.from(docMap.values());

  // 2. Global Inventory Snippets (22 indexed excerpts)
  const existingSnippets = archive.globalInventory || [];
  const snippetIds = new Set(existingSnippets.map((s) => s.id));
  const missingSnippets = SQUID_SNIPPETS.filter((s) => !snippetIds.has(s.id));
  const globalInventory = [...existingSnippets, ...missingSnippets];

  // 3. Source Clusters (`categories`) — add read-only "SQUID" cluster if not present, or ensure its read-only items are intact
  const existingCategories = archive.categories || [];
  const hasSquidCategory = existingCategories.some(
    (c) =>
      c.id === SQUID_CLUSTER_CATEGORY_ID ||
      c.title.trim().toUpperCase() === 'SQUID'
  );
  const categories: Category[] = hasSquidCategory
    ? existingCategories.map((c) =>
        c.id === SQUID_CLUSTER_CATEGORY_ID ||
        c.title.trim().toUpperCase() === 'SQUID'
          ? {
              ...SQUID_CATEGORY,
              id: c.id,
            }
          : c
      )
    : [SQUID_CATEGORY, ...existingCategories];

  // 4. Entities (3 SQUID meaning nodes + ensure link targets exist)
  let entities = [...(archive.entities || [])];
  for (const squidEnt of SQUID_ENTITIES) {
    const idx = entities.findIndex((e) => e.id === squidEnt.id);
    if (idx === -1) {
      entities.push({
        ...squidEnt,
        components: [...squidEnt.components],
        invariants: [...squidEnt.invariants],
        versions: [...squidEnt.versions],
        notes: [...(squidEnt.notes || [])],
      });
    } else {
      // Preserve read-only reference integrity while keeping any additional non-conflicting notes
      const current = entities[idx];
      const existingNoteIds = new Set((current.notes || []).map((n) => n.id));
      const baseNotes = (squidEnt.notes || []).filter(
        (n) => !existingNoteIds.has(n.id)
      );
      entities[idx] = {
        ...current,
        name: squidEnt.name,
        type: squidEnt.type,
        summary: squidEnt.summary,
        readOnly: true,
        verificationBadge: squidEnt.verificationBadge,
        sourceFiles: Array.from(
          new Set([...squidEnt.sourceFiles, ...(current.sourceFiles || [])])
        ),
        sourceSnippetIds: Array.from(
          new Set([
            ...squidEnt.sourceSnippetIds,
            ...(current.sourceSnippetIds || []),
          ])
        ),
        invariants:
          current.invariants && current.invariants.length > 0
            ? current.invariants
            : [...squidEnt.invariants],
        components:
          current.components && current.components.length > 0
            ? current.components
            : [...squidEnt.components],
        notes: [...(current.notes || []), ...baseNotes],
      };
    }
  }

  const {
    nextEntities,
    triumvirateId,
    clericTriadId,
    fiixId,
    alwaysOnQueueId,
  } = ensureSquidLinkTargets(entities);
  entities = nextEntities;

  // 5. Connections in the Knowledge Graph
  // - Meaning 1 & Meaning 2 are siblings (2 turned into 1 in Gemini 137268ec763646c1)
  // - Meaning 3 is unrelated to 1 & 2 (only shares the name; marked "unverified physics claim")
  // - Linked to Triumvirate, CLERIC Triad, FiiX, and the Always-On queue as noted in the source material
  const requiredConnections: EntityConnection[] = [
    {
      id: 'conn-squid-m2-to-m1-evolved',
      sourceId: SQUID_MEANING_2_ENTITY_ID,
      targetId: SQUID_MEANING_1_ENTITY_ID,
      relationType: 'evolved into',
      description:
        'Sibling meaning: inside Gemini thread 137268ec763646c1 (line 977292), "We expand the Squid proxy concept into S.Q.U.I.D. (Spatial Query and Unified Indexing Directory)".',
    },
    {
      id: 'conn-squid-m1-builds-on-m2',
      sourceId: SQUID_MEANING_1_ENTITY_ID,
      targetId: SQUID_MEANING_2_ENTITY_ID,
      relationType: 'builds on',
      description:
        'Sibling meaning: S.Q.U.I.D. (Meaning 1) turned from the Termux Squid reverse proxy (Meaning 2) in the same ~2026-07-27 Gemini session, then redirected back to building the S.Q.U.I.D. APK.',
    },
    // Meaning 1 links -> Triumvirate, CLERIC Triad, Always-On queue
    {
      id: 'conn-squid-m1-triumvirate',
      sourceId: SQUID_MEANING_1_ENTITY_ID,
      targetId: triumvirateId,
      relationType: 'part of',
      description:
        'S.Q.U.I.D. is the user\'s agent-sync index for the Triumvirate ("The S.Q.U.I.D. Indexing Protocol", Gemini 137268ec763646c1 lines 977285–977541).',
    },
    {
      id: 'conn-squid-m1-cleric',
      sourceId: SQUID_MEANING_1_ENTITY_ID,
      targetId: clericTriadId,
      relationType: 'uses',
      description:
        'Event-driven vector buckets (S_trigger = sum(V_nemotron · P_...)) wake CLERIC Triad / holon leads on state change without polling.',
    },
    {
      id: 'conn-squid-m1-always-on',
      sourceId: SQUID_MEANING_1_ENTITY_ID,
      targetId: alwaysOnQueueId,
      relationType: 'uses',
      description:
        'Wake-index for the Always-On queue: one S.Q.U.I.D. bucket per holon; a state change wakes its lead.',
    },
    // Meaning 2 links -> Triumvirate, CLERIC Triad, FiiX, Always-On queue
    {
      id: 'conn-squid-m2-triumvirate',
      sourceId: SQUID_MEANING_2_ENTITY_ID,
      targetId: triumvirateId,
      relationType: 'part of',
      description:
        'Caching reverse proxy in Termux (/data/data/... squid.conf) serving as the Triumvirate\'s perimeter gate.',
    },
    {
      id: 'conn-squid-m2-cleric',
      sourceId: SQUID_MEANING_2_ENTITY_ID,
      targetId: clericTriadId,
      relationType: 'uses',
      description:
        'Read by the SS-Ω Auditor (CLERIC Triad); triggers `squid -k reconfigure` at the SS-Omega Joule threshold.',
    },
    {
      id: 'conn-squid-m2-fiix',
      sourceId: SQUID_MEANING_2_ENTITY_ID,
      targetId: fiixId,
      relationType: 'uses',
      description:
        'Caches FiiX-compressed results at the Termux perimeter gate and routes Mod 42 residue lanes.',
    },
    {
      id: 'conn-squid-m2-always-on',
      sourceId: SQUID_MEANING_2_ENTITY_ID,
      targetId: alwaysOnQueueId,
      relationType: 'part of',
      description:
        'Always-On Termux perimeter gate daemon (`org.adamic.squid` / `squid_edge` APK scaffold).',
    },
    // Meaning 3 link -> FiiX only (unrelated to Meanings 1 and 2!)
    {
      id: 'conn-squid-m3-fiix',
      sourceId: SQUID_MEANING_3_ENTITY_ID,
      targetId: fiixId,
      relationType: 'uses',
      description:
        '[unverified physics claim] Gemini 887c911a (2026-10-05) `adamatics_squid_sim.py` models a niobium dual-loop SQUID "acting as a FiiX sensory array" alongside the PP-S-KA2 (~10^-6 persistent current shift) test. Unrelated to Meanings 1 & 2.',
    },
  ];

  // Filter out any accidental edges between Meaning 3 and Meanings 1/2 so Meaning 3 remains strictly unrelated to 1 & 2
  const cleanedExistingConnections = (archive.connections || []).filter((c) => {
    const involvesM3 =
      c.sourceId === SQUID_MEANING_3_ENTITY_ID ||
      c.targetId === SQUID_MEANING_3_ENTITY_ID;
    const involvesM1OrM2 =
      c.sourceId === SQUID_MEANING_1_ENTITY_ID ||
      c.targetId === SQUID_MEANING_1_ENTITY_ID ||
      c.sourceId === SQUID_MEANING_2_ENTITY_ID ||
      c.targetId === SQUID_MEANING_2_ENTITY_ID;
    return !(involvesM3 && involvesM1OrM2);
  });

  const connById = new Map<string, EntityConnection>();
  cleanedExistingConnections.forEach((c) => connById.set(c.id, c));
  for (const rc of requiredConnections) {
    connById.set(rc.id, rc);
  }
  const connections = Array.from(connById.values());

  return {
    ...archive,
    categories,
    globalInventory,
    sourceDocuments,
    entities,
    connections,
  };
}

/**
 * Builds the unclaimed Tier S1 Workers holon Work Queue item:
 * "SQUID wake-index: one S.Q.U.I.D. bucket per holon; a state change wakes its lead."
 */
export function buildSquidWakeIndexWorkItem(existing?: WorkItem): WorkItem {
  const nowIso = new Date().toISOString();
  // Money score: 40*0.88 + 25*0.84 + 20*(1/3) + 15*0.92 = 35.2 + 21.0 + 6.67 + 13.8 = 76.7
  // Priority: 0.35*76.7 + 0.30*45 + 0.20*92 + 0.15*96 = 26.85 + 13.5 + 18.4 + 14.4 = 73.2
  return {
    id: SQUID_WAKE_INDEX_WORK_ID,
    title:
      'SQUID wake-index: one S.Q.U.I.D. bucket per holon; a state change wakes its lead.',
    entityId: SQUID_MEANING_1_ENTITY_ID,
    entityName:
      'S.Q.U.I.D. (Spatial Query and Unified Indexing Directory)',
    nextAction:
      'Provision one event-driven S.Q.U.I.D. vector bucket per holon (S_trigger = sum(V_nemotron · P_...)) owned by the Workers holon at tier S1 so a state change wakes that holon\'s current rotating lead without polling.',
    completionPct: existing?.completionPct ?? 45,
    marketFit: existing?.marketFit ?? 0.88,
    readiness: existing?.readiness ?? 0.84,
    effort: existing?.effort ?? 3,
    leverage: existing?.leverage ?? 0.92,
    recency: existing?.recency ?? 96,
    moneyScore: existing?.moneyScore ?? 76.7,
    priority: existing?.priority ?? 73.2,
    suggestedAgent: existing?.suggestedAgent || 'Workers',
    holonId: 'holon-workers',
    parentHolonId: 'holon-workers',
    severityTier: 'S1',
    blocked: existing?.blocked ?? false,
    blockedReason: existing?.blockedReason,
    status: existing?.status || 'Ready',
    taskState: existing?.taskState || 'PENDING',
    claimedByAgentId: existing?.claimedByAgentId ?? null,
    claimedByAgentName: existing?.claimedByAgentName ?? null,
    claimedAt: existing?.claimedAt ?? null,
    claimExpiresAt: existing?.claimExpiresAt ?? null,
    updatedAt: existing?.updatedAt || nowIso,
    customSuccessConditions: existing?.customSuccessConditions || [
      'Define one S.Q.U.I.D. vector bucket per active holon (Root, CLERIC Triad, Retrieval, Workers)',
      'Bind S_trigger = sum(V_nemotron · P_...) state-change threshold to wake the holon\'s current rotating lead',
    ],
  };
}

/**
 * Ensures the History Drawer (`holonHistory`) logs the addition of the read-only SQUID reference cluster
 * and the unclaimed S1 Workers `SQUID wake-index` work item.
 */
export function ensureSquidLoggedInHolonHistory(
  history: HolonTreeSnapshot[],
  nodes: HolonNode[]
): HolonTreeSnapshot[] {
  if (
    history.some(
      (s) =>
        s.id === SQUID_HISTORY_SNAPSHOT_ID ||
        s.reason.includes('Added read-only reference cluster "SQUID"')
    )
  ) {
    return history;
  }

  const nextNumber =
    history.reduce((max, s) => Math.max(max, s.snapshotNumber || 0), 0) + 1;

  const squidSnapshot: HolonTreeSnapshot = {
    snapshotNumber: nextNumber,
    id: SQUID_HISTORY_SNAPSHOT_ID,
    timestamp: new Date().toISOString(),
    actor: 'Archaeology Agent (Read-Only Reference Pass)',
    actionType: 'SEED',
    reason:
      'Added read-only reference cluster "SQUID" to A.D.A.M.S BRAIN (Knowledge Graph, Source Clusters, and search_brain/read_entity): 3 entity nodes (1: S.Q.U.I.D. Spatial Query and Unified Indexing Directory, 2: Squid Proxy Termux Perimeter Gate / SS-Ω Auditor, 3: SQUID Magnetometry marked "unverified physics claim"), linked to Triumvirate, CLERIC Triad, FiiX & Always-On queue; added unclaimed S1 Workers Work Queue item "SQUID wake-index: one S.Q.U.I.D. bucket per holon; a state change wakes its lead."',
    nodes: JSON.parse(JSON.stringify(nodes)),
  };

  return [squidSnapshot, ...history];
}
