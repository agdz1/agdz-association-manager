# بناء نسخة سطح المكتب Windows (.exe) والنسخة المحمولة (Portable)

تم تضمين حزم **Electron** و **electron-builder** وإعداد أيقونة الجمعية الرسمية (`electron/icon.ico` و `electron/icon.png`) ومسارات التشغيل دون إنترنت بالكامل داخل المشروع.

> **ملاحظة حول بيئة البناء:** إنشاء ملفات Windows التنفيذية (`Setup .exe` و `Portable .exe`) يتطلب تشغيل الأمر على نظام **Windows** (أو عبر مشغّل بناء Windows مثل GitHub Actions `windows-latest`)، لأن البيئة السحابية هنا تعمل على Linux معزول ولا تشغّل أدوات بناء NSIS الخاصة بـ Windows.

## خطوات التوليد على جهاز Windows

1. نزّل المشروع على حاسوب Windows (يجب توفر **Node.js 20+**).
2. داخل مجلد المشروع، شغّل:
   ```bash
   npm install
   npm run desktop:build:win
   ```
3. أو لبناء النسخة المحمولة فقط:
   ```bash
   npm run desktop:build:portable
   ```

ستجد الملفات الجاهزة داخل مجلد `release/`:
- `Agdz-Association-Setup-1.0.0.exe` (برنامج تثبيت كامل على Windows)
- `Agdz-Association-Portable-1.0.0.exe` (نسخة محمولة تعمل مباشرة من مفتاح USB دون تثبيت ودون إنترنت)
