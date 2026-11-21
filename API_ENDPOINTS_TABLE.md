# MindBloom Specialist Portal — Postman Operations Table

كل الـ 34 request الموجودين في `postman/MindBloom-Specialist.postman_collection.json`.

> كل الـ endpoints محتاجة `Authorization: Bearer {{token}}` إلا `GET /` و`GET /api/health` و`POST /auth/login`.

| # | المجموعة | نوع العملية | Method | Endpoint | Body / Query | ملاحظة |
|---|---|---|---|---|---|---|
| 1 | Public | Health / Read | `GET` | `{{baseUrl}}/` | — | رسالة ترحيب عامة |
| 2 | Public | Health / Read | `GET` | `{{baseUrl}}/api/health` | — | Health check عام |
| 3 | Authentication | Auth / Create token | `POST` | `{{baseUrl}}/api/v1/auth/login` | `{ email, password }` | بيحفظ الـ JWT في `{{token}}` |
| 4 | Authentication | Read / Auth | `GET` | `{{baseUrl}}/api/v1/auth/me` | — | بيانات الـ specialist الحالي |
| 5 | Dashboard | Read | `GET` | `{{baseUrl}}/api/v1/specialist/dashboard` | — | الملخص + upcoming متفلتر بالـ consent |
| 6 | Bookings | Read / List | `GET` | `/api/v1/specialist/bookings` | — | كل الحجوزات |
| 7 | Bookings | Read / Filter | `GET` | `/api/v1/specialist/bookings?status=PENDING` | `status=PENDING` | فلترة بالحالة |
| 8 | Bookings | Read / Detail | `GET` | `/api/v1/specialist/bookings/{{bookingId}}` | — | تفاصيل حجز |
| 9 | Bookings | Update / Approve | `POST` | `/api/v1/specialist/bookings/{{pendingBookingId}}/approve` | — | approve + فحص تعارض + قبول proposal |
| 10 | Bookings | Update / Reject | `POST` | `/api/v1/specialist/bookings/{{rejectBookingId}}/reject` | `{ reason }` | تخزين سبب الرفض |
| 11 | Bookings | Update / Reschedule | `POST` | `/api/v1/specialist/bookings/{{pendingBookingId}}/propose-time` | `{ proposedAt, note }` | إنشاء proposal حالة `PENDING` |
| 12 | Bookings | Update / Complete | `POST` | `/api/v1/specialist/bookings/{{confirmedBookingId}}/complete` | `{ note }` | بيخزّن `completedAt` + `completionNote` |
| 13 | Telehealth | Read / Create room | `GET` | `/api/v1/specialist/bookings/{{bookingId}}/meeting` | — | `domain`, `roomName`, `jwt`, `joinUrl` |
| 14 | Bookings | Read / Calendar | `GET` | `/api/v1/specialist/calendar` | — | تقويم الشهر الحالي |
| 15 | Bookings | Read / Calendar | `GET` | `/api/v1/specialist/calendar?from={{fromDate}}&to={{toDate}}` | `from`, `to` | تقويم بمدى محدد |
| 16 | Patients | Read / List | `GET` | `/api/v1/specialist/patients` | — | أطفال مصرّح لهم بس |
| 17 | Patients | Read / Detail | `GET` | `/api/v1/specialist/patients/{{childId}}` | — | ملف طفل |
| 18 | Patients | Read / Clinical record | `GET` | `/api/v1/specialist/patients/{{childId}}/clinical-record` | — | milestones / observations / assessments / triage / notes |
| 19 | Notes | Read / List | `GET` | `/api/v1/specialist/patients/{{childId}}/notes` | — | ملاحظات الطفل + بيانات الحجز |
| 20 | Notes | Create | `POST` | `/api/v1/specialist/patients/{{childId}}/notes` | `{ content, bookingId, recommendation }` | بيحفظ `{{noteId}}` |
| 21 | Activities | Read / List | `GET` | `/api/v1/specialist/activities` | — | الأنشطة غير المسحوبة بس |
| 22 | Activities | Create | `POST` | `/api/v1/specialist/patients/{{childId}}/activities` | `{ title, instructions, category, mediaReference, durationMinutes, frequency, dueDate, status, source }` | بيحفظ `{{activityId}}` |
| 23 | Activities | Update | `PATCH` | `/api/v1/specialist/activities/{{activityId}}` | `{ status, title }` | `status: COMPLETED` بيضبط `completedAt` |
| 24 | Activities | Update / Retract | `POST` | `/api/v1/specialist/activities/{{activityId}}/retract` | — | بيحوّل الحالة لـ `RETRACTED` |
| 25 | Profile | Read | `GET` | `/api/v1/specialist/profile` | — | بيانات البروفايل |
| 26 | Profile | Update | `PATCH` | `/api/v1/specialist/profile` | `{ phone, bio }` | تحديث جزئي |
| 27 | Availability | Read / List | `GET` | `/api/v1/specialist/availability` | — | كل الأوقات |
| 28 | Availability | Replace / Update | `PUT` | `/api/v1/specialist/availability` | `{ slots: [{ dayOfWeek, startTime, endTime }, ...] }` | استبدال كل الـ slots؛ مسموح بأكتر من slot في اليوم |
| 29 | Availability | Create | `POST` | `/api/v1/specialist/availability` | `{ dayOfWeek, startTime, endTime, status }` | بيحفظ `{{slotId}}`؛ منع overlap |
| 30 | Availability | Update | `PATCH` | `/api/v1/specialist/availability/{{slotId}}` | `{ endTime, status }` | تعديل slot مفرد |
| 31 | Availability | Delete | `DELETE` | `/api/v1/specialist/availability/{{slotId}}` | — | حذف slot مفرد |
| 32 | Privacy | Read / Negative check | `GET` | `/api/v1/specialist/patients/{{revokedChildId}}/clinical-record` | — | متوقع `403 CONSENT_REQUIRED` |
| 33 | Privacy | Read / Negative check | `GET` | `/api/v1/specialist/patients/{{pendingChildId}}/clinical-record` | — | متوقع `403 NO_ELIGIBLE_APPOINTMENT` |
| 34 | Privacy | Read / Negative check | `GET` | `/api/v1/specialist/bookings/{{revokedBookingId}}/meeting` | — | متوقع `403 CONSENT_REQUIRED` |

