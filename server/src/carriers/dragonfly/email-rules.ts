import type { EmailRuleDefinition } from "../../provider/api.js";

/**
 * Email rules (format: open-parcels-rules `schema/mail-rule.schema.json`), read by the core's
 * rule engine for the emails routed to this provider. Each rule's `tests` run against the fixtures
 * in `server/test/fixtures/email/` (`server/test/carriers/email-rules.test.ts`).
 */
export const DRAGONFLY_EMAIL_RULES: readonly EmailRuleDefinition[] = [
  {
    // Dragonfly Netherlands delivers for Amazon.nl among others; every email carries the code on
    // a "Trackingcode # …" line and in the `tracking-id=` of its tracking link.
    id: "parcel-dragonfly-nl",
    name: "Dragonfly Netherlands parcel notifications",
    kind: "parcel",
    senders: { domains: ["nl.dragonflyinternational.com", "dragonflyshipping.nl"] },
    flags: ["i"],
    carrier: "dragonfly",
    extract: {
      tracking_number: [
        {
          pattern: "trackingcode\\s*#?\\s*:?\\s*(?<tracking_number>[A-Z]{2,6}\\d{8,20})\\b",
          in: ["subject", "text", "html"],
        },
        {
          pattern: "tracking-id(?:=|%3D)(?<tracking_number>[A-Z]{2,6}\\d{8,20})\\b",
          in: ["text", "html"],
        },
      ],
      arrival: [
        {
          pattern: "(?<arrival>vandaag bezorgen we je pakket tussen [^\\n!]{0,40})",
          in: ["text", "html"],
        },
      ],
    },
    status_keywords: [
      {
        status: "problem",
        patterns: ["niet (?:thuis|bezorgd)|konden (?:je pakket )?niet bezorgen|retour"],
        in: ["subject"],
      },
      { status: "delivered", patterns: ["bezorgd!?$|is bezorgd"], in: ["subject"] },
      {
        status: "at_pickup_point",
        patterns: ["ligt klaar|ophalen|afhaalpunt"],
        in: ["subject"],
      },
      {
        status: "out_for_delivery",
        patterns: ["vandaag|binnen een uur|onderweg naar je"],
        in: ["subject"],
      },
    ],
    default_status: "in_transit",
    require: ["tracking_number"],
    tests: [
      {
        fixture: "dragonfly-nl-received.eml",
        expect: [
          {
            ruleId: "parcel-dragonfly-nl",
            kind: "parcel",
            carrier: "dragonfly",
            trackingNumbers: ["AMZNL000012345678"],
            status: "in_transit",
          },
        ],
      },
      {
        fixture: "dragonfly-nl-today.eml",
        time_zone: "Europe/Amsterdam",
        now: "2026-12-05T07:00:00Z",
        expect: [
          {
            ruleId: "parcel-dragonfly-nl",
            trackingNumbers: ["AMZNL000012345678"],
            status: "out_for_delivery",
          },
        ],
      },
      {
        fixture: "dragonfly-nl-delivered.eml",
        expect: [
          {
            ruleId: "parcel-dragonfly-nl",
            trackingNumbers: ["AMZNL000012345678"],
            status: "delivered",
          },
        ],
      },
    ],
  },
];
