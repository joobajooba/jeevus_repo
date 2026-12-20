# Mindmap – Initial Plan

A first map of the product plan for **Jeevus**: a demand-intelligence and resale assistant that spots high-demand products early, helps users buy them within each retailer's rules, and handles listing, receipts and VAT afterwards.

> **Limitations for legal reasons:** Jeevus will not use queue-skipping bots, beat anti-bot protections, or create multiple accounts/emails to get around per-customer limits. These break retailer terms, and in the UK using bots to beat ticket purchase limits is a criminal offence (Digital Economy Act 2017). The Buying branch uses compliant alternatives instead.

```mermaid
mindmap
  root((Jeevus))
    Trend and demand intelligence
      Sources
        Web pages and retailer feeds
        X via official API
        Other social platforms via permitted APIs
        Release calendars and drop announcements
      Weekly report
        Most wanted products this week
        Upcoming releases to watch
        Recommended buy list
      Near real-time pipeline
        Event-driven scraping
        Respect robots.txt and rate limits
      Smart targeting
        Only track products that score above a threshold
        Keep summaries, drop raw data after processing
        Time-based retention to limit storage
    ROI and probability model
      P of securing the item
        Stock levels and drop size
        Past sell-out speed
      P of reselling
        Resale volume and listing velocity
        eBay sold-price history
      Expected ROI
        Resale price minus cost, fees, shipping and VAT
        Risk-adjusted score
        Confidence intervals
      Backtesting against past drops
    Buying
      Real-time restock and drop alerts
      Wishlist with auto-notify
      Checkout assistance
        One account per user
        Within each site's rules and queues
        User confirms each purchase
      Budget rules per product
      Limitations for legal reasons
        Excluded: queue bypass, anti-bot evasion, multi-account limit beating
        UK ticket bot offence noted
    Wallet
      Top up funds for planned purchases
      Spend caps per product
      Regulated payment provider holds funds
      Full transaction history
    Subscription tiers
      BASIC £50 per month
        1-2 tracked products
      PREMIUM £120 per month
        10+ tracked products
        Extra features to be decided
      Entitlements checked server-side
    Platform
      Web-based first
      Responsive on PC, laptop, phone and tablet
      Installable PWA option
    Security and data protection
      Licence and subscription enforcement
        Server-side checks on every request
        Signed tokens, no client-side trust
      Account security
        MFA
        Rate limiting and abuse detection
      Data protection
        Encryption in transit and at rest
        Least-privilege access
        Audit logs
        UK GDPR compliance
      Database choice
        PostgreSQL recommended
          Row-level security
          Strong JSON and analytics support
        MySQL also viable
        Managed hosting with backups
    eBay auto-listing
      Official eBay Sell APIs
      Auto-fill title, photos and price
      Pricing from ROI model
      User approves before publishing
    Receipt and VAT manager
      Collect every purchase receipt
      Link sales to purchases
      Profit and loss per item
      VAT records and margin scheme support
      HMRC-ready exports
      Making Tax Digital compatible
    Monetisation and sustainability
      Monthly subscriptions
      Possible add-ons and usage limits
      Infrastructure costs per user
      Churn and retention tracking
      Legal and terms-of-service review
```

## Open questions

- What extra features should PREMIUM include?
- Which social platforms beyond X, and which official APIs are affordable?
- Which payment provider runs the wallet (it needs to be regulated to hold user funds)?
- PostgreSQL or MySQL: PostgreSQL is the current recommendation.
