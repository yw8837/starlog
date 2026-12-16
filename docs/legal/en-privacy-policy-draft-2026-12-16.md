# Starlog Privacy Policy (English translation draft, 2026-12-16)

> **This is a translation. The Korean original prevails.**
> (PolicyShell's current wording, `lib/i18n/messages/en/policy.json:4`: "An English translation is in preparation; the Korean original governs.")

**Source:** `apps/web/app/(ko)/privacy/page.tsx` (read in full), plus the text it pulls in from `components/legal/PremiumLegal.tsx` (`PremiumPrivacy`, `MATCH_AI_ITEMS`, `MATCH_AI_ROW`), `lib/sajuTopicCopy.ts`, `lib/legal.ts` and `lib/config.ts`.
**State translated:** the page as it renders on 2026-12-16, when every dated revision in `lib/legal.ts` is already in force (premium clauses, 2026-10-28 revision, Google Analytics, account sync, Android app, Meta pixel and set rule). The "revision pending" boxes are therefore not translated.
**Conditional text:** the Korean page switches some text on build flags that this repo does not show a production value for. Such text is marked `[Shown only if ...]`. Section numbers follow the page with 별자리 인연 (Constellation Bonds) off; where it is on, the page inserts it as section 4 and moves later sections down by one.
**Effective date shown by the page:** November 17, 2026 if a Meta pixel id is built in, otherwise October 31, 2026 (`privacyPageEffectiveDate`, `lib/legal.ts:179`). Which one applies in production is unverified.

---

## Starlog Privacy Policy (개인정보처리방침)

Effective date: [November 17, 2026 if the Meta pixel is built in; otherwise October 31, 2026]

열매스튜디오 (the "Operator") processes and protects the personal information of users of Starlog (스타로그) in accordance with the Personal Information Protection Act and other relevant laws. This policy tells you what information we process and why, how long we keep it, and to whom we entrust it.

### Notices shown at the top of the page (time-limited)

**[Shown until December 25, 2026] Changes of November 25, 2026**
- We added content about Google Play payments and refunds in the Android app, Google AdMob ads below free result screens, and records of reading reports.
- We added Google LLC (Google Play billing, AdMob) to those we entrust processing to, and we keep reading-report records for 1 year.

**[Shown only if the Meta pixel is built in; until December 17, 2026] Changes of November 17, 2026**
- To measure ad performance, for users who allow visit statistics and ad measurement, we use the Meta pixel to send page visits without ID numbers or payment information, payment amounts, device and browser information, IP address and cookie identifiers to Meta Platforms, Inc. (United States).
- If you previously allowed visit statistics only, we will ask once more. Declining does not limit your use of the service.

### At a glance

If you do not log in, we do not collect your name or contact details. The question and birth information you use for a reading pass through the Operator's server to the AI provider only while the reading is being produced, and are not kept on our server. Readings you open while logged in with Kakao or Google, and readings that were kept only on your device and that you chose to move to your account, are encrypted together with the question and birth information and stored in the Operator's storage (Cloudflare D1). They are destroyed when you delete them in My Info or withdraw from membership. For member information we keep only an irreversibly converted value of your Kakao member number or Google account identifier, and your nickname.

[Shown only if 별자리 인연 is live] If you use 별자리 인연, we store in the Operator's storage (Cloudflare D1) only the information you share with friends (nickname, one-line note, chosen card, bond score). Dates of birth are used only to calculate the score and are not stored.

### 1. Personal information we process

**When you view a tarot reading**
- Your question, the topic and situation you chose, what you wrote in the free-text boxes (who, what, when), and a memo (if you wrote one)

**When you view a saju reading**
- Date of birth, solar or lunar calendar (and whether it is a leap month), birth time (if known), sex, place of birth
- [If the saju-topics build mode is on:] The fortune you chose (love, reunion, wealth, work) and your current situation (love or work status, if you chose one). [Otherwise:] Your current situation (love or work status, if you chose one).
- If you do not know your birth time you may leave it blank. Sex is used only to calculate the direction of the major luck cycle (대운).

**Follow-up questions and past readings**
- What you wrote in follow-up questions (asking more)
- Summaries of up to 3 past readings kept on this device (date, question, one-line conclusion, signs to watch, answer to "looking back"). They are used so that a new reading does not contradict earlier ones.

**Members (Kakao or Google login)**
- Kakao member number: stored only after conversion to an irreversible value (HMAC). Kakao's access token is not stored.
- Google account identifier (if you log in with Google): stored only after conversion to an irreversible value (HMAC). Google's token is not stored. From Google we receive only this identifier, not your name, email or profile picture.
- Nickname (a Kakao consent item; "별손님" if you log in with Google), the time you confirmed you are 14 or older, and your login session
- Whether you received the opening-event free reading and when (so that the opening-event free reading, which runs until November 30, 2026, is given once per account)
- The number of free previews you viewed that day and of new Card of the Day draws, and the Card of the Day (chosen card, fortune, chosen position): tied to the irreversibly converted (HMAC) account identifier and the date. The question and birth information you enter in a preview are not stored.
- Payment records: order number, product, amount, type of payment method, approval and cancellation times, and receipt link (for in-app payments, the Google Play purchase identifiers). Card numbers and other payment details are handled by Toss Payments (web) or Google Play (Android app); the Operator does not receive them.
- Readings opened while logged in (including opening-event free readings) and readings kept only on your device that you chose to move to your account: question, situation, memo or birth information, the reading result, and what you asked as follow-ups. They are stored encrypted. Moving to your account is done only when you select readings and press move, and only readings that can be verified as made by the Operator's server are moved.
- Collection source: Kakao (member number and nickname at Kakao login), Google (account identifier at Google login)

**When you leave a review**
- Star rating, one-line review (if written), a display that keeps only the first and last character of your nickname, the product and topic of the reviewed reading, and "helpful" and report records

**When you share a reading**
- When you create a share link, we store a public copy of the reading (the cards drawn and the reading text). We do not include the question, your own words or memo, the situation you chose, date and time of birth, the chart (명식), or what you asked as follow-ups. Your own words, chosen situation, date and time of birth and age that have been carried into the reading text are masked, and sentences containing contact details or links are removed before saving. For a share made while logged in, the account is recorded together.
- If you share a free preview (tarot or saju), only the cards drawn and the part shown for free on screen are stored, masked as above; the part that is visible only after payment is not included. If you share a premium reading, only the product name and what goes into the share image (cards, relationship, the title of the year) are stored; the reading text is not included.
- If you share Card of the Moment (지금의 한 장), we store only the card drawn and its direction, the sentence the card gave, and the reason for it. The worry you wrote is not sent. The same sentence of the same card gives the same link no matter who shares it, so no account is recorded.

**When you report a reading**
- Reading report (Android app): the type and number of the reported reading, the reason you chose, a memo you wrote yourself, and the account if you were logged in. The content of the reading is not stored. If you withdraw, the account and memo are deleted. Retention period: 1 year.

**When you use a premium reading**
- 켈틱 크로스 10장 (Celtic Cross, 10 cards): the same items as a tarot reading (question, topic and situation you chose, what you wrote in free-text boxes, memo)
- 2027 신년운세 (2027 New Year Fortune): the same birth information as a saju reading, and the current state you chose
- A premium reading opened while logged in and paid is stored encrypted in your account like other readings. However, 프리미엄 궁합 (Premium Compatibility) is stored without the other person's information, as described below.

**The other person's information entered in 프리미엄 궁합**
- Items: the other person's date of birth, solar or lunar calendar (and leap month), birth time (if known), sex, what you call them (if written), and relationship
- Purpose: used only to produce this reading and to answer follow-up questions. It is not used for other readings or statistics. Only the chosen relationship goes into the share image.
- The Operator's server does not store the other person's date of birth or birth time. They are held in your browser tab while the reading is made, deleted once the reading is saved, and deleted if you leave without paying or after 24 hours.
- When the reading is made and when you ask follow-ups, we pass to the AI provider (listed in the processing-entrustment and overseas-transfer section below) only: the other person's label and relationship, day stem (one character), tilt of the five elements, the name of the relation between the two day branches, the names of the relations that coming years and months have with the other person's day branch, when their major luck cycle changes (within how many years), and whether the birth time is known. We do not pass the other person's date of birth, the stem-branch pillars other than the one-character day stem, or the stem-branch and start time of the major luck cycle, and we do not use them in the reading text.
- For follow-up questions, the other person's birth information is kept on this device for up to 30 days in a form encrypted so that only the Operator can open it, and is deleted the first time you open the app after 30 days have passed. Even if you log out, only this encrypted information stays, so that on the device where you opened the reading you can ask follow-ups again after logging back in.
- The compatibility reading kept in your account does not include the other person's birth information or chart. It keeps the relationship, what you call them, your worry, your own birth information and the current state you chose, and the reading text (which contains interpretation of the other person's day stem, tilt of the elements and the relation of their day branch). You cannot ask follow-ups from another device.
- If you delete that reading on this device or delete your browser's site data, it is deleted with it. Please enter another person's information only if you have their consent.

