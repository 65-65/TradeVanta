# Release 0.3.0 — Public Navigation Interaction Update

## Change
The five public header navigation labels are now functional links:
- **Platform** scrolls to the platform overview section.
- **Features** scrolls to the feature grid.
- **Academy** scrolls to the VantaAcademy feature card.
- **Pricing** scrolls to the subscription plans.
- **About** opens the managed About page, retrieving the latest published content from the public pages endpoint when the API is configured.

## Accessibility and presentation
- Replaced non-interactive spans with semantic navigation links.
- Added visible hover and keyboard-focus treatments.
- Added smooth scrolling and anchor targets.
- Preserved the existing TradeVanta visual style and mobile navigation behavior.

## Validation
- Preview JavaScript syntax check: passed with Node.js `--check`.
- Static navigation target checks: passed.
- Full browser interaction, backend/API connectivity and production deployment tests: not performed in this update.
