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
- 2026-12-05 · Maker chose build: Add the genuine, credited sample controls required by D13: fill the actual inputs with known-good media and use the visitor's real controls and processing. A ba — why: The repeated batch acceptance failure is a test precondition mismatch, not a broken allowance route: the engineer measured 401 for anonymous QA and two valid, separately named WAVs with a real isolated Creator session. The full-size batch f (from run_8c748b0b-df7-infra-qa)
- 2026-12-02 · Maker chose build: In the free-first build, remove purchase controls at their rendering source, including data-shipsite-checkout, handlers and alternate purchase links. Check ever — why: The explicit release gate identifies a checkout marker in generated UI, not a pricing or account requirement for free use. The engineers’ evidence of working buttons and real dev-worker downloads warrants checking the sample resolver rather (from run_952d77bc-616)
- 2026-12-02 · 免费首发时，单片提取无需登录；Creator 仅在价格页标为即将推出，不提供购买入口。 — why: 在登录和支付接通之前，访客能真正完成的是本机提取、试听和同名下载。 (from run_952d77bc-616)

## Open issues
- 2026-12-05 · QA keeps finding: route-1:jtbd-e2e-failed:extract,batch:batch:sample:verified-creator-pair:acceptance_failed:batch:verified-creator-pair: "[data-tool-id=batch]" data-state="error" — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_8c748b0b-df7-infra-qa)

## Lessons
- 2026-12-02 · 提取成功用例必须使用有音轨的视频，并核对下载文件本身。 — why: 默认视频无音轨，只适合验证错误恢复；完成提示不能证明音频可用。 (from run_d561afde-894-design)
