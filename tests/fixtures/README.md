# Regression fixtures

`senate.xml` and `house.xml` are complete official roster responses captured during the repair investigation. They cover the rosters as published, without selecting a preferred office. The House publisher date was November 3, 2026. Sources:

- https://www.senate.gov/general/contact_information/senators_cfm.xml
- https://clerk.house.gov/xml/lists/MemberData.xml

`press.json` is a clearly synthetic adapter-contract fixture with no member identity or factual congressional statement. Its URL is test-only and is never fetched. It tests timestamp retention and HTML decoding, not live collection.

All fixtures are confined to unit tests. The application never seeds or imports them. Captured rosters are snapshots, not a guarantee of current membership.
