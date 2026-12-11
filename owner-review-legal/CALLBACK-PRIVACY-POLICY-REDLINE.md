# Callback form privacy disclosure — proposed redline

**Status: Owner/legal review required. This is not approved policy text.**

The approved Privacy Policy files are unchanged. The following replacement text is accurate only after the staging migration and Worker are configured and the callback form is deliberately enabled.

## Section 2 — Information you may provide

**Replace the paragraph describing the current enquiry form and the absence of server-side submission with:**

> The public website is for browsing and enquiries. It does not provide a customer account, checkout, online payment or direct booking. If you choose to use the “Get a Callback” form, we receive the mobile number and any optional preferred destination you enter, together with the wording and time of your consent to be contacted about that holiday enquiry. The form sends these details to our secure callback service and, after verification, records the request in the existing Modi Holidays customer enquiry workspace. You can use the form without entering a destination. Submitting this form is a request for contact, not a booking or confirmation.

**Retain the existing WhatsApp handoff disclosure:** opening WhatsApp alone does not send the message; the customer must review it and press Send.

## Section 3 — How we use information

**Add after the existing enquiry-use purposes:**

> We use a callback request only to contact you about the holiday enquiry for which you gave consent. The callback form does not subscribe you to unrelated marketing. An authorised Modi Holidays employee may view the request, update its follow-up status and record the outcome of contact in the customer enquiry workspace.

## Section 4 — Service providers and safeguards

**Add after the existing website-service-provider disclosures:**

> When the callback form is enabled, Cloudflare processes the request through our callback service and provides the human-verification check. Supabase hosts the customer enquiry workspace where a successfully verified callback request is recorded. The callback service sends the mobile number and optional destination only to that workspace for the requested follow-up. The callback form does not send these fields, consent evidence, or WhatsApp message text to Google Analytics. Access to callback records is restricted through the employee authorization controls of the workspace.

## Section 6 — Retention and deletion requests

**Add after the existing retention paragraph, without promising an unverified period:**

> Callback requests and their consent evidence are retained with the related enquiry records for as long as reasonably needed to respond to the request, manage any resulting travel arrangement or complaint, and meet applicable legal or accounting obligations. We do not state a fixed callback-record retention period. You may request access, correction or deletion by contacting us using the details in this Policy; we will assess and respond to the request under applicable law and any record-retention obligations.

## Verification required before this wording can replace the approved policy

- Verify that the described staging deployment and employee-only read path are operating as stated before publishing equivalent wording for production.
- Confirm the actual retention schedule and deletion process before making any more specific retention promise.
- Obtain explicit owner approval of this exact revised policy and its new SHA-256 hash; obtain Indian legal review where required.

No existing approved policy file or hash was changed by this redline.
