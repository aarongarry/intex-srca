# Product

<!-- impeccable:product-schema 1 -->

> Inferred from the repository (docs/, AGENTS.md, DESIGN.md, public/js/data.js) on 2026-12-03, not from an
> interview: the team asked to proceed straight to the redesign. Correct anything that is wrong.

## Platform

web

## Users

- **Supporters deciding whether to give or partner** (inferred): mainly the founders' network in the USA and
  other donors, plus universities (student projects) and businesses. They need to see quickly that SR&C is
  real, careful with money and doing specific work for specific families, then act: donate, partner or ask.
- **Solomon Islanders** (inferred): families, community and Church leaders, and staff checking the
  organisation, mostly on phones, often on slow and costly mobile data; many read English as a second
  language (Solomon Islands Pijin is the everyday language).
- Staff use the separate admin and field apps; they are out of scope for the public site.

## Product Purpose

Solomon Rise & Care Association (SR&C) is a registered charitable trust in Honiara that helps families
across the Solomon Islands with school (fees, uniforms, books, nursery to Form 7), basic needs (clean water
tanks, sanitation, housing repair, food) and planned job-creation pilots. The public site explains the
work, shows live totals from approved field reports, and turns visitors into donors, partners and inquiries.
Success: a first-time visitor understands who SR&C helps and how, trusts it, and knows what to do next.

## Positioning

A local, family-founded and family-funded association: Church leaders and Relief Society sisters identify
needs, field officers deliver and report from their phones, and the totals on the site come only from
approved field reports, not from marketing claims.

## Operating Context

- Office: Unit F, ACE Compound, Kukum Highway, Honiara. Monthly reports to donors and authorities.
- Field officers use an offline-first phone app; approved reports feed the public totals.
- Staff edit every public word on the admin Content page (`public/js/data.js` + `lib/content-fields.js`).

## Capabilities and Constraints

- Express + EJS, plain HTML/CSS/JS, no framework or build step; deployed to AWS Elastic Beanstalk from `main`.
- Public text must stay editable; results numbers come only from approved records.
- Photos of people need consent; children only with a guardian's consent on file.
- The public site has no bandwidth limit (team decision; only the field app does), but stays lazy-loaded.
- The home page is a scroll-driven 3D journey with a still fallback for reduced motion and slow devices.

## Brand Commitments

- Name: Solomon Rise & Care Association, short name **SR&C**. Tagline: "Rising Together, Caring Forever".
- The turtle logo mark (colour and reversed versions, `public/assets/logo/`).
- Core values: Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support.
- The 3D home journey the team designed: islands, the fall to the turtle, banners over the sunset sea, dive, seabed, footer (DESIGN.md).
- Not binding: the earlier beige/green palette and its fonts; the team approved replacing them (2026-12-03).

## Evidence on Hand

- `docs/company-profile.md`, `docs/founders-bio.md`; registration CT 134 of 2026 (Charitable Trust Act).
- 41 SR&C photos with consent on file (`public/assets/img/srca/`, catalogued in `docs/materials/photos.json`).
- Live program totals from approved field reports (database).
- No testimonials, press, audited financials or donation amounts are published: never invent them.

## Product Principles

1. Show, don't claim: real photos, real totals from approved reports, real partner names.
2. From Honiara, not from a template: Solomon Islands places, materials and voice.
3. Dignity and consent first: people are shown as partners, never as objects of pity.
4. Every public word stays editable by staff.
5. Plain, warm English that a second-language reader understands on a phone.

## Accessibility & Inclusion

WCAG 2.2 AA. Reduced motion is respected (still pictures instead of the 3D). Plain language for
second-language readers.
