# Google Indexing API Connector

Native integration with the Web Search Indexing API for instant URL submission and removal. The fastest way to get new or updated content indexed by Google.

## Actions
- **submit_url**: Request immediate indexing of a URL (URL_UPDATED notification)
- **remove_url**: Request removal of a URL from the index (URL_DELETED notification)
- **get_status**: Check the indexing status of a previously submitted URL
- **batch_submit**: Submit multiple URLs for indexing in a single batch

## Authentication
Requires a Google Service Account JSON key with the Indexing API enabled. The service account must be added as an owner in Search Console for the target site.
