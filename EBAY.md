<div dir="rtl">

# חיבור eBay

eBay אוסרת על סוכני AI ועל תוכנות להיכנס לאתר שלה, ולכן הדפים שלה לא נפתחים כאן. הדרך הרשמית היא ה-Browse API, עם מפתחות שמקבלים בחינם. החיבור כבר בנוי וכבוי, והוא מתחיל לעבוד כששני המפתחות נשמרים.

העמודים נבדקו ב-24 בדצמבר 2026.

## לפני שמתחילים: מה לא בטוח

- **ייתכן ש-eBay לא תאשר.** [דף הדרישות](https://developer.ebay.com/api-docs/buy/static/buy-requirements.html) אומר ששימוש אמיתי ב-Buy APIs מיועד לשותפים ודורש אישור. מצד שני, [מפתח אחד תיעד בנובמבר 2026](https://github.com/kt31229/unified-marketplace-search/issues/12) שמפתחות של אדם פרטי עבדו מיד, עם 5,000 חיפושים ביום. לכן מנסים קודם את הדרך הקצרה (חלק א), וממשיכים לחלק ב רק אם יש סירוב.
- הרישום חינם. אם מופיעה בקשה לתשלום, עוצרים.

## חלק א: חשבון ומפתחות

### 1. חשבון מפתחים

1. נכנסים ל[עמוד ההרשמה](https://developer.ebay.com/signin?tab=register).
2. ממלאים שם משתמש, סיסמה ואימייל, ואת האימייל שוב לאימות. אם יש אימייל עסקי, eBay מעדיפה אותו.
3. אם יש בחירה בין אדם פרטי לעסק, בוחרים מה שנכון. לא רושמים חברה שלא קיימת.
4. קוראים ומאשרים את [הסכם הרישיון](https://developer.ebay.com/join/api-license-agreement), ולוחצים **Join**.
5. מחכים לאימייל אישור, בדרך כלל יום עסקים אחד.

### 2. מפתחות

1. נכנסים ל-[Application Keys](https://developer.ebay.com/my/keys).
2. כותבים שם לאפליקציה, למשל `card-release-watch`. לא כותבים שם שיש בו eBay.
3. בעמודה **Production** (לא Sandbox) לוחצים **Create a keyset**.
4. בהתחלה יופיע שהמפתחות כבויים. זה תקין, והשלב הבא מפעיל אותם.

### 3. הודעות על מחיקת חשבונות

eBay מחייבת כל אפליקציה לקבל הודעה כשמשתמש מוחק חשבון, או להצהיר שהיא לא שומרת נתונים.

1. ליד ה-App ID לוחצים **Notifications**, ובוחרים **Marketplace Account Deletion**.
2. מעבירים את **Not persisting eBay data** ל-On, ולוחצים **Confirm**.
3. ב-**Exemption reason** בוחרים את האפשרות שאומרת שהאפליקציה לא שומרת נתונים של eBay.
4. ב-**Additional information** מדביקים את הטקסט הזה. הוא מתאר במדויק מה החיבור עושה:

<div dir="ltr">

```
The application searches public Buy It Now listings of two trading card games through the Browse API.
It does not request, store or log any eBay user data: seller fields in the response are discarded.
Public listing data (title, price, condition, country, shipping cost, link) is never shown when
older than six hours. Each run, about every three hours, overwrites or deletes the previous
listings. No history of eBay listings is kept.
```

</div>

5. לוחצים **Submit**. צריכה להופיע ההודעה **Exemption Enabled**.

אם אף אחת מהאפשרויות לא מתאימה לטקסט הזה, עוצרים ושואלים. eBay כותבת שמידע לא נכון עלול להביא לסגירת החשבון.

### 4. שמירת המפתחות

המפתחות נשמרים רק ב-[Secrets של המאגר](https://github.com/Almogma/NT/settings/secrets/actions). GitHub מצפין אותם ולא מציג אותם שוב. לא שולחים אותם בצ'אט, באימייל או בצילום מסך, ולא כותבים אותם בקובץ.

בכל פעם לוחצים **New repository secret**:

| שם ה-secret | מה מעתיקים מהעמודה Production |
|---|---|
| `EBAY_CLIENT_ID` | **App ID (Client ID)** |
| `EBAY_CLIENT_SECRET` | **Cert ID (Client Secret)** |

את ה-Dev ID לא צריך. אם מפתח נחשף, מחליפים את ה-Cert ID באותו עמוד ומעדכנים את ה-secret.

### 5. בדיקה

מחכים להרצה הבאה של הניטור (כחצי שעה), או פותחים את [Monitor](https://github.com/Almogma/NT/actions/workflows/monitor.yml) ולוחצים **Run workflow**. האתר יציג אחת מאלה:

- **מודעות עם שעת הקריאה:** הכול עובד, ואין צורך בחלק ב.
- **eBay לא קיבלה את המפתחות:** בדרך כלל הועתק מפתח מ-Sandbox, או שההצהרה בשלב 3 לא נשמרה.
- **eBay עוד לא אישרה חיפוש:** ממשיכים לחלק ב.

## חלק ב: רק אם eBay דורשת אישור

1. נרשמים ל-[eBay Partner Network](https://partnernetwork.ebay.com/). זה חינם, ודורש חשבון eBay רגיל במצב תקין. כתובת האתר: `https://almogma.github.io/NT/`.
2. ממלאים שם את הבקשה ל-Buy API. eBay כותבת שהיא עונה בתוך 10 ימי עסקים, ושאין הבטחה לאישור. אחרי האימייל הראשון שלהם צריך לשלוח גם תרשים של המסכים ושל זרימת הנתונים. אפשר לבקש ממני להכין אותם.
3. אם הבקשה אושרה, פותחים [פנייה לתמיכה](https://developer.ebay.com/my/support/tickets) בכותרת `Buy API Production Access (שם המשתמש שלך ב-eBay)`, ומצרפים את אימייל האישור.
4. באותו עמוד, בלשונית **App Check**, מבקשים **Application Growth Check**. גם זה חינם.
5. ייתכן ש-eBay תשלח חוזה לחתימה. זו התחייבות משפטית, ולכן כדאי לקרוא אותו לפני שחותמים.

מה לכתוב בבקשה:

<div dir="ltr">

```
What the application does
A free, public website that follows two trading card games of Bandai (Naruto and One Piece).
It would show public Buy It Now listings of sealed products on a separate eBay page, and send the
visitor to the listing on eBay to buy. There is no checkout, bidding or automatic purchase.

API and calls
Browse API, item_summary/search only, with an application token.
About 110 searches every three hours, by name and by barcode, roughly 900 calls a day, on eight
eBay sites.

Data handling
Title, price, condition, country, shipping cost and link are shown with the time they were read.
Listings are replaced about every three hours and never shown when older than six hours.
They are kept apart from other shops, are not compared with them, and are not used for price
suggestions, statistics or training. Seller data is discarded and never stored.
```

</div>

**חשוב:** הסכם השותפים אוסר להכניס את נתוני התוכנית (כמו דוחות עמלות) למודל AI בלי אישור בכתב. אם נרשמים, לא מדביקים כאן דוחות משם.

## מה החיבור עושה ולא עושה

- מחפש מוצרים סגורים, לפי שם ולפי ברקוד, בשמונה אתרים של eBay, כל שלוש שעות בערך, ובודק אילו מודעות נשלחות לישראל.
- לא שומר שום פרט על המוכר. לכן גם אין למודעות האלה ציון אמינות, והן לעולם לא יסומנו כהזדמנות חמה.
- לא משווה את המודעות לחנויות אחרות ולא למחיר הרשמי, ולא שומר היסטוריית מחירים. הרישיון של eBay אוסר על השוואה כזאת בתצוגה, ועל הצעת מחירים לפי המודעות שלה.
- לא מציג מודעה שנקראה לפני יותר משש שעות. כל קריאה מחליפה את הקודמת, והמודעות לא נשמרות בהיסטוריה של המאגר, בדוחות או ביומן ההרצות.
- לא קונה, לא מציע מחיר ולא כותב למוכרים.

**להפסקה:** מוחקים את שני ה-secrets. בהרצה הבאה המודעות נמחקות מהאתר.

</div>
