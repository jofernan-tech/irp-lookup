# irp-lookup

Minimal setup for validating Google Sheets access using a service account.

## Required environment variables

- `IRPSource`: Spreadsheet ID from the Google Sheet URL.
- `SERVICE_ACCOUNT_JSON_BASE64`: Base64-encoded full service account JSON.

Use `.env.example` as the template.

## Security defaults

- `.env` is ignored by git in `.gitignore`.
- Keep keys out of source control.

## Verify access

1. Install dependencies:

	npm install

2. Run the access check:

	npm run check:sheet

On success, you will see:

- `Sheets access OK`
- Spreadsheet title
- Tab count and tab names

On failure, the script prints clear diagnostics for:

- Missing env vars
- Invalid base64 / malformed JSON
- Missing `client_email` or `private_key`
- Permission/API issues (for example, sheet not shared with service account)