## ملخص حسب نوع العملية

| نوع العملية | العدد | مثال |
|---|---:|---|
| Read / List / Detail / Filter | 17 | `GET /patients`, `GET /bookings/:id` |
| Create | 4 | Login، ملاحظة، نشاط، slot |
| Update (PATCH / PUT / POST-action) | 10 | approve، reject، propose، complete، retract، profile، slot |
| Delete | 1 | `DELETE /availability/:id` |
| Health / Auth | 2 | `GET /`, `GET /api/health` |
| Privacy negative checks | 3 | الـ 403 tests |

## ملفات Postman المرتبطة

- `postman/MindBloom-Specialist.postman_collection.json` — 9 folders، 34 request
- `postman/MindBloom-Local.postman_environment.json` — 17 environment variable

---

# MindBloom Mother Portal — Postman Operations Table

كل الـ 50 request الموجودين في `postman/MindBloom-Mother.postman_collection.json`.

> الـ endpoints العامة (Register / Login / Health) لا محتاجة توكن. باقي الـ mother endpoints محتاجة `Authorization: Bearer {{motherToken}}`. الـ negative tests بتستخدم `{{secondMotherToken}}` أو `{{specialistToken}}`.

| # | المجموعة | نوع العملية | Method | Endpoint | Body / Query | ملاحظة |
|---|---|---|---|---|---|---|
| 1 | Public | Health / Read | `GET` | `{{baseUrl}}/` | — | رسالة ترحيب عامة |
| 2 | Public | Health / Read | `GET` | `{{baseUrl}}/api/health` | — | Health check عام |
| 3 | Mother Auth | Auth / Create token | `POST` | `/api/v1/auth/mother/register` | `{ fullName, email, password, phone }` | بيحفظ `{{motherToken}}` + `{{motherId}}` |
| 4 | Mother Auth | Auth / Create token | `POST` | `/api/v1/auth/mother/login` | `{ email, password }` | بيحفظ `{{motherToken}}` + `{{motherId}}` |
| 5 | Mother Auth | Auth / Create token | `POST` | `/api/v1/auth/mother/login` | `{ email: secondMotherEmail, password }` | بيحفظ `{{secondMotherToken}}` للـ isolation tests |
| 6 | Mother Auth | Read / Auth | `GET` | `/api/v1/auth/mother/me` | — | بيانات الأم الحالية بدون `passwordHash` |
| 7 | Mother Auth | Auth / Negative | `POST` | `/api/v1/auth/mother/login` | كلمة سر غلط | متوقع `401 INVALID_CREDENTIALS` |
| 8 | Children | Read / List | `GET` | `/api/v1/mother/children` | — | أطفال الأم بس + `age` محسوب |
| 9 | Children | Create | `POST` | `/api/v1/mother/children` | `{ fullName, birthDate, gender, photoUrl }` | بيحفظ `{{newChildId}}` و `{{childId}}` |
| 10 | Children | Read / Detail | `GET` | `/api/v1/mother/children/{{childId}}` | — | تفاصيل طفل + `_count` |
| 11 | Children | Update | `PATCH` | `/api/v1/mother/children/{{childId}}` | `{ firstName, gender }` | تحديث جزئي |
| 12 | Children | Read / Negative | `GET` | `/api/v1/mother/children/{{secondMotherChildId}}` | — | متوقع `404 NOT_FOUND` |
| 13 | Children | Delete | `DELETE` | `/api/v1/mother/children/{{newChildId}}` | — | بس لو مفيش dependent records |
| 14 | Milestones | Read / List | `GET` | `/api/v1/mother/milestones` | — | الـ catalog العام |
| 15 | Milestones | Read / Filter | `GET` | `/api/v1/mother/milestones?domain=LANGUAGE&ageMonths=48&search=words` | `domain`, `ageMonths`, `search` | فلترة الـ catalog |
| 16 | Milestones | Read / Child | `GET` | `/api/v1/mother/children/child-1/milestones` | — | إنجازات الطفل + `summary` |
| 17 | Milestones | Update / Upsert | `PUT` | `/api/v1/mother/children/child-1/milestones/{{milestoneId}}` | `{ achieved, achievedAt, notes }` | تحديد تاريخ الإنجاز |
| 18 | Milestones | Update / Upsert | `PATCH` | `/api/v1/mother/children/child-1/milestones/{{milestoneId}}` | `{ achieved: false }` | إلغاء الإنجاز |
| 19 | Observations | Create | `POST` | `/api/v1/mother/children/child-1/observations` | `{ category, content, observedAt }` | بيحفظ `{{observationId}}` |
| 20 | Observations | Read / List | `GET` | `/api/v1/mother/children/child-1/observations?category=SOCIAL&page=1&limit=10` | `category`, `from`, `to`, `page`, `limit` | الأحدث أولاً + pagination |
| 21 | Observations | Read / Detail | `GET` | `/api/v1/mother/observations/{{observationId}}` | — | تفاصيل ملاحظة |
| 22 | Observations | Read / Negative | `GET` | `/api/v1/mother/observations/{{observationId}}` | `secondMotherToken` | متوقع `404 NOT_FOUND` |
| 23 | Specialists | Read / List | `GET` | `/api/v1/mother/specialists` | — | دليل عام بدون بيانات حساسة |
| 24 | Specialists | Read / Filter | `GET` | `/api/v1/mother/specialists?specialty=Speech&page=1&limit=20` | `specialty`, `search`, `verificationStatus` | فلترة بالتخصص |
| 25 | Specialists | Read / Detail | `GET` | `/api/v1/mother/specialists/spec-1` | — | البروفايل + `availability` |
| 26 | Specialists | Read / Slots | `GET` | `/api/v1/mother/specialists/spec-1/slots?from={{slotsFrom}}&to={{slotsTo}}&durationMinutes=30` | `from`, `to`, `durationMinutes` | بيحفظ أول slot في `{{slotStartAt}}` |
| 27 | Appointments | Create | `POST` | `/api/v1/mother/appointments` | `{ childId, specialistId, scheduledAt: {{slotStartAt}}, durationMinutes, consultationType, reason }` | بيحفظ `{{appointmentId}}`؛ منع double booking |
| 28 | Appointments | Create / Negative | `POST` | `/api/v1/mother/appointments` | نفس الـ slot | متوقع `409 BOOKING_CONFLICT` |
| 29 | Appointments | Read / List | `GET` | `/api/v1/mother/appointments/upcoming` | — | الحجوزات النشطة المستقبلية بس |
| 30 | Appointments | Read / History | `GET` | `/api/v1/mother/appointments/history?page=1&limit=10` | `page`, `limit` | الأحدث أولاً + pagination |
| 31 | Appointments | Read / Detail | `GET` | `/api/v1/mother/appointments/{{appointmentId}}` | — | specialist + child + proposals |
| 32 | Appointments | Read / Negative | `GET` | `/api/v1/mother/appointments/{{appointmentId}}` | `secondMotherToken` | متوقع `404 NOT_FOUND` |
| 33 | Appointments | Cancel | `POST` | `/api/v1/mother/appointments/{{appointmentId}}/cancel` | `{ reason }` | بيضبط `CANCELLED` + `cancelledAt` |
| 34 | Appointments | Cancel / Negative | `POST` | `/api/v1/mother/appointments/{{appointmentId}}/cancel` | `{ reason }` | متوقع `409 INVALID_BOOKING_STATE` |
| 35 | Consent | Auth (specialist) | `POST` | `/api/v1/auth/login` | `{ specialistEmail, specialistPassword }` | بيحفظ `{{specialistToken}}` لاختبار الـ revoke |
| 36 | Consent | Read / List | `GET` | `/api/v1/mother/children/child-1/consents` | — | كل الـ consents including revoked |
| 37 | Consent | Create | `POST` | `/api/v1/mother/children/child-1/consents` | `{ specialistId: spec-4 }` | بيحفظ `{{consentId}}` |
| 38 | Consent | Create / Negative | `POST` | `/api/v1/mother/children/child-1/consents` | `{ specialistId: spec-4 }` | متوقع `409 CONSENT_ALREADY_ACTIVE` |
| 39 | Consent | Revoke | `DELETE` | `/api/v1/mother/children/child-1/consents/{{consentId}}` | — | `isActive=false` + `revokedAt` |
| 40 | Consent | Revoke | `DELETE` | `/api/v1/mother/children/child-1/consents/consent-1` | — | إلغاء consent الأخصائي الأساسي |
| 41 | Consent | Read / Negative | `GET` | `/api/v1/specialist/patients/child-1/clinical-record` | `specialistToken` | متوقع `403 CONSENT_REQUIRED` فوراً |
| 42 | Consent | Create / Restore | `POST` | `/api/v1/mother/children/child-1/consents` | `{ specialistId: spec-1 }` | إعادة تفعيل consent الأخصائي |
| 43 | Consent | Read / Restore check | `GET` | `/api/v1/specialist/patients/child-1/clinical-record` | `specialistToken` | متوقع `200` بعد الإعادة |
| 44 | Consent | Create / Negative | `POST` | `/api/v1/mother/children/child-1/consents` | `secondMotherToken` | متوقع `404 NOT_FOUND` |
| 45 | Activities | Read / List | `GET` | `/api/v1/mother/activities?page=1&limit=20` | `status`, `category`, `childId`, `page`, `limit` | كل مهام أطفال الأم |
| 46 | Activities | Read / Child | `GET` | `/api/v1/mother/children/child-1/activities?page=1&limit=20` | `status`, `category`, `page`, `limit` | مهام طفل واحد |
| 47 | Activities | Read / Detail | `GET` | `/api/v1/mother/activities/assignment-2` | — | بيحفظ `{{assignmentId}}` |
| 48 | Activities | Complete | `POST` | `/api/v1/mother/activities/assignment-2/complete` | — | `COMPLETED` + `completedAt` |
| 49 | Activities | Complete / Idempotent | `POST` | `/api/v1/mother/activities/assignment-2/complete` | — | متوقع `200` (idempotent) |
| 50 | Activities | Complete / Negative | `POST` | `/api/v1/mother/activities/assignment-2/complete` | `secondMotherToken` | متوقع `404 NOT_FOUND` |

## ملخص Mother Portal حسب نوع العملية

| نوع العملية | العدد | مثال |
|---|---:|---|
| Read / List / Detail / Filter | 20 | `GET /children`, `GET /specialists/:id/slots` |
| Create | 10 | Register، login، observation، booking، consent |
| Update (PATCH / PUT / POST-action) | 12 | milestone، cancel، complete، re-grant |
| Delete | 3 | child، consent ×2 |
| Privacy / ownership negative checks | 7 | `404` cross-mother، `409` conflict، `403` consent |
| Health | 2 | `GET /`, `GET /api/health` |

## ملفات Postman الإضافية

- `postman/MindBloom-Mother.postman_collection.json` — 9 folders، 50 request
- `postman/MindBloom-Mother.postman_environment.json` — 29 environment variable
- التفاصيل الكاملة: `MOTHER_API_DOCUMENTATION.md`
