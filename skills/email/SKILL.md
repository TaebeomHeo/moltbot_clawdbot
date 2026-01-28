---
name: email
description: Manage emails using custom Node.js script (POP3/SMTP).
metadata:
  moltbot:
    emoji: 📧
    requires:
      bins: ['node']
---

# Email Skill

Allows the agent to list, read, and manage emails using a custom Node.js script interacting with POP3/SMTP.

## List Emails

List recent emails (Top 5).
Returns: ID, Date, Subject, Sender.

```bash
node ww_custom/email-client.js list
```

## Read Email

Read the content of an email by its ID.

```bash
node ww_custom/email-client.js read <ID>
```

## Send Email

Send an email.

```bash
node ww_custom/email-client.js send --to "recipient@example.com" --subject "Subject" --body "Message body..."
```
