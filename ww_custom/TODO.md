# Future Tasks: Email Automation & Intelligence

## 1. Environment Setup

- [ ] **Slack Integration**:
  - [ ] Create Slack App & Bot User.
  - [ ] Obtain Bot User OAuth Token (`xoxb-...`).
  - [ ] Invite Bot to target channel.
  - [ ] Create `config/channels.slack` (or `ww_custom/slack-config.json`).
- [ ] **AI Integration**:
  - [ ] Decide on AI Provider (OpenAI API vs Local Ollama).
  - [ ] Obtain API Keys if using OpenAI.
  - [ ] Verify local model availability if using Ollama.

## 2. Development

- [ ] **Email Classifier (`email-classifier.js`)**:
  - [ ] Implement logic to fetch unread emails.
  - [ ] Prompt AI to classify email (Action Required / FYI / Spam) and summarize.
  - [ ] Extract key action items if applicable.
- [ ] **Slack Notifier**:
  - [ ] Send formatted summary to Slack channel.
  - [ ] Add interactive buttons (e.g., "Reply via Bot").

## 3. Automation

- [ ] **Recurring Schedule**:
  - [ ] Setup Cron job (via `croner` or system cron) to run the check every X minutes.
  - [ ] Ensure state tracking (don't alert on same email twice).
