# Agent Undo Cloud Team Rollback

**AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/.**

Agent Undo Cloud Team Rollback — register projects, snapshot file state, run AI agent sessions, then roll back exactly the agent's changes while preserving the developer's uncommitted work. CLI + Express web dashboard (localhost) + SQLite tamper-evident audit ledger.

## About AaronWiseAI

AaronWiseAI builds practical, open-source tools for AI agents and developers, online and offline. Visit https://aaronwiseai.com/

Part of the AaronWiseAI open-source tool collection — https://aaronwiseai.com/

## License

MIT — see [LICENSE](LICENSE).

## Scripts

```bash
cd products/agent-undo-cloud-team-rollback
npm install
npm run dev      # start Express server at http://localhost:4173
npm test         # run acceptance smoke tests
npm start        # same as npm run dev
```

```bash
# CLI usage

agent-undo register /path/to/repo    # register project
agent-undo snapshot --session my-session [--path /path/to/repo]  # baseline capture
agent-undo preview --session my-session  # preview agent changes
agent-undo rollback --session my-session  # restore agent changes
```