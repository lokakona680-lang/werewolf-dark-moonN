# Werewolf: Dark Moon — المرحلة 1
## مكان الملفات (كلها بنفس الشكل داخل المجلد)
app/ (واجهة Next.js) · lib/ (Supabase) · server/src/ (المحرك + الغرف + Socket.IO) · supabase/schema.sql · .env.example
## التشغيل من iPhone (بدون كمبيوتر)
1. ارفع المجلد إلى GitHub (Upload files من Safari) ثم افتح Codespaces من الصفحة.
2. في Supabase: أنشئ مشروعاً > SQL Editor > الصق supabase/schema.sql > Run. انسخ URL و anon key و service_role key.
3. في Codespaces: انسخ .env.example إلى .env وعبّئه، ثم: npm install && npm test
4. شغّل الخادم: npm run server  — وفي طرفية ثانية: npm run dev
5. للنشر: الخادم على Render (Web Service: npm run server) والواجهة على Vercel، مع نفس المتغيرات.
## الحالة
مُختبر: المحرك + الغرف (13 اختباراً). غير مُختبر هنا: next build وSocket.IO مع Supabase الحقيقي (الشبكة معطلة في بيئتي).

## ما يحتاج مفاتيح/إعدادات
| الملف/المكان | المتغير | من أين |
|---|---|---|
| Vercel (الواجهة) | NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase > Project Settings > API |
| Vercel (الواجهة) | NEXT_PUBLIC_SERVER_URL | رابط الخادم على Render |
| Render (الخادم) | SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (سري، لا يوضع في الواجهة أبداً) | نفس الصفحة |
| Render (الخادم) | CLIENT_ORIGIN | رابط Vercel |
## النشر
- Render: New > Blueprint > اختر المستودع (يقرأ render.yaml) وأدخل المتغيرات الثلاثة.
- Vercel: Import المستودع، Framework = Next.js، أدخل متغيرات الواجهة الثلاثة.
- Supabase > Authentication: لتجربة سريعة عطّل Confirm email أو استعمل بريداً حقيقياً.
## اختبار Multiplayer الحقيقي
اختبارات npm test تفحص المنطق فقط وليست دليلاً على الشبكة. الدليل هو: npm run smoke (6 عملاء WebSocket حقيقيين + حسابات Supabase حقيقية)، ثم تجربة فعلية بهاتفين.
