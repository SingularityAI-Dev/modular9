# Google PageSpeed Insights Connector

Native integration with Google PageSpeed Insights API v5 for Core Web Vitals monitoring and Lighthouse performance auditing.

## Actions
- **analyze_url**: Full Lighthouse audit — performance score, accessibility, SEO, best practices, plus all Core Web Vitals (LCP, CLS, INP, FCP, TTFB)
- **get_cwv**: Core Web Vitals only — returns LCP, CLS, INP from Chrome UX Report (field data) and Lighthouse (lab data)
- **batch_analyze**: Analyze multiple URLs in sequence and return a comparison table

## Authentication
Requires a Google API Key with PageSpeed Insights API enabled in GCP console.