**Information generated automatically while you use the service**
- Input and reading history kept in your browser storage on the device you use
- Cookies (section 5 below)
- A value obtained by converting the IP address of your network with a secret key, to count daily use (the original IP address is not stored)
- Access logs kept on the hosting server (IP address, browser information, access date and time, requested page)

**Visit statistics (only if you allow them)**
- A random identifier stored in a Google Analytics cookie
- The address of the page you visited (with share, invite and record numbers and payment information removed, leaving only the utm tags of promotional links) and the page title
- The address of the previous page (for Starlog pages, the address cleaned in the same way; for other sites, only that site's domain)
- Device, browser and screen information (device type, operating system, browser, screen size, language)
- IP address (used to estimate location and the like; according to Google, not stored in Google Analytics)
- Approximate location (country and city level estimated by Google from the IP address)
- Time of visit
- Time spent on the page
- Google Analytics collects these while you open and stay on pages after allowing visit statistics (section 5 below).

**[Shown only if 별자리 인연 is live] When you use 별자리 인연 (Constellation Bonds)**
- Constellation owner: nickname, whether to appear in the ranking, compatibility reference values calculated from the date of birth (day stem, zodiac animal, day branch, count of the five elements), the constellation being filled and completed constellations, invitation code
- Friend who became a star: nickname, one-line note (if left), chosen card, bond score and its basis, the irreversibly converted account identifier that prevents the same person from joining twice (for stars that joined without logging in before November 11, 2026, a hash of the device identifier), and a hash of the compatibility reference value (different for each constellation) that prevents the same person from joining one constellation twice with the same nickname
- A star the owner deleted: the converted value or hash above, kept so that the same account (or, for stars that joined earlier without logging in, the same device) cannot join that constellation again
- For both owner and friend, the date of birth is used only to calculate the score and is not stored. Birth time is not collected.
- Friends join by logging in as members, and the star they joined is linked to that account and is shown on any device when they log in to the same account. Stars that joined without logging in before November 11, 2026 are not linked to an account; when the person logs in on the device they joined from, we find the star with that device's identifier and show it.
- Constellation owner information is linked to and kept with the logged-in account. A new constellation is linked to the account you are logged in with when you create it; a constellation made on this device without an account is linked to an account only if you press link. A constellation not linked to an account is not shown on screen unless you log in.

**[Shown only if 별자리 인연 is live] When you view this week's lucky number**
- Date of birth (used only to pick the number and not stored)

### 2. Purposes of processing

- Producing and showing tarot and saju readings based on the question, situation and birth information you enter
- Keeping reading history on the device you use so that you can view it again after logging in
- [Shown only if 별자리 인연 is live] 별자리 인연: inviting and joining friends, calculating bond scores, the constellation book and ranking, making share images, and picking this week's lucky number
- Keeping to the daily free-use limit and preventing misuse such as automated mass requests
- Running the service stably, for example checking errors
- [Shown while Google Analytics is in force] Analyzing usage statistics: finding out which screens are viewed most and where visitors come from, and improving the service (only if you allow visit statistics)
- Answering inquiries
- Member management (login, withdrawal), payment and refund handling, and keeping transaction records
- Giving the opening-event free reading once per account
- Managing records of sign-up gifts already given (sign-up gifts are no longer given)
- Showing readings opened while logged in and readings moved to your account on other devices
- Showing reviews and managing them under the operating rules (no abusive language, personal information, advertising or unrelated posts)
- Showing a reading to other people through a share link you created

### 3. Retention period and destruction

- Inputs (question, situation, memo, birth information, follow-up questions, summaries of past readings) of readings opened without logging in, and of previews (including those viewed while logged in), are not stored on the Operator's server. They are used only while the reading is being generated and destroyed as soon as generation ends. However, if after logging in you choose such a reading and move it to your account, it is kept as in the next item.
- Readings opened while logged in and readings moved to your account are stored encrypted in your account and destroyed without delay when you delete them in My Info or withdraw.
- Card of the Day is tied to the irreversibly converted account identifier and the date and kept in the hosting provider's storage for 36 hours, then automatically deleted. This is so that the same note is shown on any device when the same account opens it again on the same day. It contains no information you entered.
- Among daily-use counts, the count per converted IP-address value is kept for 36 hours and then automatically deleted; the counts of previews and Card of the Day per converted account-identifier value are automatically deleted after 12:00 noon (Korea time) the next day. The number of follow-up questions left on a reading is kept under a random reading number for 8 days for ordinary readings and 31 days for premium readings, then automatically deleted.
- Records kept on your device (My Records, saju input, saju previews, Card of the Day, daily-use marks) stay in the browser's local storage. Saju previews are kept in this device's local storage, and those older than 30 days are deleted the next time you open Starlog. They are deleted at once if you delete records or saju information in My Info or delete the browser's site data. Card of the Day is also deleted when you log out. On a device that is not logged in, My Records, previews and Card of the Day are not shown on screen. This is not deletion: they show again when you log in, and you can delete them in My Info without logging in. The Card of the Day left on this device carries a mark that shows which account's card it is (an irreversibly converted value of the account identifier, not the account identifier itself) and is shown only when you log in with the same account. A question in progress and a tarot preview are kept in session storage, which is cleared when you close the tab. While you go to log in after pressing the login button, so that you can continue in a new tab of the same browser, the question in progress and the cards drawn are also kept in this device's local storage. They are read back only for the result screen you return to after logging in and then deleted immediately, and also deleted when you view a preview or delete records in My Info. Anything older than 1 hour is not used and is deleted the next time you open Starlog.
- [Shown only if 별자리 인연 is live] 별자리 인연 information is stored in Cloudflare D1. When you refill or change a constellation, the previous stars are deleted, and when the owner deletes a star, that star is deleted at once. The converted account-identifier value or device-identifier hash of a deleted star is deleted when that constellation is deleted. The rest is kept until the constellation owner asks for deletion; when asked, we delete all of that owner's constellations and stars without delay. Owner information linked to an account is deleted at once, together with that owner's constellations, stars and invitation codes, when the member withdraws, and when an account has two constellations and you choose to keep one, the one not kept is deleted at once. The one or two lines of the Today's Bond card are kept for 36 hours so that they can be shown again the same day, then automatically deleted.
- Reviews are kept until the author deletes them or withdraws. When a member withdraws, that account's reviews and its "helpful" and report records are destroyed without delay. Reviews can be seen by anyone; what is made public is the star rating, the one-line review, the product and topic, and the masked nickname.
- The public copy of a reading is kept until you press stop sharing on that reading, delete that reading on the device that shared it, or, if it was shared while logged in, withdraw from membership, and is deleted at that time. Even before that, it is automatically deleted together with the link 180 days after the day it was shared. Anyone who knows the link can view it, but it is set not to appear in search.
- Access logs on the hosting server are kept for up to 7 days and then automatically deleted.
- [Shown while Google Analytics is in force] Of Google Analytics visit statistics, event data is kept for 2 months and user data for 14 months (counted again from the new visit if there is a new visit in between), after which Google deletes it automatically. This period applies to records per visitor and per visit; aggregate reports such as the number of visits per page may remain regardless of this period. The visit-statistics cookie stays in the browser for up to 2 years from the last visit. If you decline, it is deleted at that time.
- Member information is kept until withdrawal and destroyed without delay when you withdraw. A login session ends after 30 days, and ended session records are deleted.
- Under the Act on Consumer Protection in Electronic Commerce, records on contracts or withdrawal of subscription, records on payment and supply of goods, etc. are kept for 5 years, and records on consumer complaints or dispute handling for 3 years. For a member who has withdrawn, these records are kept with the member identification information (the converted value of the Kakao member number or Google account identifier, and the nickname) removed, and destroyed when the period ends.
- Sign-up gifts are no longer given. The record of sign-up gifts already given (the irreversibly converted value of the Kakao member number or Google account identifier, and the time given) is kept for 1 year after withdrawal and then destroyed.
- Information whose retention period has ended or whose purpose of processing has been achieved is destroyed without delay, and electronic files are deleted by a method that cannot be recovered.
- The database that holds member and payment records and readings kept in accounts (Cloudflare D1) automatically keeps a recovery record (Time Travel) that can restore its state within the previous 30 days, in preparation for failures. Therefore, information destroyed by deletion in My Info or by withdrawal remains in this recovery record for up to 30 days and then disappears.

### 4. [Shown only if 별자리 인연 is live] Scope of disclosure in 별자리 인연 (Constellation Bonds)

(On the Korean page this is section 4 when the feature is live, and all later sections are numbered one higher.)

- The constellation ranking publishes only the nickname of the owner who completed the constellation, the constellation, the total of bond scores, and the completion date. Friends' nicknames and scores do not appear in the ranking.
- Ranking disclosure is on by default and can be turned off at any time in the settings of the 별자리 인연 screen. When off, you are removed from the ranking and no "private" mark is left.
- The share image of a completed constellation contains the nicknames of the friends who became stars, the constellation, the total of bond scores, the owner's nickname and the completion date.
- The owner can also share a constellation that is still being filled through a share link. The nicknames and bond scores of friends who joined after the participation screen told them that scores are visible, and the total and average of the scores, are visible in the share link the owner makes and in its preview. However, for a constellation that has or had a friend who joined before that notice, even after that friend's star is deleted or the constellation is completed, the share link and preview do not show per-friend scores or the total and average, and show only nicknames and the number of stars filled. Friends who join such a constellation are told that scores are not shown. A friend's one-line note and date of birth are not included.
- The share-link page shows the current constellation each time it is opened, so a deleted star disappears from the page. However, nicknames and scores already contained in a KakaoTalk message already sent or in a link preview cannot be recalled. A preview image may show old content for up to 1 hour, and in apps that store previews separately, such as KakaoTalk, it may remain longer.
- A friend's one-line note is visible only to the owner of that constellation, and each star's score is visible in the owner's share only for constellations that meet the criteria above. If a friend shares their own result directly, that link shows the friend's nickname, bond card, bond score and the constellation owner's nickname, and does not include the basis of the score.
- The constellation owner can delete stars in their own constellation directly. A person who took part as a friend can ask the privacy officer below to delete their star.

### 4. Entrustment of processing and overseas transfer

To provide the service and to analyze the visit statistics of users who allow them, the Operator entrusts the processing of personal information to the businesses below, and some of them are transferred overseas under Article 28-8 of the Personal Information Protection Act.

**Anthropic, PBC**
- Country: United States
- Entrusted work: AI reading generation (tarot and saju readings, answers to follow-up questions, Card of the Day[, and one or two lines of the Today's Bond card in 별자리 인연 — shown only if live])
- Items transferred: Tarot: question, chosen topic and situation, what you wrote in the free-text boxes, memo. Saju: the chart calculated from birth information and its calculation basis (year of birth, solar or lunar calendar, adjusted time, major luck cycle timing), [with the saju-topics mode on: the fortune you chose and your current situation (chosen chips); otherwise: your current situation (chosen chips)]. Common: follow-up questions and the preceding reading, and summaries of up to 3 past readings kept on this device. [Shown only if 별자리 인연 is live: Today's Bond card: only the name and direction of the card drawn (nickname, one-line note, bond score and date of birth are not sent).] 프리미엄 궁합 (Premium Compatibility): the other person's label and relationship, day stem (one character), tilt of the five elements, the name of the relation between the two day branches, the names of the relations that coming years and months have with the other person's day branch, when the major luck cycle changes (within how many years), and whether the birth time is known.
- Time and method of transfer: sent to the API over an encrypted connection (TLS) each time you request a reading
- Retention and use period: Anthropic automatically deletes inputs and outputs received through the API within 30 days. It may keep them longer (up to 2 years), for example when it needs to check for violations of its usage policy, and by default does not use them for model training.
- Privacy contact: anthropic.com/legal/privacy

**Cloudflare, Inc.**
- Country: United States
- Entrusted work: service hosting and delivery, temporary storage of daily-use counts and Card of the Day, keeping access logs, and storage (D1) of member and payment records and readings kept in accounts[, and storage of 별자리 인연 information (Cloudflare D1 database) — shown only if live]
- Items transferred: information exchanged while you use the service, cookies, access logs (IP address, browser information, access date and time, requested page), the temporary records in section 3 above, member information (the converted value of the Kakao member number or Google account identifier, nickname) and payment records, readings kept in accounts (encrypted)[, and for 별자리 인연 the nickname, one-line note, chosen card, bond score and compatibility reference values (section 4 above) — shown only if live]
- Time and method of transfer: sent over an encrypted connection (HTTPS) each time you access the service
- Retention and use period: access logs for up to 7 days, and temporary records for the period in section 3 above, then automatically deleted. Member and payment records and readings kept in accounts for the period in section 3 above[. 별자리 인연 information for the periods in sections 3 and 4 above — shown only if live]
- Privacy contact: cloudflare.com/privacypolicy

**토스페이먼츠 주식회사 (Toss Payments Co., Ltd.)**
- Country: Republic of Korea
- Entrusted work: payment processing (approval and cancellation of card and easy-payment transactions)
- Items processed: payment information needed for payment and refund
- Retention and use period: according to relevant laws and the policy of that business

**Google LLC (Google Play billing)**
- Country: United States
- Entrusted work: payment processing in the Android app (approval and refund of Google Play billing)
- Items processed: purchase identifiers needed for payment and refund (purchase token, Google order number), and a masked account value
- Time and method of transfer: when you pay in the Android app, the app sends Google Play a masked account value together; when confirming or refunding a payment, the Operator's server makes requests to Google Play with the purchase token; all are sent over an encrypted connection (HTTPS)
- Retention and use period: Google keeps it for the period set by Google's privacy policy and relevant laws.
- Basis for transfer: processing entrusted as necessary to handle payments and refunds you request in the app; we tell you about it through this policy.
- How to refuse and the disadvantage of refusing: if you do not pay in the Android app, nothing is transferred. If you refuse, you cannot pay for paid readings in the app.
- Privacy contact: policies.google.com/privacy

**Google LLC (AdMob)**
- Country: United States
- Entrusted work: serving ads below the free result screens of the Android app (Card of the Moment, saju grade card, Card of the Day)
- Items processed: advertising ID, device and app information, IP address (for ad delivery and prevention of fraudulent use)
- Time and method of transfer: while the Android app loads and shows ads on free result screens, the Google Mobile Ads SDK sends them directly from the device to Google over an encrypted connection (TLS). Google also states that it collects interactions such as app launches and taps, performance information of the app and SDK, the app set ID, and identifiers related to the account signed in on the device, and that it can estimate the approximate location of the device from the IP address.
- Retention and use period: Google keeps it for the period set by Google's privacy policy.
- Basis for transfer: processing entrusted to place ads on the free result screens of the app; we tell you about it through this policy. In the European Economic Area, the United Kingdom and Switzerland, it follows what you chose in the consent window that appears before the first ad.
- How to refuse and the disadvantage of refusing: personalized ads can be turned off in your device's Settings > Google > Ads, and in the European Economic Area, the United Kingdom and Switzerland you can change your consent in the app under My Info > Ad privacy settings. Turning them off does not limit your use of the app; the number of ads does not decrease and you see ads unrelated to your interests.
- Privacy contact: policies.google.com/privacy

**Google LLC [(visit statistics): translator's addition, see note below]** (anchor `#google-transfer`; [shown while Google Analytics is in force])

*Translator's note: the Korean heading for this card is just "Google LLC" (`page.tsx:177`). The bracketed "(visit statistics)" is added here to tell it apart from the two other Google LLC cards.*
- Country: United States
- Purpose of transfer: usage statistics analysis (only if you allowed visit statistics)
- Items transferred: a random identifier stored in a Google Analytics cookie · the address of the page you visited (with share, invite and record numbers and payment information removed, leaving only the utm tags of promotional links) and the page title · the address of the previous page (for Starlog pages, the address cleaned in the same way; for other sites, only that site's domain) · device, browser and screen information (device type, operating system, browser, screen size, language) · IP address (used to estimate location and the like; according to Google, not stored in Google Analytics) · approximate location (country and city level estimated by Google from the IP address) · time of visit · time spent on the page
- Time and method of transfer: sent over an encrypted connection (HTTPS) while you open and stay on pages after allowing visit statistics
- Retention and use period: event data is kept for 2 months and user data for 14 months (counted again from the new visit if there is a new visit in between), then deleted automatically. Aggregate reports may remain regardless of this period. The visit-statistics cookie stays for up to 2 years from the last visit.
- Basis for transfer: the consent of the data subject (Article 28-8, paragraph 1, item 1 of the Personal Information Protection Act)
- How to refuse and the disadvantage of refusing: you can refuse or withdraw consent in the notice shown at your first visit or in the visit-statistics setting in section 5 of this policy. Refusing does not limit your use of the service.
- Privacy contact: policies.google.com/privacy

Additional notes to this section:
- The transfers to Anthropic and Cloudflare are processing entrustment and storage needed to produce the readings you request and to provide the service, and we tell you about them through this policy as the Personal Information Protection Act requires. The transfer to Google LLC (visit statistics) is based on the consent of users who allow visit statistics and takes place only if you allow it. The basis for transfers to Google LLC (Google Play billing) and Google LLC (AdMob) is written on each card.
- When you request a free reading, Cloudflare Turnstile may use browser signals (browser and device information and IP address) to check that the request was sent by a person, in order to prevent automated access.
- If you do not want your information transferred overseas to the AI provider, do not request an AI reading. In that case you cannot receive AI readings, but you can keep using Card of the Moment, which does not go through AI. Hosting is essential to providing the service, so if you refuse it you cannot use the service.

### 5. Cookies and browser storage

- [Shown while Google Analytics is in force] The Operator uses the cookies below as needed to provide the service, and uses the visit-statistics cookie below [and the ad-measurement cookie, only if the Meta pixel is built in] only if you allow visit statistics. [If AdSense is configured: On guide-article pages the ad cookies below may be used. No ads are placed on tarot and saju reading screens.] [Otherwise, if the Meta pixel is built in: No advertising cookies other than the ad-measurement cookie are used.] [Otherwise: No advertising cookies are used.]
- The Operator's cookies are made so that scripts cannot read them (HttpOnly) and are signed so that they cannot be forged.

Cookies the Operator sets (HttpOnly and signed, as the rendered text says above):

| Cookie | Purpose and lifetime |
|---|---|
| `sl_q` | Counts today's follow-up questions (asking more) to keep to the daily limit. Expires after 2 days. |
| `sl_first` | Records whether this device received the opening-event free reading (until November 30, 2026, one full tarot reading per logged-in account), so that the same device gives it only once even if you switch accounts. Expires after 1 year. |
| `sl_daily` | A value used for Card of the Day; holds the irreversibly converted account identifier of the logged-in account, the date, the chosen position, and the number of new draws made on this device that day. Expires after 2 days. |
| `sl_owner` | For confirming the Operator's own identity; created only on the Operator's device. Expires after 1 year. |
| `sl_sid` | Identifies your login session. Expires after 30 days, and ends at once when you log out. |
| `sl_oauth` | Checks that a Kakao or Google login was started in this browser. Expires after 10 minutes. |
| `sl_uid` [shown only if 별자리 인연 is live] | A random identifier that recognizes the constellation owner made on this device in 별자리 인연 without linking to an account. Expires after 1 year. |
| `sl_fid` [shown only if 별자리 인연 is live] | A random identifier that recognizes the device that took part as a friend. It is used to find again, on this device, a star that joined without logging in before November 11, 2026, and to prevent taking part again in the same round. It is also used so that a user who has not made a constellation sees the same lucky number on the same device all week, without logging in, when viewing this week's lucky number. Only a hash of this value is kept in storage. Expires after 1 year. |

- What you enter and your reading history are kept in browser storage, not in cookies.
- [Shown only if 별자리 인연 is live] Display information for 별자리 인연 and the lucky number (your sun sign, the last time you viewed a new star, this week's number) is also kept in browser storage. Date of birth is not kept.
- You can refuse to store cookies in your browser settings or delete stored cookies and site data. If you refuse, some functions may be hard to use, such as the daily-use count not being shown correctly or Card of the Day not being able to be opened again.

Google AdMob ads appear below the free result screens of the Android app. Personalized ads can be turned off in the device's Settings > Google > Ads, and in the European Economic Area, the United Kingdom and Switzerland you can change your consent in the app under My Info > Ad privacy settings.

**KakaoTalk sharing**
- Kakao's sharing script is loaded only when you press send via KakaoTalk. At that time the text to be shared (such as the name of the card drawn) and the service link are passed to Kakao, and Kakao's privacy policy applies.
- Questions, memos and birth information are not included in a share.

**Visit-statistics cookies (only if you allow them)** [shown while Google Analytics is in force]
- Visit-statistics information is transferred overseas to Google LLC (United States). The items transferred and the retention period are in the "Google LLC" note in section 4, Entrustment of processing and overseas transfer.
- Google Analytics is loaded only if you allow visit statistics, and at that time Google Analytics creates the cookies below. The cookies are stored on the domain shared by the app (starlog.yeolmaeapps.kr) and the guides (yeolmaeapps.kr), `.yeolmaeapps.kr`.

| Cookie | Purpose and lifetime |
|---|---|
| `_ga` | A random identifier that distinguishes this browser from other visitors. Expires up to 2 years after the last visit. |
| `_ga_<id>` (named from the Google Analytics measurement id) | Used to continue counting the same visit. Expires up to 2 years after the last visit. |

- In Google Analytics reports the Operator sees visit statistics such as which pages are viewed how much and where visitors come from. We use it with Google signals and ad personalization signals turned off, and do not use visit statistics for advertising.
- You can change your allow or refuse choice at any time in the notice shown at your first visit or in the visit-statistics setting below. If you refuse, Google Analytics is not loaded, nothing more is sent even from screens that have already loaded it, and this browser's visit-statistics cookies are deleted. Refusing does not limit your use of the service.
- The setting is stored in this browser, and the app and the guides ask separately. If you delete the browser's site data, we ask again.
- You can also delete or block cookies in your browser settings, but that alone may not stop visit statistics, so please refuse using the setting below. (The Korean page shows a visit-statistics setting control here; it is not part of the text.)

**Ad-measurement cookies (Meta pixel, only if you allow them)** [shown only if the Meta pixel is built in]
- To measure whether ads led to visits and payments, the Meta pixel is loaded only if you allowed both visit statistics and ad measurement.
- Recipient and country: Meta Platforms, Inc. (United States).
- Items transferred: the address of the page you visited (we do not send pages whose address contains share, invite or record numbers or payment information, or addresses carrying tags other than utm tags of promotional links and the Meta ad click number (fbclid)), the payment amount and currency when payment is completed, device and browser information, IP address, cookie identifiers, and time of visit.
- Time and method of transfer: sent directly from your browser to Meta when you view a page and when you complete payment. Questions, memos, birth information, reading content, and names or contact details are not sent.
- Retention period: Meta keeps it for the period set by Meta's data policy. The Operator sees only the totals in Meta's ads manager.
- The Meta pixel creates a cookie that distinguishes this browser (`_fbp`) and, if you came by clicking a Meta ad, a cookie that records that click (`_fbc`); both expire 90 days after the last visit.
- If you refuse in the visit-statistics setting above, the Meta pixel also sends nothing more and the `_fbp` and `_fbc` cookies are deleted. Refusing does not limit your use of the service.

**Ad cookies and behavioral information** [shown only if AdSense is configured]
- Google AdSense ads are placed on guide-article pages. Third-party ad businesses such as Google may use cookies to show ads based on your visits to this site and other sites.
- Behavioral information collected: web browsing history, records of ad impressions and clicks, and online identifiers such as cookies. The ad businesses collect it automatically when you open a guide-article page; the Operator does not receive or keep this information.
- The retention period and the way of processing follow the policies of the ad businesses. How Google uses information can be seen in "How Google uses information from sites or apps that use our services" (policies.google.com/technologies/partner-sites).
- Personalized ads can be turned off in Google Ad Settings (adssettings.google.com), and you may also block third-party cookies in your browser. Turning them off does not reduce the number of ads, and you see ads unrelated to your interests.
- Personalized ads from third-party ad businesses other than Google can also be turned off at www.aboutads.info.
- We do not run personalized advertising aimed at children under 14.

### 6. Your rights and how to exercise them

- You may at any time request access to, correction of, deletion of, and suspension of processing of your personal information.
- Records stored on your device can be deleted by yourself with "delete records" in My Info or by deleting the browser's site data.
- Readings kept in your account can be deleted in My Info, and withdrawal can also be done in My Info.
- [Shown only if 별자리 인연 is live] In 별자리 인연 the owner can delete stars directly and turn off ranking disclosure. To delete a whole constellation, or a star you left as a friend, please ask the privacy officer below.
- For requests about information the Operator keeps, make them to the privacy officer below and we will act without delay. You may also make a request through a legal representative or a person you have authorized.
- How to withdraw, what is deleted when you withdraw, and what remains are collected in the Account Deletion Guide (Korean page `/account-deletion` on the app host).

### 7. Children under 14

Starlog can be used only by people aged 14 or older and does not collect the personal information of children under 14. If we learn that information of a child under 14 has been processed, we destroy it at once. [Shown only if 별자리 인연 is live: We also check that you are 14 or older when you start 별자리 인연 or take part as a friend.]

### 8. Measures to ensure safety

- All communication is encrypted with HTTPS.
- Inputs of readings opened without logging in are not stored on the server unless you move them to your account, and readings kept in your account are stored encrypted with AES-256-GCM. We handle only the information that is truly needed, for example by handling the Kakao member number, Google account identifier and IP address only as values converted with a secret key.
- [Shown only if 별자리 인연 is live] The 별자리 인연 storage does not keep dates of birth, and friends' account identifiers and device identifiers are kept only as irreversibly converted values. When an invitation code is newly made, the old code is blocked at once.
- The Operator's cookies and reading-verification values are signed to prevent forgery.
- Secrets such as AI-provider API keys are kept separate from code and only on the server, and access is limited to the Operator.
- Security headers are used to prevent attacks such as secretly embedding this service in another site.

### 9. Privacy officer

| Item | Detail |
|---|---|
| Name | 최용우 |
| Title | Representative (대표) |
| Email | studioyeolmae.com@gmail.com |
| Phone | 010-8282-8837 |

(Values from `SITE.business`, `lib/config.ts:38-45`; the page prints only the channels that are filled in.)

### 10. Remedies for infringement of rights

If you need help with a privacy violation, you can apply for dispute resolution or advice to the bodies below.
- Personal Information Dispute Mediation Committee: 1833-6972 (www.kopico.go.kr)
- Personal Information Infringement Report Center: 118, no area code (privacy.kisa.or.kr)
- Supreme Prosecutors' Office: 1301, no area code (www.spo.go.kr)
- National Police Agency: 182, no area code (ecrm.police.go.kr)

### 11. Changes to this policy

When we change this policy, we announce it within the service from 7 days before it takes effect. This policy takes effect on [November 17, 2026 / October 31, 2026, see the effective date above].

---

## GAP NOTES (for the owner, not part of the policy)

This is not legal advice; it is a list of questions to take to a lawyer or privacy adviser. Each note says what the code does (with file:line) and what an English-language policy would usually need that the Korean original does not say. "Unverified" means I could not confirm it from the code in this pass.

**00. Which document the English page shows.** The 2026-12-07 English-site draft (`docs/i18n/review/en-legal-2026-12-07.md` §6) is the base for the English-page policy: Google-only login, Dodo, no ad cookies by default, no Meta. This 12-16 file is a faithful translation of the Korean policy. The owner should decide which one the English page shows.

**000. Left out of the body: ended opening-event retention item.** The Korean page has a retention item, shown only while the opening-event free reading runs (`page.tsx:508-510`), saying the record of receiving it (converted account identifier and time) is kept after withdrawal until the event ends, then destroyed without delay after `OPENING_LAST_DATE` (November 30, 2026). It is not shown on 2026-12-16 (`openingFreeOn`, `lib/config.ts:128`), so it is not translated in the body. The same applies to the opening-event top notice (`page.tsx:255-261`). The `sl_first` cookie row and the member-information item about the opening-event free reading are not conditional on that function, so they stay in the body.

**0. Existing English drafts.** `docs/i18n/review/en-legal-2026-12-07.md` (section 6, line 381 onward) is a separate English-site policy draft with open questions (C1, C2, C5, Q8 and others). This file is a plain translation of the Korean page; that file is the adapted one. They should be reconciled before anything is published. The live English page shows only a notice and no body (`app/(intl)/en/PolicyShell.tsx:9-17`, `app/(intl)/en/privacy/page.tsx:18-25`).

**1. English host not named.** The English site is served from starlog.studioyeolmae.com (`lib/i18n/enHost.ts:8`, from `NEXT_PUBLIC_EN_HOST`, whether set in production is unverified). The Korean text names only starlog.yeolmaeapps.kr and yeolmaeapps.kr and says analytics cookies sit on `.yeolmaeapps.kr` (`app/(ko)/privacy/page.tsx:593-594`). On the English host the cookie domain is the English host's registrable domain, studioyeolmae.com (`lib/analyticsConsent.ts:60-66`). The English policy needs the right host and cookie domain.

**2. Google Analytics on the English site.** It is mounted on English pages (`app/(intl)/en/layout.tsx:85-86`, `locale="en"`), measurement id `G-8X11ZGFZKY` (`lib/analytics.ts:10`), with Google signals and ad personalization signals off (`lib/analytics.ts:19`). The English banner asks Allow or Decline only while there is no stored choice (`components/seo/ConsentBanner.en.tsx:30`), and the English banner copy says data is kept up to 14 months (`lib/i18n/messages/en/consent.json`). Gaps: (a) **unverified:** the English policy page seems to have no visit-statistics setting control to change the choice later (the Korean page has `AnalyticsSetting`, `page.tsx:613`; none found in `app/(intl)/en/privacy/page.tsx` or by a search of `components/layout`; the English footer was not read in full); (b) English funnel events (`lib/analytics.en.ts`: lock_view, checkout_start, purchase, etc.) are not described in the Korean text. They carry a purchase value and order id as `transaction_id` (`lib/analytics.en.ts`, `trackEnPurchase`).

**3. Meta pixel is off on English pages.** `lib/analytics.en.ts` (header comment) and `components/seo/ConsentBanner.en.tsx:23-26` say the pixel stays off on English pages and that the English "Allow" does not cover it. The Korean policy's Meta section therefore should not be copied to the English policy unless that changes.

**4. Google AdSense / advertising cookies on English pages.** English ads are off unless the build sets `NEXT_PUBLIC_EN_ADS=1` and a valid publisher id (`lib/ads.ts:34` `enAdsConfig`; `lib/enFlags.ts:19`). They would appear only on English guide articles (`app/(intl)/en/guide/[slug]/page.tsx:89`). The Korean text on ad cookies (`page.tsx:630-648`) is for the Korean guide host. Gaps if English ads are turned on: (a) the English policy needs its own ad-cookie and behavioral-information section, naming Google as a third-party vendor and linking Google's ad settings and opt-out pages; (b) the English banner names Google Analytics only (`ConsentBanner.en.tsx:23-25`), and **unverified:** I found no consent-management (CMP/TCF) code for ads on the English web pages. The searches for googlefc, funding-choices, __tcfapi and userMessagingPlatform partly timed out (the `app/(intl)` one did, and the `components` one too), and the hits they did return were unrelated files, so absence is not confirmed; (c) for visitors in the EEA, UK and Switzerland, Google's ad policies are generally understood to require a certified consent-management platform before personalized ads, and the Korean page says the Android app does this for AdMob (`page.tsx:165-166`) but nothing equivalent is documented for web ads. Please check Google's current requirements.

**5. Dodo Payments for overseas purchases.** English sales run through a provider chosen by `STARLOG_INTL_PROVIDER` (`lib/pay/mode.ts:109-112`), with Dodo built (`lib/pay/providers/dodoClient.ts`, `lib/pay/dodoOrders.ts`); whether English sales are open is a runtime setting (`STARLOG_INTL_PAY`, `lib/pay/mode.ts:98-105`) and is unverified. The repo's own notes say "Dodo Payments is your Merchant of Record" (`docs/ops/dodo-api-notes.md:26`; `docs/runbook-payments.md:204`). The code sends Dodo no buyer name or email (`dodoClient.ts:7-8`), but Dodo itself collects payment details at its checkout. The existing draft (`docs/i18n/review/en-legal-2026-12-07.md:521`) lists card details as collected, and leaves "billing address and email address" in brackets as unconfirmed (its item C5); I did not confirm it in code, so what Dodo collects beyond card details is unverified. The Korean policy lists only Toss Payments (`page.tsx:128-136`) and Google Play (`page.tsx:140-153`). The English policy needs: Dodo named as merchant of record and separate controller of the checkout data, what we send it, what we receive, its privacy notice link, its country (unverified), and USD amounts.

**6. EU and UK visitors (GDPR, UK GDPR).** The Korean text is built on Korea's Personal Information Protection Act and does not say: (a) the controller's identity and contact for EU/UK purposes, and whether an EU/UK representative or data protection officer is required (the only contacts are the officer's email and phone, `page.tsx:686-695`); (b) a legal basis for each purpose (consent, contract, legitimate interests, legal obligation); (c) the rights list: the Korean text gives access, correction, deletion and suspension of processing (`page.tsx:654`), while GDPR also names restriction, portability, objection, withdrawing consent and the right to complain to a supervisory authority; the only complaint bodies are Korean (`page.tsx:700-703`); (d) the transfer mechanism for sending EU/UK data to Korea and to the US (Anthropic, Cloudflare, Google): whether those vendors rely on standard contractual clauses or a data-privacy framework is unverified; (e) special-category risk: question text may reveal health, relationship or beliefs, and I did not assess this; (f) automated decision-making statement; (g) consent for non-essential cookies before they are set: analytics loads only after "granted" (`lib/analyticsConsent.ts:7-9` header comment; GA loader in `components/seo/GoogleAnalytics.tsx`), which fits, but the English page lacks a withdrawal control (note 2a).

**7. California (CCPA/CPRA) and other US states.** Not covered: categories of personal information collected and disclosed in the last 12 months, whether anything is "sold" or "shared" (relevant only if English ads or the Meta pixel are on), the right to know, delete, correct and opt out, Global Privacy Control handling, non-discrimination, and how to submit a request. Whether the Operator meets any state's business thresholds is unverified.

**8. Canada and Australia.** Not covered: a plain statement of overseas disclosure and who is accountable for it (PIPEDA; Australian Privacy Principle 8), how to access and correct data, and the complaint route to the Office of the Privacy Commissioner of Canada or the Office of the Australian Information Commissioner. Applicability is unverified.

**9. Children.** The Korean text sets the age at 14 (`page.tsx:663-667`). Other regions use other ages (13 in the US under COPPA; 13 to 16 in EU member states, set by each country). Unverified how the English site checks age (the Korean page cites a stored "14 or older" confirmation time at login, `page.tsx:377`).

**10. Data the English site has that the Korean page does not mention.** The launch-notify email form (`lib/enFlags.ts:13` `enNotify`) is covered in the existing draft (`docs/i18n/review/en-legal-2026-12-07.md:185`; **unverified:** I read that line only through a text search, not the whole section) but not in the Korean policy. English sign-in is Google only (`app/(intl)/en/login/page.tsx:34`, GoogleFirstPanel), while the Korean policy covers Kakao and Google. The English currency follows the provider build setting: dollars through Dodo, won through Toss (`lib/intlPrice.ts:22-25`), so if Toss were chosen for English, Toss would need an English entry too.

**11. Korean-law retention rules applied to overseas buyers.** The 5-year and 3-year retention of payment and dispute records is stated under the Korean e-commerce act (`page.tsx:507`). Whether the same periods and a merchant-of-record arrangement (note 5) change what the Operator itself keeps for English orders is unverified.

**12. Effective date and versioning.** The English page would need its own date and a change-notice rule. The Korean page's date depends on whether a Meta pixel id is built in (`lib/legal.ts:179`), which would also change the date shown on the English page (`app/(intl)/en/privacy/page.tsx:22-23`) even though the pixel is off on English pages (note 3).

**13. Items translated with product names kept as in the Korean source.** 열매스튜디오, 스타로그 (Starlog), 별자리 인연, 지금의 한 장, 오늘의 한 장, 켈틱 크로스 10장, 프리미엄 궁합, 2027 신년운세. Official English product names (if any) are in the English message files and should be matched before publishing; I did not look them up.
