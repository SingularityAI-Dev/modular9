# Google Safe Browsing Connector

Native integration with Google's Safe Browsing API v4 for URL threat detection. Acts as an early warning system — if a site gets flagged for malware or phishing, its search rankings plummet.

## Actions
- **check_url**: Check a single URL against all threat lists (malware, social engineering, unwanted software, potentially harmful applications)
- **batch_check**: Check multiple URLs in a single API call (up to 500 URLs)
- **get_threat_lists**: List all available threat lists and their update timestamps

## Authentication
Requires a Google API Key with the Safe Browsing API enabled in GCP console.
