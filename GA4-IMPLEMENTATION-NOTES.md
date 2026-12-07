# GA4 implementation and activation checklist

## Current implementation

- The Cloudflare artifact builder adds one first-party GA4 consent bootstrap to each indexable sitemap page.
- Google’s tag is not requested until a visitor chooses **Allow analytics**. Rejecting analytics creates no Google request. Consent is page-scoped and is not written to cookies or browser storage.
- The optional consent panel links to the Privacy Policy and provides a footer control to revisit the choice or turn analytics off.
- Only allowlisted fields are sent by the custom events: catalogue destination, category, requested duration, tour ID, actual tour duration and a fixed page-section ID. Form fields, WhatsApp message text, contact details, query strings and raw outbound URLs are not passed by this code.
- GA4 automatic page views are disabled in the tag configuration; one sanitized `page_view` is sent after consent.

## Required before any public activation

1. The currently approved Privacy Policy says that the website does not use analytics scripts, analytics cookies or local storage. GA4 would make those statements inaccurate. Prepare and approve a new exact-version Privacy Policy before publishing this implementation. The approved policy files and hashes were left unchanged in this implementation.
2. In GA4 Admin, verify the web stream for `G-ZVD0HEJK06`. Disable Enhanced Measurement outbound-click events before activation: WhatsApp links contain customer-composed messages, and automatic outbound measurement can transmit the full `link_url`. Also disable automatic form-interaction events to avoid a second event path. The property settings are not available from this repository and have not been verified.
3. In GA4 Admin, confirm no second Google tag or GTM container is installed at the property/site level. The repository had no existing GA tag at implementation time.
4. Test the consent banner, opt-out, custom events and the deployed Google property in staging. Do not treat the local event-queue tests as proof that the hosted property received events safely.

Until items 1–4 are verified, do not merge or deploy the GA-enabled artifact.
