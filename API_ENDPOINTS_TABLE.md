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
