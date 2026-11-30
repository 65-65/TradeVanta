# VantaStrategies — Release 0.2.2 interface specification

## Design baseline
The Strategies module is integrated into the existing TradeVanta subscriber workspace. It retains the Release 0.2.2 navigation, dark/light theme, typography, card language, responsive breakpoints, spacing and existing module routing. No global redesign is introduced.

## Strategy library content
The library carries forward all 34 strategy frameworks and their complete descriptions from the supplied `index (5).html` reference. It includes eight categories:

- Core Forex
- Market Mechanics
- ICT / SMC
- Price Action
- Indicators
- Macro & News
- Advanced
- Risk & Process

Each framework retains its summary, approach, risks/limitations, difficulty, suggested timeframe, conditions where it may be applicable, entry rules, stop/target approach and common mistakes wherever those extended fields were supplied in the reference.

## Subscriber capabilities in the preview
- Browse all frameworks or filter by category.
- Search names, descriptions, concepts and extended framework guidance.
- Expand a complete framework or open its detail view.
- Add/remove frameworks from a personal playbook (browser-local preview storage only).
- Create a structured strategy draft with market/instrument, regime, session, setup conditions, entry trigger, invalidation, targets, risk percentage and news restrictions.
- Use a pre-trade validation checklist.
- Review a backtesting workflow covering rule definition, representative samples, costs/slippage, out-of-sample validation and performance review.

## Important boundaries
This is an interactive HTML preview, not a production persistence implementation. Playbook items and draft records are stored in browser local storage in this preview only. The module does not connect to the TradeVanta API, broker execution, historical market-data feeds or a backtesting engine. No performance claims or trading signals are generated. The checklist is educational and does not enforce broker-side risk controls.

## Production integration requirements
- Add Strategy, StrategyVersion, Playbook, PlaybookItem and BacktestRun persistence models and migrations.
- Enforce subscriber ownership and plan entitlements on all read/write endpoints.
- Support create, edit, archive, duplicate, tag, favourite and version strategies.
- Link playbook items to journal entries and performance analytics without fabricating outcomes.
- Backtesting must use traceable historical data, realistic spread/commission/slippage assumptions, reproducible parameters and out-of-sample controls.
- Keep user-authored rules separate from platform educational reference content.
- Audit administrative publication and moderation actions; users retain control of private playbooks.

## Acceptance checks for the preview
1. Strategies navigation opens VantaStrategies inside the existing subscriber shell.
2. All 34 reference frameworks render across the eight categories.
3. Search and category filters work together.
4. Each strategy exposes its full supplied framework details.
5. Add/remove playbook interactions update the saved count and survive a page refresh in the same browser.
6. The playbook builder validates a strategy name and stores a local draft.
7. Mobile layouts collapse to a single column without horizontal overflow.
8. Other subscriber/admin modules and the global navigation remain unchanged.
