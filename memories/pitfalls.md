- 2026-04-02: AgentX loop and local issue scripts require `pwsh`; on this Linux workspace they fail until PowerShell is installed, so validation must fall back to npm build/test commands.

# Starter Pitfalls

- Do not assume documentation matches runtime behavior; verify the live code path first.
- Do not treat passing tests alone as proof after broad edits; inspect the changed surface directly.
- Do not overwrite existing memory files during bootstrap; seed only files that are still missing.
- Do not store speculative lessons as memory; keep only confirmed patterns and failures.