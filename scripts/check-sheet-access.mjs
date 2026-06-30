import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { google } from 'googleapis';

function parseDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf8');
  const vars = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    vars[key] = value;
  }

  return vars;
}

function isLikelyBase64(value) {
  return /^[A-Za-z0-9+/=\s]+$/.test(value) && value.length > 100;
}

async function main() {
  const cwd = process.cwd();
  const envPath = path.join(cwd, '.env');
  const fileEnv = parseDotEnv(envPath);

  const IRPSource = process.env.IRPSource || fileEnv.IRPSource;
  const SERVICE_ACCOUNT_JSON_BASE64 =
    process.env.SERVICE_ACCOUNT_JSON_BASE64 || fileEnv.SERVICE_ACCOUNT_JSON_BASE64;

  const missing = [];
  if (!IRPSource) missing.push('IRPSource');
  if (!SERVICE_ACCOUNT_JSON_BASE64) missing.push('SERVICE_ACCOUNT_JSON_BASE64');

  if (missing.length > 0) {
    console.error('Missing required environment variables:', missing.join(', '));
    process.exitCode = 1;
    return;
  }

  if (!/^[a-zA-Z0-9-_]{20,}$/.test(IRPSource)) {
    console.error('IRPSource does not look like a valid spreadsheet ID.');
    process.exitCode = 1;
    return;
  }

  if (!isLikelyBase64(SERVICE_ACCOUNT_JSON_BASE64)) {
    console.error('SERVICE_ACCOUNT_JSON_BASE64 does not look like base64 content.');
    process.exitCode = 1;
    return;
  }

  let credentials;
  try {
    credentials = JSON.parse(
      Buffer.from(SERVICE_ACCOUNT_JSON_BASE64, 'base64').toString('utf8')
    );
  } catch {
    console.error('Failed to decode or parse SERVICE_ACCOUNT_JSON_BASE64 JSON.');
    process.exitCode = 1;
    return;
  }

  const requiredCredFields = ['client_email', 'private_key'];
  const missingCredFields = requiredCredFields.filter((f) => !credentials[f]);
  if (missingCredFields.length > 0) {
    console.error(
      'Decoded service account JSON is missing required fields:',
      missingCredFields.join(', ')
    );
    process.exitCode = 1;
    return;
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
  });

  const sheets = google.sheets({ version: 'v4', auth });

  try {
    const meta = await sheets.spreadsheets.get({ spreadsheetId: IRPSource });
    const title = meta.data.properties?.title || '(no title)';
    const tabs = (meta.data.sheets || []).map((s) => s.properties?.title).filter(Boolean);

    console.log('Sheets access OK');
    console.log('Spreadsheet title:', title);
    console.log('Tab count:', tabs.length);
    console.log('Tabs:', tabs.join(', ') || '(none)');

    const firstTab = tabs[0];
    if (!firstTab) {
      console.log('No tabs found, nothing to read.');
      return;
    }

    const valuesResp = await sheets.spreadsheets.values.get({
      spreadsheetId: IRPSource,
      range: `${firstTab}!A:Z`
    });

    const rows = valuesResp.data.values || [];
    console.log('Row count in first tab:', rows.length);

    if (rows.length === 0) {
      console.log('First tab has no data rows.');
      return;
    }

    // Print rows as TSV so values are easy to copy and review.
    console.log('Data from first tab:', firstTab);
    for (const row of rows) {
      console.log(row.join('\t'));
    }
  } catch (error) {
    const message = error?.response?.data?.error?.message || error?.message || String(error);
    console.error('Sheets API request failed:', message);
    console.error(
      'Ensure the sheet is shared with the service account email and Sheets API is enabled.'
    );
    process.exitCode = 1;
  }
}

main();
