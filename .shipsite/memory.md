# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-06 · Maker chose build: Fix the single result handoff: after extraction, expose one visible, enabled, keyboard-operable button named exactly “Download audio” inside the extract result, — why: The deployed ver_8961e89b-ce9 client renders the single result download as an anchor, while the primary button remains Extract audio. The same QA output tail reports valid 51.9 s M4A downloads under the batch-style label “Download audio (M4 (from run_8961e89b-ce9-infra-qa)
- 2026-12-05 · Maker chose build: Ship the actual home-route build with real, appropriately licensed, credited examples (D13) inside each tool, marked data-shipsite-example and data-shipsite-exa — why: The preview declares ver_794a3d37-e1e and a fresh DOM inspection found zero example controls in either instrument. The watcher says the last patch was not resumed as a build; the latest tester did not rerun the visitor paths. That does not (from run_05f119a7-1e8)
- 2026-12-05 · Maker chose build: Repair verified defects on the deployed home route. Add genuine, credited, compatible media example controls inside each tool that populate the real picker/queu — why: D01/D02/D13/D14 and T2/T7 were planned correctly. The live DOM confirms both genuine example controls are absent, so another unchanged QA run alone cannot close this. The single-video locator timeouts are not proof of a broken encoder or a (from run_794a3d37-e1e-infra-qa)
- 2026-12-05 · Maker chose build: Add the genuine, credited sample controls required by D13: fill the actual inputs with known-good media and use the visitor's real controls and processing. A ba — why: The repeated batch acceptance failure is a test precondition mismatch, not a broken allowance route: the engineer measured 401 for anonymous QA and two valid, separately named WAVs with a real isolated Creator session. The full-size batch f (from run_8c748b0b-df7-infra-qa)
- 2026-12-02 · Maker chose build: In the free-first build, remove purchase controls at their rendering source, including data-shipsite-checkout, handlers and alternate purchase links. Check ever — why: The explicit release gate identifies a checkout marker in generated UI, not a pricing or account requirement for free use. The engineers’ evidence of working buttons and real dev-worker downloads warrants checking the sample resolver rather (from run_952d77bc-616)
- 2026-12-02 · 免费首发时，单片提取无需登录；Creator 仅在价格页标为即将推出，不提供购买入口。 — why: 在登录和支付接通之前，访客能真正完成的是本机提取、试听和同名下载。 (from run_952d77bc-616)

## Open issues
- 2026-12-06 · QA keeps finding: real-use-download:extract:mp3: with "MP3" chosen, "Download audio": it could not be pressed: locator.click: Timeout 10000ms exceeded., in Chromium — why: it blocked 5 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 7×] (from run_8961e89b-ce9-infra-qa)
- 2026-12-06 · QA keeps finding: real-use-download:batch:wav: with "WAV" chosen, "Export a batch": pressing it saved no file within 120 s, in Chromium — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_c464325f-38d-infra-qa)
- 2026-12-05 · QA keeps finding: route-1:jtbd-e2e-failed:extract,batch:batch:sample:verified-creator-pair:acceptance_failed:batch:verified-creator-pair: "[data-tool-id=batch]" data-state="error" — why: it blocked 5 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 5×] (from run_112a6f78-3ca)
- 2026-12-05 · QA keeps finding: real-use-run:batch: the tool showed its error state 0.6 s after the start with 2 x sintel-trailer-1080p.mp4 (14.6 MB, 52.2 s), in Chromium — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 4×] (from run_112a6f78-3ca)
- 2026-12-05 · QA keeps finding: real-use-control:batch:output-formatmp3wavm4a: the tool showed its error state after the change (the page answered 0 s after the change), in Chromium — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 4×] (from run_112a6f78-3ca)

## Lessons
- 2026-12-05 · 批量导出验收要先建立并确认隔离的 Creator 会话，另测匿名访问确实被拒绝；不能为通过验收放开订阅限制。 — why: 同一预览里，匿名请求返回 401；装载 Creator 测试会话后，同一个短样例下载了两个以原文件命名的有效 WAV。短样例不代表大文件已通过。 (from run_112a6f78-3ca)
- 2026-12-02 · 提取成功用例必须使用有音轨的视频，并核对下载文件本身。 — why: 默认视频无音轨，只适合验证错误恢复；完成提示不能证明音频可用。 (from run_d561afde-894-design)
