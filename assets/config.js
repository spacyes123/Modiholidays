/*
 * EDIT THESE SETTINGS BEFORE LAUNCH.
 * WhatsApp number format: country code + number, digits only (no +, spaces, or dashes).
 */
window.MODI_HOLIDAYS_CONFIG = {
  brandName: "Modi Holidays",
  domain: "https://modiholidays.in",
  whatsappNumber: "917666018401", // Owner-provided business WhatsApp
  businessEmail: "modiholidays15@gmail.com",
  businessPhoneDisplay: "+91 76660 18401",
  publicEnquiryEndpoint: "", // Existing full-enquiry endpoint; separate from the static callback Worker
  turnstileSiteKey: "", // Existing full-enquiry widget site key
  publicCallbackEndpoint: "", // Keep empty until staging Worker, RPC and staff visibility are verified
  callbackTurnstileSiteKey: "", // Staging-host Turnstile site key; action homepage_callback
  callbackAllowedOrigin: "", // Exact staging branch alias; never populated in production builds
  baseLocation: "Mumbai, Maharashtra, India",
  responsePromise: "We usually respond during business hours.",
  defaultMessage: "Hello Modi Holidays, I would like help planning a holiday."
};
