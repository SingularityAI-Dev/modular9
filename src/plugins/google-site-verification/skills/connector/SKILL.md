# Google Site Verification Connector

Native integration with Google's Site Verification API for programmatic site ownership verification. Essential for automated client onboarding — proves ownership without manual meta-tag insertion.

## Actions
- **get_token**: Get the verification token (meta tag, DNS record, or file) needed to prove site ownership
- **verify_site**: Submit verification after the token has been placed on the site
- **list_verified**: List all sites verified under the authenticated account

## Authentication
Requires a Google Service Account JSON key or OAuth token with the Site Verification API enabled.
