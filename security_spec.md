# Security Specification — SIKAP DANDER

## 1. Data Invariants
1. Hanya akun Google terverifikasi (`email_verified == true`) yang terdaftar di `users/{email}` dengan `status == 'active'` (atau admin bootstrap) yang boleh mengakses aplikasi maupun endpoint `/api/ai/*`.
2. Hanya admin yang dapat membuat, menghapus, menonaktifkan akun, atau mengubah `name`, `nip`, `division`, `role`, dan `status`.
3. User biasa hanya dapat membaca profil `users/{email}` miliknya sendiri dan hanya boleh mengubah `position`, `positionNote`, `hasSignature`, `uid`, serta `updatedAt`.
4. `userProfiles/{email}` (tanda tangan PNG & paragraf kustom) dan `userReports/{email}/months/{period}` (isi laporan, kegiatan, tautan Google Drive) bersifat privat **hanya untuk pemiliknya**; bahkan admin tidak dapat membaca atau mengubah milik user lain.
5. `reportStatuses/{statusId}` hanya menyimpan status agregat (`belum`, `sebagian`, `lengkap`, `completedCount`, `completedValues`) tanpa isi kegiatan, foto, atau tautan Drive.
6. Semua timestamp (`createdAt`, `updatedAt`) wajib menggunakan `request.time`.

## 2. The "Dirty Dozen" Rejected Payloads
1. **Unverified Admin Spoof**: Token dengan `email == admin` tetapi `email_verified == false` mencoba menulis `users/*`.
2. **Self-Role Escalation**: User aktif mencoba `update` `users/{ownEmail}` dengan field `role: 'admin'`.
3. **Self-Reactivation**: User `inactive` mencoba mengubah `status: 'active'` pada `users/{ownEmail}`.
4. **NIP/Name Tampering**: User biasa mencoba mengubah `nip` atau `name` miliknya sendiri.
5. **Admin Snooping Report**: Admin mencoba `get`/`list` `userReports/{otherEmail}/months/2026-12`.
6. **Admin Snooping Signature**: Admin mencoba `get` `userProfiles/{otherEmail}`.
7. **Cross-User Report Write**: User A mencoba menulis `userReports/{userB}/months/2026-12`.
8. **Shadow Field Injection**: Payload `users/{email}` menyertakan field tak dikenal `isSuperAdmin: true`.
9. **ReportStatus Leak Injection**: Payload `reportStatuses/{id}` menyertakan field `driveMonthFolderUrl` atau `activities`.
10. **Invalid Period / ID Poisoning**: Membuat `userReports/{ownEmail}/months/invalid_period_1500chars`.
11. **Fake Timestamp Injection**: Menyertakan `updatedAt` lama dari klien alih-alih `request.time`.
12. **Non-Admin Institution Tampering**: User biasa mencoba mengubah `appConfig/institution` (logo Jawa Timur).
